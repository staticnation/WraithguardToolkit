// Cell viewer command layer: every call the viewer page makes, registered as a Tauri
// command. Taken from Gardenfell's shell (src-tauri/src/main.rs, (c) 2026 Robin Hjelte,
// MIT) and running on the `viewcore` crate. Line-for-line with its source for now so
// later pruning is reviewable as a diff.
// Tauri shell around the generation engine.
//
// The window loads the existing Gardenfell HTML unchanged. Everything the page
// used to do through the File System Access API — pick a folder, index it, read
// a plugin, scatter a cell, write an .esp — is a command here instead, so the
// heavy work happens on native threads and the UI stays responsive.
//
// The world is loaded once and kept in state; commands borrow it rather than
// re-reading the load order, which is what makes cell preview feel instant
// after the first scan.
//
// # Every command here is `#[tauri::command(async)]`, and that is a rule
//
// Not a preference. Tauri runs a command *without* the `async` marker **on the main
// thread**, and on Windows the WebView2 window lives on that same thread — so a plain
// `#[tauri::command]` doing a hundred milliseconds of work is a hundred milliseconds in
// which the window cannot paint, cannot take a click and cannot spin. That is not a
// background task that takes a while; it is a frozen application. Robin's report was
// "the engine freezes and stutters", and this was the whole of it.
//
// Almost none of these commands touches a `Window` or an `AppHandle` — they are state
// in, JSON out — so every one of them is safe off the main thread, and the marker is
// applied to all of them rather than to a list somebody has to maintain. The one
// exception is `cursor_park`, which moves the mouse pointer and says at its own
// definition why it must and why it is still safe: it does no work, and the runtime
// dispatches the window call to the main thread itself. `build.rs` in
// `gdn_tauri_check` refuses to build if a bare `#[tauri::command]` appears here, because
// the failure it would cause is invisible in every test we have: the browser suites run
// the engine as a separate process behind a pipe, where the page genuinely waits
// instead of blocking.
//
// The bodies are synchronous and contain no `.await`, so the `MutexGuard` on the state
// never crosses a suspension point. They do now run concurrently, and contend on that
// one mutex instead of on the main thread — which is the same serialisation as before,
// moved somewhere it does not stop the window.



use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

use viewcore::json::{string_array, J};
use viewcore::world::World;
use viewcore::layout;
use viewcore::land::{VERTS, VERT_STEP};
use viewcore::vfs::Vfs;

// The pages' own commands, one file each (`commands/`): everything in them is `pub(super)`
// and brought in here, so `builder()` below names every command as before and they call
// each other and what is here freely.
mod conflicts;
mod editor;
mod help;
mod land;
mod loadorder;
mod reports;
mod sound;
mod tools;
mod video;
#[allow(unused_imports)]
use conflicts::*;
#[allow(unused_imports)]
use help::*;
#[allow(unused_imports)]
use land::*;
#[allow(unused_imports)]
use loadorder::*;
#[allow(unused_imports)]
use tools::*;
#[allow(unused_imports)]
use editor::*;
use reports::*;
#[allow(unused_imports)]
use sound::*;
#[allow(unused_imports)]
use video::*;

/// The program's window to the MCP server it hosts: `run` hands the bridge over once, and each
/// server the Tools page starts reaches the window through it (`tools::mcp_gui_set`).
#[allow(dead_code)]
pub(crate) fn mcp_gui(bridge: std::sync::Arc<wraithguard_mcp::gui::Bridge>) {
    tools::mcp_gui_set(bridge);
}

#[derive(Default)]
struct App {
    /// The overlay, shared for the same reason the world is: a cell load asks for a
    /// hundred meshes and textures, and each of those reads should not have to hold the
    /// state lock while it touches the disk.
    vfs: Option<std::sync::Arc<Vfs>>,
    /// The loaded install, shared rather than owned.
    ///
    /// A scatter is the only expensive thing in this file and it reads the world and
    /// nothing else. Behind an `Arc`, a command can take a handle under the lock, let
    /// the lock go, and do the work outside it — so nine cells can be scattered at once
    /// on nine threads rather than one after another behind one mutex (§46). Replaced
    /// wholesale when an install is connected; `Arc::make_mut` for the one thing that
    /// changes it in place, which is installing the synthetic preview patch.
    world: Option<std::sync::Arc<World>>,
    /// Where the connected install's load order came from, and the game's own folder —
    /// what the sky reads its weather from (round 13, `atmosphere`).
    order_file: Option<PathBuf>,
    game_dir: Option<PathBuf>,
    /// The whole resolved layout, kept because the sky needs more of it than the game
    /// folder: which MGE is installed is decided by a d3d8.dll that, under Root Builder,
    /// lives in a mod rather than in the game folder at all (round 17m, `viewcore::mge`).
    layout: Option<viewcore::layout::Layout>,
    /// Round 18bi: the overlay a `plugins_probe` built, waiting for the `open_install`
    /// that follows it.
    ///
    /// Indexing a big MO2 overlay means walking every file of every enabled mod, and the
    /// plugin chooser needs that walk done before it can show anything — so the connect
    /// would otherwise do it twice, once to ask and once to load. Keyed by the install it
    /// belongs to and **taken** rather than borrowed: good for one load, so an
    /// `open_install` that did not come through the chooser never trusts an index of
    /// unknown age.
    pending: Option<(InstallId, Opened)>,
    /// Every distinct mesh the world's STATs wear, fingerprinted: geometry hash
    /// (textures excluded — a retexture hashes the same) and the texture table in
    /// part order. Built once per install by `scan_meshes`, outside the lock, and
    /// dropped on connect for the reason `surfaces` is.
    mesh_scan: Option<std::sync::Arc<std::collections::HashMap<String, (u64, Vec<String>)>>>,
    /// The scan's account of itself while it runs, for the page's progress bar —
    /// shared with the worker threads, read by `statics_scan_note` without waiting.
    scan_note: std::sync::Arc<ScanNote>,
    /// Live placements per mesh, counted once per connected world and shared — the
    /// number beside every twin and every texture-grid tile. Recounting every
    /// reference in the world per question was most of round 4 item 5's "kind of
    /// slow, even with the index". Dropped on connect with the rest.
    ref_counts: Option<std::sync::Arc<std::collections::HashMap<String, u64>>>,
    /// Round 18n: bumped every time the world is replaced or rebuilt in place, so a
    /// cached scatter can never outlive the ground it was thrown on.
    world_rev: u64,
    /// Round 18cp: the one colour of every land texture the world's landscape uses,
    /// for the picker's map — a few hundred file reads, done once per world and keyed by
    /// `world_rev` so a reconnect never paints the old install's palette on the new one.
    /// Shared, because the tiles are painted outside the lock on the pool.
    map_palette: Option<(u64, std::sync::Arc<std::collections::HashMap<String, [u8; 3]>>)>,
}

/// How far through the install the mesh scan is — three numbers the page polls while
/// its dialogue shows a bar (round 3: "it takes a long time to do so with no feedback").
#[derive(Default)]
struct ScanNote {
    busy: std::sync::atomic::AtomicBool,
    done: std::sync::atomic::AtomicUsize,
    total: std::sync::atomic::AtomicUsize,
    /// The mesh being read right now (round 17k). A count moving is a bar; a *name*
    /// moving is the scan visibly doing the thing it says it is doing, which is what
    /// Robin asked the dialogue for: "Make the loading bar actually show that it's
    /// reading meshes, so the user gets a better understanding for when it's done."
    at: std::sync::Mutex<String>,
}

type State<'a> = tauri::State<'a, Mutex<App>>;

/// Round 18bc (B6): the state lock, taken back after a panic instead of lost with it.
///
/// `src-tauri` sets no `panic` profile, so the shipped build unwinds — and a panic while
/// the guard was held **poisoned the mutex**. From then on every command failed, including
/// `config_toml` and `profile_write`: the paint mask and the palette were still sitting in
/// memory but could no longer be read out, so the session's painting was unrecoverable
/// and the only way out was to kill the window. Nothing in the tree called `clear_poison`
/// or `into_inner`.
///
/// What hid it is that the CLI's `serve.rs` wraps every dispatch in `catch_unwind` and
/// answers "<cmd> panicked", so in the browser suites a panic is one failed call and the
/// run carries on; the desktop's "every later command fails forever" was exercised
/// nowhere.
///
/// `App` is a plain bag of data, and a half-applied edit beats a dead session — the
/// person can still save their work and restart. So the poison is stepped over.
trait LockApp {
    fn app(&self) -> std::sync::MutexGuard<'_, App>;
}

impl LockApp for Mutex<App> {
    fn app(&self) -> std::sync::MutexGuard<'_, App> {
        self.lock().unwrap_or_else(|e| e.into_inner())
    }
}

/// Connect an install and load the whole load order.
///
/// `kind` is "vanilla", "mo2" or "openmw"; `path` is the one thing the user
/// picked — a Data Files folder, an MO2 base folder, or an openmw.cfg. Working
/// the overlay out from that lives in the engine, so a single folder pick is
/// enough and the page never has to understand a mod manager's layout.
/* Round 18bi: everything a connect does *before* it parses a plugin, in one place.
   
   It used to be the first seventy lines of `open_install` and nothing else needed it.
   Now the plugin chooser does: to show the load order and say what needs what, it has to
   resolve the install and index the overlay, and that walk — every file of every enabled
   mod, and Robin has hundreds — is far too expensive to do twice per connect. So the
   probe does it, hands the result to `App.pending`, and the `open_install` that follows
   takes it rather than repeating it. */
use viewcore::openinstall::Opened;

/// The install identity a pending overlay belongs to. A connect to anything else rebuilds.
type InstallId = (String, String, Option<String>);

/* Wraithguard: which step a connect is on, for the busy card. `open_install` is one call
   that runs a minute on a large install (621 plugins: the file index, the archives, then
   reading, parsing and merging every plugin), and the card said "resolving the overlay"
   all through it (Static, 2026-10-18: 1m 05s at 8%). The page asks `connect_stage` while
   it waits; the steps are the ones this file can see from outside the world's load. */
static CONNECT_STEP: Mutex<(&str, u64, Option<std::time::Instant>)> = Mutex::new(("", 0, None));

fn connect_step(step: &'static str, n: u64) {
    if let Ok(mut s) = CONNECT_STEP.lock() {
        *s = (step, n, Some(std::time::Instant::now()));
    }
}

/// Clears the step when a connect ends, however it ends.
struct ConnectDone;
impl Drop for ConnectDone {
    fn drop(&mut self) {
        connect_step("", 0);
    }
}

/// The connect's current step (`index`, `archives`, `load`, `finish`; empty when none is
/// running), its count (roots for `index`, plugins for `load`) and how long it has run.
#[tauri::command(async)]
fn connect_stage() -> String {
    let (step, n, at) = CONNECT_STEP.lock().map(|s| *s).unwrap_or(("", 0, None));
    let mut o = J::obj();
    o.str("step", step).int("n", n).int("ms", at.map(|t| t.elapsed().as_millis() as u64).unwrap_or(0));
    o.done()
}

fn open_overlay(kind: &str, path: &str, profile: Option<&str>) -> Result<Opened, String> {
    let cache = app_dir().ok().map(|d| d.join(viewcore::vfsindex::FILE));
    viewcore::openinstall::open_overlay(kind, path, profile, cache.as_deref(), &connect_step)
}

/// Every plugin an install has, read and put in the order that install would show them.
///
/// One header per plugin, and the arrangement needs them: OpenMW's unselected addons are
/// ordered by what they rest on. So the entries are built once against an unordered set and
/// then put in the order `arrange` decided, rather than read twice.
fn plugin_entries(
    l: &layout::Layout,
    vfs: &Vfs,
    order: &[String],
    on_disk: &[(String, PathBuf)],
) -> Vec<viewcore::plugins::Entry> {
    let mut names: Vec<String> = order.to_vec();
    let seen: std::collections::HashSet<String> =
        order.iter().map(|n| n.to_ascii_lowercase()).collect();
    for (n, _) in on_disk {
        if !seen.contains(&n.to_ascii_lowercase()) {
            names.push(n.clone());
        }
    }
    let read = viewcore::plugins::list(&names, order, |n| {
        vfs.resolve_disk(n).map(|p| p.to_path_buf())
    });
    let arranged = viewcore::plugins::arrange(l, order, on_disk, &read);
    let mut by_name: std::collections::HashMap<String, viewcore::plugins::Entry> =
        read.into_iter().map(|e| (e.name.to_ascii_lowercase(), e)).collect();
    arranged.iter().filter_map(|n| by_name.remove(&n.to_ascii_lowercase())).collect()
}


#[tauri::command(async)]
fn open_install(
    kind: String,
    path: String,
    profile: Option<String>,
    plugins: Option<Vec<String>>,
    last: Option<String>,
    cfg_override: Option<String>,
    state: State,
) -> Result<String, String> {
    /* The overlay the chooser already built, when this is the connect it was built for.
       Taken rather than borrowed: it is good for exactly one load, so a later
       `open_install` that never went through a probe always reads the disk afresh rather
       than trusting an index of unknown age. */
    let _done = ConnectDone;
    let want: InstallId = (kind.clone(), path.clone(), profile.clone());
    let reuse = {
        let mut app = state.app();
        match app.pending.take() {
            Some((id, o)) if id == want && cfg_override.as_deref().is_none_or(str::is_empty) => Some(o),
            _ => None,
        }
    };
    let reused = reuse.is_some();
    let Opened { l, vfs, order, on_disk, order_file, dirs, mut warnings, ms: ms_overlay, index_stats } =
        match reuse {
            Some(o) => o,
            // Wraithguard: `cfg_override` is the preview the Load order page wrote
            // (loadorder_preview_cfg): the install keeps its own name and path (history, the
            // pages), the load order is read from the preview.
            None => open_overlay(&kind, cfg_override.as_deref().filter(|c| !c.is_empty() && kind == "openmw").unwrap_or(&path), profile.as_deref())?,
        };

    /* Round 18bi: which of the order to actually parse. Absent means all of it — never
       none of it, which is the mistake worth being deliberate about. The masters of
       anything chosen come along whether or not they were named, because a load order
       missing a master is one the game would refuse and a plugin generated against it
       would be wrong in ways nothing says out loud. */
    let order: Vec<String> = match &plugins {
        None => order,
        Some(want) => {
            /* Narrowed over everything the install **has**, not over what it had switched
               on — round 18bl let somebody tick a plugin their load order does not name,
               and filtering against the load order would drop it again on the way past.
               Its position comes from `available`, which is where the install would show
               it. */
            let all = plugin_entries(&l, &vfs, &order, &on_disk);
            let available: Vec<String> = all.iter().map(|e| e.name.clone()).collect();
            let chosen = viewcore::plugins::narrow(&available, Some(want));
            viewcore::plugins::with_masters(&all, &chosen)
        }
    };
    if plugins.is_some() {
        warnings.push(format!("loading {} of the load order's plugins, as chosen", order.len()));
    }
    /* Wraithguard: the plugin the Editor edits (its active file), drawn last, as the Editor
       reads it: a record a later plugin overrides shows as the plugin being edited has it,
       not as the game would (Static, 2026-11-10). A plugin's references name their masters
       by name, so its place in the order changes which version of a record wins and nothing
       else. */
    let mut order = order;
    // (No `let` chains: check-commands compiles this file as edition 2021.)
    let last = last.as_deref().map(str::trim).filter(|l| !l.is_empty()).and_then(|l| order.iter().position(|n| n.eq_ignore_ascii_case(l)));
    if let Some(at) = last.filter(|at| at + 1 < order.len()) {
        let mine = order.remove(at);
        warnings.push(format!("{mine} is drawn last: it is the plugin the Editor edits"));
        order.push(mine);
    }

    let paths: Vec<PathBuf> = order
        .iter()
        .filter_map(|n| vfs.resolve_disk(n).map(|p| p.to_path_buf()))
        .collect();
    let missing: Vec<String> = order
        .iter()
        .filter(|n| vfs.resolve_disk(n).is_none())
        .cloned()
        .collect();

    /* Round 18al: what the engine the install runs does with a script's PlayGroup - see
       `LoadOpts`. The Code Patch's own record is beside Morrowind.exe; under its "Improved
       animation support" a flagless PlayGroup waits behind the object's Idle, and a
       scripted banner hangs still in the game. Read and reported - and then set aside:
       Robin, on being told: "for banners we make an exception: Make them wave as they
       did before. Only outdoors though" - so a script always earns the twin here, and
       the indoors half is `World::indoor_plain`. */
    let mcp = viewcore::mge::mcp_features(&l);
    let mcp_still = mcp.as_ref().map(|f| f.contains(&viewcore::mge::MCP_IMPROVED_ANIMATION)).unwrap_or(false);
    /* Wraithguard: the engine the setup runs decides how a malformed MVRF reads (an
       openmw.cfg: OpenMW's positional rule); `World::load_with` adds OpenMW's rule for an
       id defined as two kinds. */
    let world = viewcore::openinstall::load_world(&l, &vfs, &paths, &connect_step);
    let s = world.stats;
    /* Round 18bc (B8): a plugin that resolved and then could not be read used to load as
       an empty file and be listed as loaded. It is a warning on the connect report now,
       beside the ones for a plugin that did not resolve at all. */
    for f in &world.plugin_failures {
        warnings.push(format!("plugin {f}"));
    }
    /* Wraithguard (Gardenfell patch 0037; cs-ghidra/archive/r45_ltex.md): a plugin whose land uses a texture index it has
       no LTEX for. The game draws those tiles with its default land texture (and logs "unable to load texture
       idx"), so the Preview does too; one line per plugin. */
    {
        let mut by_plugin: std::collections::BTreeMap<String, (usize, usize)> = std::collections::BTreeMap::new();
        for (_, plugin, n) in world.ltex_misses() {
            let e = by_plugin.entry(plugin).or_default();
            e.0 += 1;
            e.1 += n;
        }
        for (plugin, (cells, tiles)) in by_plugin {
            warnings.push(format!("land textures: {plugin} paints {tiles} tiles in {cells} cells with texture indices it has no LTEX for (drawn with the default land texture, as the game does)"));
        }
    }

    let mut out = J::obj();
    out.int("plugins", s.plugins as u64)
        /* Round 18al: the Code Patch, when its record was found, and whether the game
           under it keeps its scripted banners still - for the connect log's line. */
        .int("mcpFeatures", mcp.as_ref().map(|f| f.len() as u64).unwrap_or(0))
        .bool("mcpFound", mcp.is_some())
        /* Wraithguard: the features the Code Patch's record says it applied, by their own numbers (the Preview's
           Code Patch switches use the same ones), for the opt-in "Follow the Code Patch's record". */
        .raw("mcpApplied", &format!("[{}]", mcp.as_deref().unwrap_or(&[]).iter().map(|n| n.to_string()).collect::<Vec<_>>().join(",")))
        .bool("mcpStillBanners", mcp_still)
        /* What the mod manager said was switched on, and what it skipped. The overlay is
           built from the first alone — this is that claim, as a number a person can check
           against their own manager. */
        .int("mods", l.mods_on as u64)
        .int("modsOff", l.mods_off as u64)
        .int("files", vfs.file_count() as u64)
        .int("archives", vfs.archives.len() as u64)
        .int("packed", vfs.packed_count() as u64)
        .raw("archiveNames", &string_array(&vfs.archives.iter().map(|a| a.path.file_name().map(|f| f.to_string_lossy().to_string()).unwrap_or_default()).collect::<Vec<_>>()))
        .int("bytes", s.bytes)
        .int("records", s.records as u64)
        .int("cells", s.cells as u64)
        .int("lands", s.lands as u64)
        .int("refsKept", s.refs_merged as u64)
        .int("refsOverridden", s.refs_overridden as u64)
        .int("refsDeleted", s.refs_deleted as u64)
        // Gardenfell 18fc: later records for a deleted reference, dropped.
        .int("refsKeptDeleted", s.refs_kept_deleted as u64)
        .int("refsMoved", s.refs_moved as u64)
        // Gardenfell 18gf: the merge rules that changed, so the connect log can say what
        // moved a digest.
        .int("refsMoveDropped", s.refs_move_dropped as u64)
        .int("refsRelocated", s.refs_relocated as u64)
        .int("cellsDeleted", s.cells_deleted as u64)
        .int("recordsDeletedByFlag", s.records_deleted_by_flag as u64)
        .int("landsDefaulted", s.lands_defaulted as u64)
        .int("landsFlaggedOut", s.lands_flagged_out as u64)
        .int("msRead", s.ms_read as u64)
        .int("msParse", s.ms_parse as u64)
        .int("msMerge", s.ms_merge as u64)
        // Wraithguard: the merge's two halves - the loop, and the wait on the mesh read.
        .int("msMergeLoop", s.ms_merge_loop as u64)
        .int("msGeomWait", s.ms_geometry_wait as u64)
        .int("msMergeHistory", s.ms_merge_history as u64)
        .int("msMergeInserts", s.ms_merge_inserts as u64)
        // Wraithguard: the whole loop by part, `{"setup": ms, "objects": ms, ...}`.
        .raw("msMergeParts", &format!("{{{}}}", viewcore::world::MERGE_PARTS.iter()
            .zip(s.ms_merge_parts).map(|(k, v)| format!("\"{k}\":{v}")).collect::<Vec<_>>().join(",")))
        // Wraithguard: inside definitions - lights, models, actors, twin lookups, .kf reads
        // (ms), and model records, twin lookups, .kf files read (counts).
        .raw("msDefs", &format!("[{}]", s.ms_defs.map(|v| v.to_string()).join(",")))
        .raw("defsCounts", &format!("[{}]", s.defs_counts.map(|v| v.to_string()).join(",")))
        // Wraithguard: the twins answered ahead, before the loop - ms, then meshes asked
        // and .kf files read.
        .int("msTwinsAhead", s.ms_twins_ahead as u64)
        .raw("twinsAhead", &format!("[{}]", s.twins_ahead.map(|v| v.to_string()).join(",")))
        // Wraithguard: the mesh geometry read beside the merge - listing, count, wall time,
        // then summed over threads: reading, the .kf beside, parsing (ms), and bytes; and
        // what load_geometry kept: wanted, read late, not found, unreadable, its own ms.
        .int("msGeomList", s.ms_geometry_list as u64)
        .int("meshPre", s.mesh_pre as u64)
        .int("threads", viewcore::pool::threads() as u64)
        .int("msGeomRead", s.ms_geometry_read as u64)
        .raw("geomClock", &format!("[{}]", s.geometry_clock.map(|v| v.to_string()).join(",")))
        .raw("meshKept", &format!("[{},{},{},{},{}]", s.mesh_wanted, s.mesh_late, s.mesh_unresolved, s.mesh_unparsed, s.ms_meshes))
        /* Round 18cr: and the overlay's own clock - the layout, the index walk, the
           archives, the plugin listing - whether it was built here or by the probe
           before (`overlayReused` says which, so the page adds it to the right step). */
        .int("msLayout", ms_overlay[0]).int("msIndex", ms_overlay[1])
        .int("msArchives", ms_overlay[2]).int("msPlugins", ms_overlay[3])
        // Wraithguard: the saved file index - roots taken from it, roots walked again.
        .int("indexReused", index_stats.reused as u64).int("indexWalked", index_stats.walked as u64)
        .bool("overlayReused", reused)
        .raw("order", &string_array(&order))
        /* Per opened plugin, in `order` order, the masters its header names — the report
           lists them under each plugin and flags one the order does not load. */
        .raw("masters", &format!("[{}]", world.masters.iter().map(|m| string_array(m)).collect::<Vec<_>>().join(",")))
        .raw("missing", &string_array(&missing))
        .raw("roots", &string_array(&dirs.iter().map(|(l, _)| l.clone()).collect::<Vec<_>>()))
        .raw("warnings", &string_array(&warnings))
        .str("orderFile", &order_file)
        .str("label", &l.label);

    /* Remembered only now, after the load order actually read. Recording the pick
       earlier would mean coming back tomorrow to a path that never worked. */
    if let Ok(dir) = viewcore::profiles::dir_beside_exe() {
        let _ = viewcore::profiles::remember_install(
            &dir,
            &viewcore::profiles::Install {
                kind: kind.clone(),
                path: path.clone(),
                profile: profile.clone().unwrap_or_default(),
            },
        );
    }

    let mut app = state.app();
    app.vfs = Some(std::sync::Arc::new(vfs));
    app.world = Some(std::sync::Arc::new(world));
    app.world_rev += 1;
    app.order_file = Some(l.order_file.clone());
    app.game_dir = l.game_dir.clone();
    app.layout = Some(l.clone());
    // The twin scan too: fingerprints of the files behind the old overlay. The counters
    // go with it, so a bar polled before the next scan starts does not show the old one.
    app.mesh_scan = None;
    app.ref_counts = None;
    {
        use std::sync::atomic::Ordering::Relaxed;
        app.scan_note.busy.store(false, Relaxed);
        app.scan_note.done.store(0, Relaxed);
        app.scan_note.total.store(0, Relaxed);
        if let Ok(mut a) = app.scan_note.at.lock() { a.clear(); }
    }
    Ok(out.done())
}

/// The install to reopen at startup, and where openmw.cfg lives on this machine.
///
/// `install` is null when nothing is remembered or when the remembered path has
/// gone — an unplugged drive is a reason to come up unconnected, not an error.
/// `openmwCfg` is returned whether or not the file exists, with `openmwCfgExists`
/// saying which, so the page can go straight there or merely start a picker there.
#[tauri::command(async)]
fn startup_install() -> Result<String, String> {
    let dir = viewcore::profiles::dir_beside_exe()?;
    let mut out = J::obj();
    match viewcore::profiles::install(&dir) {
        Some(i) => {
            let mut o = J::obj();
            o.str("kind", &i.kind).str("path", &i.path).str("profile", &i.profile);
            out.raw("install", &o.done());
        }
        None => {
            out.raw("install", "null");
        }
    }
    match viewcore::profiles::openmw_cfg() {
        Some(p) => {
            out.str("openmwCfg", &p.display().to_string()).bool("openmwCfgExists", p.exists());
        }
        None => {
            out.raw("openmwCfg", "null").bool("openmwCfgExists", false);
        }
    }
    /* Round 18cj: the colour theme, so the window can come up wearing it. Robin asked for
       it to be "saved both to the profile, and the profiles.toml file, so it can be set
       directly on program start" — the profile is read several steps later, after the
       install is reopened, and until then the window would be showing the default. */
    out.str("theme", &viewcore::profiles::theme(&dir).unwrap_or_default());
    /* Round 18cp: how the cell picker was last shown, so it opens the way it was left.
       Robin: "Remember List/Map between runs." */
    out.str("cellPicker", &viewcore::profiles::cell_picker(&dir));
    Ok(out.done())
}

/// Remembers the window's colour theme for the next start-up (round 18cj).
///
/// The profile is where the choice *lives* — a shared profile carries its author's theme
/// — and this is the machine-local copy that start-up can read before any profile has
/// been opened. Called when the theme is picked and when a profile that names one is
/// opened, so the two never disagree about what this machine last showed.
#[tauri::command(async)]
fn theme_set(code: String) -> Result<String, String> {
    let dir = viewcore::profiles::dir_beside_exe()?;
    viewcore::profiles::set_theme(&dir, &code)?;
    Ok(J::obj().str("theme", code.trim()).done())
}

/// Remembers how the cell picker is shown — `"map"` or `"list"` — for the next start-up
/// (round 18cp). Machine-local, like the theme's copy: it is a fact about how this person
/// likes to pick a cell on this machine, not about any profile.
#[tauri::command(async)]
fn picker_set(mode: String) -> Result<String, String> {
    let dir = viewcore::profiles::dir_beside_exe()?;
    viewcore::profiles::set_cell_picker(&dir, &mode)?;
    Ok(J::obj().str("cellPicker", &viewcore::profiles::cell_picker(&dir)).done())
}

/// The colours the map is painted with, made once per world and kept (round 18cp).
///
/// Outside the lock for the reading — a few hundred textures off the overlay — and under
/// it only to file the result, keyed by `world_rev` so a reconnect starts over.
fn map_palette(state: &State) -> Result<(std::sync::Arc<World>, std::sync::Arc<std::collections::HashMap<String, [u8; 3]>>), String> {
    let (w, v, rev, have) = {
        let app = state.app();
        let w = app.world.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?;
        let v = app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?;
        let have = app.map_palette.as_ref().filter(|(r, _)| *r == app.world_rev).map(|(_, p)| p.clone());
        (w, v, app.world_rev, have)
    };
    if let Some(p) = have {
        return Ok((w, p));
    }
    // Wraithguard: the cheap read (`viewcore::distant::palette`): small mips, not whole files.
    let pal = std::sync::Arc::new(viewcore::distant::palette(&w, &v));
    {
        let mut app = state.app();
        // The world may have moved on while the textures were being read; a palette for
        // an older world is not filed, and the next asker reads again.
        if app.world_rev == rev {
            app.map_palette = Some((rev, pal.clone()));
        }
    }
    Ok((w, pal))
}

/// What the picker's map is made of (round 18cp): every cell with a landscape, north-up
/// row order, the tile size, and the world's extent — so the page can size its canvas
/// and ask for the tiles in batches. Reading the palette is the slow part of the first
/// call, and it is done here so `world_map_tiles` never has to.
///
/// Wraithguard: as bytes (`WGTB`, Static 2026-11-17: JSON only where it is needed; a row a
/// cell, tens of thousands on a large install): `map` `us` (the tile size, the open sea's
/// CSS color), `bounds` `iiii` (min x y, max x y; no row when there are no cells) and
/// `cells` `ii`, in the order `world_map_tiles` counts them. Read by 31_cellmap.js.
#[tauri::command(async)]
fn world_map(state: State) -> Result<tauri::ipc::Response, String> {
    let (w, _) = map_palette(&state)?;
    let cells = viewcore::worldmap::cells(&w);
    let mut tb = Tables::new();
    tb.table("map", "us", 1);
    // Gardenfell 18hp: the open sea's color, so the page needs no literal of its own.
    tb.u(viewcore::worldmap::TILE as u64).s(&viewcore::worldmap::open_sea_css());
    tb.table("bounds", "iiii", usize::from(!cells.is_empty()));
    if !cells.is_empty() {
        let x0 = cells.iter().map(|c| c.0).min().unwrap_or(0);
        let y0 = cells.iter().map(|c| c.1).min().unwrap_or(0);
        let x1 = cells.iter().map(|c| c.0).max().unwrap_or(0);
        let y1 = cells.iter().map(|c| c.1).max().unwrap_or(0);
        tb.i(x0 as i64).i(y0 as i64).i(x1 as i64).i(y1 as i64);
    }
    tb.table("cells", "ii", cells.len());
    for (x, y) in &cells {
        tb.i(*x as i64).i(*y as i64);
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// A batch of the map's tiles (round 18cp): `count` cells from index `from` of the list
/// `world_map` gave, packed as `viewcore::worldmap::pack` says. Batched so a
/// four-thousand-cell world crosses the shell in pieces the page can paint as they land,
/// with a count under them, rather than in one twenty-megabyte reply.
#[tauri::command(async)]
fn world_map_tiles(from: u32, count: u32, state: State) -> Result<tauri::ipc::Response, String> {
    let (w, pal) = map_palette(&state)?;
    let cells = viewcore::worldmap::cells(&w);
    let a = (from as usize).min(cells.len());
    let b = (a + count as usize).min(cells.len());
    Ok(tauri::ipc::Response::new(viewcore::worldmap::pack(&w, &pal, &cells[a..b])))
}

/// Wraithguard: Play's world map before a cell is visited (`viewcore::mapbase`): the game's own colors by height.
#[tauri::command(async)]
fn world_map_base(state: State) -> Result<tauri::ipc::Response, String> {
    let app = state.app();
    let w = app.world.as_ref().ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    Ok(tauri::ipc::Response::new(viewcore::mapbase::pack(w)))
}

/// Wraithguard: distant land (`viewcore::distant`) - every exterior within `radius`
/// cells of (`x`, `y`) and outside the `inner` rings the scene loads whole, coarse
/// heights and the ground's colour at each point. Read with the map's palette, which the
/// first call reads (as `world_map` does) and every later one reuses.
#[tauri::command(async)]
fn distant_land(x: i32, y: i32, inner: i32, radius: i32, state: State) -> Result<tauri::ipc::Response, String> {
    let (w, pal) = map_palette(&state)?;
    let radius = radius.clamp(0, 64);
    Ok(tauri::ipc::Response::new(viewcore::distant::pack(&w, &pal, (x, y), inner.max(0), radius)))
}

/// Every land texture the loaded world knows about, as bytes (`WGTB`): `textures` (`ss`: id,
/// file).
///
/// The id and the file are both needed: an ini section names the LTEX id, but
/// what gets drawn is the filename in that record's DATA field, and the two are
/// rarely the same string. Sending only the id leaves the terrain untextured.
/// The JSON command of the same list was retired 2026-11-17 (Static): the bytes are the one way.
#[tauri::command(async)]
fn textures_bytes(state: State) -> Result<tauri::ipc::Response, String> {
    let app = state.app();
    let w = app.world.as_ref().ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let list = land_textures(w);
    let mut t = Tables::new();
    t.table("textures", "ss", list.len());
    for (id, file) in &list {
        t.s(id).s(file);
    }
    Ok(tauri::ipc::Response::new(t.done()))
}

/// Every land texture's id and the file it draws, the unpainted ground first.
fn land_textures(w: &viewcore::world::World) -> Vec<(String, String)> {
    let mut ids: Vec<String> = Vec::new();
    for m in &w.ltex_by_plugin {
        for id in m.values() {
            if !ids.contains(id) {
                ids.push(id.clone());
            }
        }
    }
    ids.sort();
    // Unpainted ground has no LTEX record, but it is still a texture a user can
    // target, so it belongs in the list beside the real ones.
    ids.insert(0, viewcore::world::DEFAULT_LTEX.to_string());
    ids.into_iter()
        .map(|id| {
            let file = w.ltex_file.get(&id.to_ascii_lowercase()).cloned().unwrap_or_default();
            (id, file)
        })
        .collect()
}

/// Named cells and regions, for the scope picker, as bytes (`WGTB`): `cells` (`s`) and
/// `regions` (`s`).
/// The JSON command of the same list was retired 2026-11-17 (Static): the bytes are the one way.
#[tauri::command(async)]
fn scopes_bytes(state: State) -> Result<tauri::ipc::Response, String> {
    let app = state.app();
    let w = app.world.as_ref().ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let (cells, regions) = scope_names(w);
    Ok(tauri::ipc::Response::new(pack_names(&[("cells", &cells), ("regions", &regions)])))
}

/// Tables of one string column each, in the order given.
fn pack_names(lists: &[(&str, &[String])]) -> Vec<u8> {
    let mut t = Tables::new();
    for (name, list) in lists {
        t.table(name, "s", list.len());
        for v in list.iter() {
            t.s(v);
        }
    }
    t.done()
}

/// The named cells and the regions, sorted and each once.
fn scope_names(w: &viewcore::world::World) -> (Vec<String>, Vec<String>) {
    let mut cells: Vec<String> = w
        .cells
        .values()
        .filter(|c| !c.name.is_empty())
        .map(|c| c.name.clone())
        .collect();
    cells.sort();
    cells.dedup();
    let mut regions: Vec<String> = w.regions.values().cloned().collect();
    regions.sort();
    regions.dedup();
    (cells, regions)
}

/// Every cell, as bytes (`WGTB`): `grid` (`iissuu`: x, y, name, region, references, has a
/// pathgrid) and `interiors` (`suu`: name, references, has a pathgrid).
///
/// The cell picker needs the whole grid, not just the named cells: an unnamed
/// wilderness cell is just as pickable, and its region still decides which selector
/// governs it.
///
/// The grid is exteriors, and there is nowhere in it for an interior to be: `World.cells`
/// is keyed by grid position and an interior has none. They come back beside it, by name,
/// in `interiors` — nothing places grass in one yet, but the picker has to be able to
/// *name* a place before anything can be done with it. See memory §18 260.
/// The JSON command of the same list was retired 2026-11-17 (Static): the bytes are the one way.
#[tauri::command(async)]
fn cells_bytes(state: State) -> Result<tauri::ipc::Response, String> {
    let app = state.app();
    let w = app.world.as_ref().ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let (grid, ints) = cell_lists(w);
    Ok(tauri::ipc::Response::new(pack_cells(&grid, &ints)))
}

/// One place in the cell lists: an exterior (with its grid square and region) or an
/// interior (`x`, `y` and `region` unused).
struct CellRow {
    x: i32,
    y: i32,
    name: String,
    region: String,
    refs: usize,
    pathgrid: bool,
}

fn pack_cells(grid: &[CellRow], ints: &[CellRow]) -> Vec<u8> {
    let mut t = Tables::new();
    t.table("grid", "iissuu", grid.len());
    for c in grid {
        t.i(c.x as i64).i(c.y as i64).s(&c.name).s(&c.region).u(c.refs as u64).u(u64::from(c.pathgrid));
    }
    t.table("interiors", "suu", ints.len());
    for c in ints {
        t.s(&c.name).u(c.refs as u64).u(u64::from(c.pathgrid));
    }
    t.done()
}

/// The exteriors (in the world's order) and the interiors (by name, case aside).
fn cell_lists(w: &viewcore::world::World) -> (Vec<CellRow>, Vec<CellRow>) {
    let grid = w
        .cells
        .iter()
        .map(|(g, c)| CellRow {
            x: g.0,
            y: g.1,
            name: c.name.clone(),
            region: c.region.clone(),
            refs: c.refs.len(),
            pathgrid: w.pathgrids_ext.contains_key(g),
        })
        .collect();
    let mut ints: Vec<&viewcore::world::Interior> = w.interiors.values().collect();
    ints.sort_by_key(|a| a.name.to_lowercase());
    let ints = ints
        .into_iter()
        .map(|c| CellRow {
            x: 0,
            y: 0,
            name: c.name.clone(),
            region: String::new(),
            refs: c.refs.len(),
            pathgrid: w.pathgrids_int.contains_key(&viewcore::world::room_key(&c.name)),
        })
        .collect();
    (grid, ints)
}

/// Which cells and regions each texture is painted in, for the scope picker.
///
/// Wraithguard: as bytes (`WGTB`): `textures` (`s`: every texture, in the
/// map's order) and `uses` (`sus`: texture, 0 a cell / 1 a region, its name), so a texture
/// that is in the map with nothing under it keeps its entry.
/// The JSON command of the same list was retired 2026-11-17 (Static): the bytes are the one way.
#[tauri::command(async)]
fn texture_usage_bytes(state: State) -> Result<tauri::ipc::Response, String> {
    let app = state.app();
    let w = app.world.as_ref().ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let usage = w.texture_usage();
    let n: usize = usage.values().map(|(c, r)| c.len() + r.len()).sum();
    let mut t = Tables::new();
    t.table("textures", "s", usage.len());
    for tex in usage.keys() {
        t.s(tex);
    }
    t.table("uses", "sus", n);
    for (tex, (cells, regions)) in &usage {
        for c in cells {
            t.s(tex).u(0).s(c);
        }
        for r in regions {
            t.s(tex).u(1).s(r);
        }
    }
    Ok(tauri::ipc::Response::new(t.done()))
}

/// The mesh and texture files the overlay exposes, for the asset browsers. The page used
/// to walk the folders itself through the File System Access API; here the index already
/// exists as a side effect of connecting, so it is just handed over.
///
/// Wraithguard: as bytes (`WGTB`): `meshes` (`s`) and `textures` (`s`) - on a big
/// install hundreds of thousands of names, the list a JSON answer least wants to be.
/// The JSON command of the same list was retired 2026-11-17 (Static): the bytes are the one way.
#[tauri::command(async)]
fn assets_bytes(state: State) -> Result<tauri::ipc::Response, String> {
    let v = vfs_of(&state)?;
    let meshes = v.list("meshes/", &[".nif"]);
    let textures = v.list("textures/", viewcore::vfs::Vfs::TEX_EXTS);
    Ok(tauri::ipc::Response::new(pack_names(&[("meshes", &meshes), ("textures", &textures)])))
}

/// Everything the viewport needs to draw one cell, so the page never opens a
/// plugin itself.
///
/// This is the command that matters most for stability. The page used to read every
/// .esm and .esp itself to build an id-to-mesh map; doing that in the page meant
/// marshalling the entire load order — hundreds of megabytes — across the IPC
/// boundary, which simply kills the webview. The world is already parsed on this
/// side, so a cell costs one lookup.
#[tauri::command(async)]
fn cell_data(
    gx: i32,
    gy: i32,
    review: Option<String>,
    without: Option<bool>,
    land_mode: Option<String>,
    state: State,
) -> Result<tauri::ipc::Response, String> {
    // A cell load asks for one of these per cell; done under the lock they would queue
    // behind every scatter. See `snapshot`.
    let w = { state.app().world.clone() }
        .ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    /* Wraithguard: the merged-lands preview - this cell's ground as Merged Lands would
       build it under `land_mode` (`mland.rs`), when two or more plugins edit it. */
    let merged = land_mode
        .as_deref()
        .and_then(viewcore::mland::Strategy::parse)
        .and_then(|s| viewcore::mland::merge(&w, (gx, gy), s));
    let land = merged.as_ref().map(|m| &m.land).or_else(|| w.lands.get(&(gx, gy)));
    let tex_id = |v: u16, plugin: i32| -> Option<String> {
        match &merged {
            Some(m) => Some(if v == 0 { viewcore::world::DEFAULT_LTEX.to_string() } else { m.textures.get(v as usize - 1)?.clone() }),
            None => w.ltex_for(v, plugin).map(|s| s.to_string()),
        }
    };
    let cell = w.cells.get(&(gx, gy));

    /* Wraithguard: the ground's grids cross as bytes (`pack_cell`), not JSON text. Static
       2026-11-17: JSON only where it is needed; these were about 100 KB of text a cell. */
    let mut heights: Vec<f32> = Vec::new();
    let mut vtex: Vec<u16> = Vec::new();
    let mut ltex = String::from("{");
    if let Some(l) = land {
        // Rounded to a tenth (`{:.1}` read back), the same f32 the page made of the text.
        heights = l.heights.iter().map(|h| format!("{h:.1}").parse::<f64>().unwrap_or(0.0) as f32).collect();
        let mut seen: Vec<u16> = Vec::new();
        for v in l.vtex.iter() {
            vtex.push(*v);
            if *v != 0 && !seen.contains(v) {
                seen.push(*v);
                if let Some(id) = tex_id(*v, l.plugin) {
                    if ltex.len() > 1 {
                        ltex.push(',');
                    }
                    // keyed by v-1, the LTEX record's own index in that plugin
                    ltex.push_str(&format!("\"{}\":", v - 1));
                    ltex.push('"');
                    viewcore::json::escape_into(&id, &mut ltex);
                    ltex.push('"');
                }
            }
        }
    }
    ltex.push('}');

    /* The ground normal at every vertex, as the *engine* resolves it — its own VNML
       where the record has one, straight up (0, 0, 1) where it does not (r23).
       Deliberately not "the VNML, and the page derives the rest": which normal a point
       gets is a rule, the engine owns the rules, and a page that re-decided it would be
       a second implementation of exactly the question §11a was measured to answer.

       Signed 16-bit per component (i16 in `pack_cell`, 6 bytes a vertex). One byte would
       do for shading but not for the slope overlay: that is drawn from these normals and
       compared against `fMaximumAngle`, so a coarse encoding would put a visible margin
       of error along the very edge the overlay exists to show. */
    let mut normals: Vec<i16> = Vec::with_capacity(if land.is_some() { VERTS * VERTS * 3 } else { 0 });
    if let Some(l) = land {
        for vy in 0..VERTS {
            for vx in 0..VERTS {
                let n = ground_normal(l, vx, vy);
                for c in n {
                    normals.push((c.clamp(-1.0, 1.0) * 32767.0).round() as i32 as i16);
                }
            }
        }
    }

    /* The vertex colors, VCLR as the record has them: 65x65 RGB bytes. None for a
       record without the block, which the page draws white, the way the game does.
       Round 11 item 11. */
    let colors: Vec<u8> = land.and_then(|l| l.colours.as_ref()).map(|c| c.to_vec()).unwrap_or_default();

    /* Which texture each sub-cell of the ground wears, built here rather than page-side.
       The rule they encode — one texel of ring taken from each neighbouring
       landscape — needs to see neighbours the page does not have open, so deriving
       them from this cell's vtex alone drew a border the engine never scattered
       against. See viewcore::coverage.

       Each mask is 18x18 bits, hex: a texel carries exactly one texture, so a layer
       is 41 bytes on the wire whatever the cell. */
    let layers = match (land, &merged) {
        (Some(_), Some(m)) => viewcore::coverage::layers_json(&viewcore::coverage::layers_with(|gi, gj| {
            if (0..16).contains(&gi) && (0..16).contains(&gj) {
                viewcore::mland::texture_of(m, gi as usize, gj as usize).to_string()
            } else {
                viewcore::coverage::texture_at(&w, &m.land, gi, gj).unwrap_or("").to_string()
            }
        })),
        (Some(l), None) => viewcore::coverage::layers_json(&viewcore::coverage::layers(&w, l)),
        _ => "[]".to_string(),
    };

    // References, each already carrying the mesh it draws.
    let reviewed = cell.and_then(|c| {
        let gone = &w.history.exterior((gx, gy)).gone;
        review_items(&w, &c.refs, gone, review.as_deref(), without.unwrap_or(false), &|p| viewcore::review::in_grid(p, gx, gy))
    });
    let refs = match &reviewed {
        Some(items) => refs_tables_marked(&w, items, false),
        None => refs_tables(&w, cell.map(|c| &c.refs), false),
    };
    /* Wraithguard: who edits this cell's ground, in load order, and - in the merged-lands
       preview - where the edits met. */
    let editors: Vec<String> = w
        .land_edits
        .get(&(gx, gy))
        .map(|v| v.iter().filter_map(|(pi, _, _)| w.plugins.get(*pi).cloned()).collect())
        .unwrap_or_default();
    let land_merged = match &merged {
        Some(m) => {
            let list = |v: &Vec<u32>| v.iter().map(|i| i.to_string()).collect::<Vec<_>>().join(",");
            format!(
                "{{\"strategy\":\"{}\",\"contested\":[{}],\"major\":[{}],\"mergeable\":{},\"editors\":{}}}",
                land_mode.as_deref().unwrap_or("").to_ascii_lowercase(),
                list(&m.contested),
                list(&m.major),
                m.mergeable,
                string_array(&m.editors.iter().filter_map(|i| w.plugins.get(*i).cloned()).collect::<Vec<_>>())
            )
        }
        None => "null".to_string(),
    };

    /* Who put what here. Every surviving reference remembers which plugin supplied it,
       and the cell remembers what the rest of the order did on the way — replaced,
       deleted, moved in, moved out. The panel that shows this is how you find out that
       the rock you are looking at came from a mod rather than from Morrowind.esm, and
       why the count in front of you is not the count the base game had. */
    let prov = prov_json(&w, cell.map(|c| (&c.refs, &c.prov)));

    let mut out = J::obj();
    out.str("name", cell.map(|c| c.name.as_str()).unwrap_or(""))
        .str("region", cell.map(|c| c.region.as_str()).unwrap_or(""))
        // Signed: half the world has a negative grid coordinate.
        .num("gx", gx as f64)
        .num("gy", gy as f64)
        .bool("hasLand", land.is_some())
        // The preview draws a water surface to judge height limits against. Only
        // exteriors reach this command, and their sea is always at zero.
        .raw("water", "0")
        .raw("ltex", &ltex)
        .raw("layers", &layers)
        .raw("prov", &prov)
        .raw("landEditors", &string_array(&editors))
        .raw("landMerged", &land_merged)
        .bool("reviewed", reviewed.is_some());
    Ok(tauri::ipc::Response::new(pack_cell(&out.done(), &heights, &normals, &colors, &vtex, &refs)))
}

/* Wraithguard: `cell_data`'s and `interior_data`'s answer, `WGCD` (read by CellWire in
   ui/src/17_cell.js): "WGCD" | u32 version 2 | u32 length + the cell's other fields as JSON
   | u32 count + f32 heights | u32 count + i16 normal components | u32 count + u8 colors
   | u32 count + u16 texture indices | u32 length + the references as WGTB
   (`refs_tables_marked`). Little-endian; a count is 0 with no land (every interior) or no
   VCLR. */
/// The ground normal at vertex (`vx`, `vy`) as the game lights it. Heights without a VNML are
/// lit with straight-up normals (LoadLandCellLayers fills (0, 0, 1) and nothing recomputes
/// them: `cs-ghidra/archive/r23.md` section 6), not normals derived from the triangles.
fn ground_normal(l: &viewcore::land::Land, vx: usize, vy: usize) -> [f32; 3] {
    if l.normals.is_some() { l.normal_at(vx as f32 * VERT_STEP, vy as f32 * VERT_STEP) } else { [0.0, 0.0, 1.0] }
}

fn pack_cell(json: &str, heights: &[f32], normals: &[i16], colors: &[u8], vtex: &[u16], refs: &[u8]) -> Vec<u8> {
    let mut o = Vec::with_capacity(32 + json.len() + heights.len() * 4 + normals.len() * 2 + colors.len() + vtex.len() * 2 + refs.len());
    let n = |o: &mut Vec<u8>, v: usize| o.extend_from_slice(&(v as u32).to_le_bytes());
    o.extend_from_slice(b"WGCD");
    n(&mut o, 2);
    n(&mut o, json.len());
    o.extend_from_slice(json.as_bytes());
    n(&mut o, heights.len());
    for h in heights {
        o.extend_from_slice(&h.to_le_bytes());
    }
    n(&mut o, normals.len());
    for c in normals {
        o.extend_from_slice(&c.to_le_bytes());
    }
    n(&mut o, colors.len());
    o.extend_from_slice(colors);
    n(&mut o, vtex.len());
    for v in vtex {
        o.extend_from_slice(&v.to_le_bytes());
    }
    n(&mut o, refs.len());
    o.extend_from_slice(refs);
    o
}

/// A container's references as bytes, every version standing (`usize::MAX`: all the history
/// has). See [`refs_tables_marked`].
fn refs_tables(
    w: &viewcore::world::World,
    src: Option<&HashMap<viewcore::esp::RefNum, viewcore::esp::CellRef>>,
    indoors: bool,
) -> Vec<u8> {
    let items: Vec<viewcore::review::Item> = src
        .map(|m| m.values().map(|r| (r.clone(), viewcore::review::Mark::None, usize::MAX)).collect())
        .unwrap_or_default();
    refs_tables_marked(w, &items, indoors)
}

/// Wraithguard: which references to send, for the cell viewer's "review a mod" - all of
/// them marked for plugin `p` (`review::with`), or the cell with `p` left out
/// (`review::without`). `None` when no plugin is named, or it is not in the load order.
fn review_items(
    w: &viewcore::world::World,
    refs: &HashMap<viewcore::esp::RefNum, viewcore::esp::CellRef>,
    gone: &[viewcore::world::Gone],
    review: Option<&str>,
    without: bool,
    here: &dyn Fn(&[f32; 3]) -> bool,
) -> Option<Vec<viewcore::review::Item>> {
    let name = review.filter(|s| !s.is_empty())?;
    let p = w.plugins.iter().position(|n| n.eq_ignore_ascii_case(name))? as i32;
    Some(if without {
        viewcore::review::without(refs, &w.history, gone, p, here)
    } else {
        viewcore::review::with(refs, &w.history, p)
    })
}

/// A number as the JSON wrote it - `{:.N}` read back - so the page holds the
/// same value it always did (positions to the hundredth, rotations to 1e-5).
fn rounded(v: f32, places: usize) -> f64 {
    format!("{v:.places$}").parse().unwrap_or(0.0)
}

/* Wraithguard: a cell's references, and the models, lights and actors they draw, as bytes
   (`WGTB`, `Tables` in editor.rs), after the grids in `WGCD` (see `pack_cell`). Static
   2026-11-17: JSON only where it is needed; a cell's references were its biggest text after
   the ground. `CellWire.read` (ui/src/17_cell.js) turns them back into the objects the JSON
   was, so every reader of a reference sees what it saw:

   - `refs` `sdddddddissduddddddsissi`: id, pos x y z, rot x y z, scale, from (the plugin, an
     index into the page's list; -1 none), key (the mask's name for it), mark ("" none),
     moved, flags (1 still, 2 groundcover, 4 a door, 16 locked), the door's pos x y z and rot x y z,
     the cell it leads to, then the lock's level (FLTV), key id and trap id, then the stack's count (NAM9, 1 none;
     the tooltip names a stack of 2 or more with it: cs-ghidra/archive/r74_todo_guesses.md 8.3).
   - `doors` `ssss`: a placed door record's id, name, open sound and close sound.
   - `keys` `ss`: a lock's key id and its name.
   - `hist` `ui`: a reference (its row in `refs`) and one plugin that supplied a version of
     it, in order - only for references more than one plugin touched.
   - `models` `ss`: object id (lower case), mesh.
   - `lights` `siuuuui`: id, radius, color r g b, negative (0/1), the record's flags.
   - `actors` (`write_actors` in editor.rs): id, kind (npc / crea / lev), model, twin, health,
     bits, AI Hello. */
fn refs_tables_marked(w: &viewcore::world::World, items: &[viewcore::review::Item], indoors: bool) -> Vec<u8> {
    struct RefRow {
        id: String,
        pos: [f64; 3],
        rot: [f64; 3],
        scale: f64,
        from: i32,
        key: String,
        mark: &'static str,
        moved: f64,
        flags: u64,
        door: Option<([f64; 3], [f64; 3], String)>,
        lock: Option<viewcore::esp::RefLock>,
        count: i32,
    }
    let mut refs: Vec<RefRow> = Vec::new();
    let mut hist: Vec<(usize, i32)> = Vec::new();
    // An object's model, light and actor once each, however many references place it.
    let mut models: Vec<(String, String)> = Vec::new();
    let mut lights: Vec<(String, i32, [u8; 3], bool, i32)> = Vec::new();
    let mut actors: Vec<ActorRow> = Vec::new();
    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
    // Each placed door's name and sounds, and each lock's key name, once each.
    let mut doors: std::collections::BTreeMap<String, viewcore::world::DoorRecord> = std::collections::BTreeMap::new();
    let mut keys: std::collections::BTreeMap<String, String> = std::collections::BTreeMap::new();

    let mut named: Vec<&viewcore::review::Item> = items.iter().collect();
    named.sort_by_key(|(r, _, _)| (r.num.content_file, r.num.index));
    for (r, mark, versions) in named {
        let key = r.id.to_ascii_lowercase();
        let actor = w.actors.get(&key);
        /* Wraithguard: a leveled creature list placed in the cell - a spawn point. Sent
           with the actors, drawn with the model `resolve_leveled` gave it (the list's one
           mesh, or the Construction Set's creature marker). */
        let lev = if actor.is_none() {
            w.objects.get(&key).filter(|o| o.kind == Some(viewcore::objects::ObjKind::LeveledCreature))
        } else {
            None
        };
        /* Gardenfell 18hl: a LIGH record with no mesh is in `lights` and not in `models`;
           it has something to shine, so it goes to the page with an empty model and the
           page places its light at the reference (`bareLights`). */
        if actor.is_none() && lev.is_none() && !w.models.contains_key(&key) && !w.lights.contains_key(&key) {
            continue;
        }
        /* `from` is which plugin in the load order supplied this reference — an index into
           the same plugin list the page already holds, not the name, because a cell can
           carry thousands of references. What people want to know is who put *that* rock
           there, and that is asked by right-clicking it.

           `key` is which reference it *is*, spelled the way the mask spells it: the same
           key `statics_paint` and `paint_stroke` use, so the page can ask "how much paint
           is on this rock" about the rock under the pointer. Empty when the load order
           cannot resolve it. */
        let rkey = viewcore::refkey::RefKey::of(r.num, &w.plugins)
            .map(|k| viewcore::refkey::key_text(&k))
            .unwrap_or_default();
        let row = refs.len();
        // 8: the reference has ZNAM, a save's disabled flag (the page hides it, as Morrowind.exe, unless that is switched off).
        let mut flags = if r.disabled { 8u64 } else { 0 };
        let mut moved = 0.0;
        /* Wraithguard: for reviewing a cell's conflicts - how this reference relates to the
           plugin under review, every plugin that supplied a version of it, and how far the
           load order has moved it from where its first plugin put it. */
        let h = w.history.of(&r.num);
        let n = (*versions).min(h.touched.len());
        if n > 1 {
            hist.extend(h.touched[..n].iter().map(|&p| (row, p)));
            let d = viewcore::review::moved_by(r, &h.poses[..n.min(h.poses.len())]);
            if d > 0.5 {
                moved = rounded(d as f32, 1);
            }
        }
        /* Gardenfell 18ez: a reference whose class the game never animates, on a mesh with
           a `.kf` beside it: the page asks for that mesh `still` (see `mesh_payload`). Said
           only when it changes the picture. Actors and leveled spawns have their own rules. */
        if actor.is_none() && lev.is_none() && !w.anim_ids.contains(&key) {
            let has_kf = w
                .models
                .get(&key)
                .map(|m| w.kf_meshes.contains(&m.replace('\\', "/").to_ascii_lowercase()))
                .unwrap_or(false);
            if has_kf {
                flags |= 1;
            }
        }
        // Wraithguard: grass from a `groundcover=` plugin.
        if usize::try_from(r.plugin).map(|p| w.groundcover.contains(&p)).unwrap_or(false) {
            flags |= 2;
        }
        /* Round 17y: where a door leads, when it teleports. The dialogue offers to open the
           cell on the far side; an interior is named, an exterior is wherever the far
           position falls. */
        let door = r.door.as_ref().map(|d| {
            flags |= 4;
            (
                [rounded(d.pos[0], 2), rounded(d.pos[1], 2), rounded(d.pos[2], 2)],
                [rounded(d.rot[0], 5), rounded(d.rot[1], 5), rounded(d.rot[2], 5)],
                d.cell.clone(),
            )
        });
        /* The reference's lock (cs-ghidra/archive/r52_misc.md 9): FLTV above 0 locks it, and so does a key that names a
           record, whatever the level (flag 16). */
        let lock = r.lock.as_deref().cloned();
        if let Some(l) = &lock {
            let kid = l.key.to_ascii_lowercase();
            let key_found = !kid.is_empty() && w.record_where.contains_key(&kid);
            if l.level > 0 || key_found {
                flags |= 16;
            }
            if key_found {
                let name = w.misc_names.get(&kid).cloned().unwrap_or_default();
                keys.insert(kid, name);
            }
        }
        if let Some(d) = w.doors.get(&key) {
            doors.entry(key.clone()).or_insert_with(|| d.clone());
        }
        refs.push(RefRow {
            id: r.id.clone(),
            pos: [rounded(r.pos[0], 2), rounded(r.pos[1], 2), rounded(r.pos[2], 2)],
            rot: [rounded(r.rot[0], 5), rounded(r.rot[1], 5), rounded(r.rot[2], 5)],
            scale: rounded(r.scale, 4),
            from: r.plugin,
            key: rkey,
            mark: if *mark != viewcore::review::Mark::None { mark.name() } else { "" },
            moved,
            flags,
            door,
            lock,
            count: r.count,
        });
        if !seen.insert(key.clone()) {
            continue;
        }
        if let Some(o) = lev {
            actors.push(lev_row(&key, &o.model));
            continue;
        }
        if let Some(a) = actor {
            // The page decides per reference whether an actor is a corpse worth drawing,
            // and needs its health and persist flag to do so.
            actors.push(actor_row(w, &key, a));
            continue;
        }
        /* Round 17m: the LIGH records among the objects in this cell, so the preview can
           light the scene with them after dark - only lights that burn where they stand
           (OffDefault: "does not burn while placed in a cell"). Round 17y: and the record's
           flags whole (Fire 0x010, Flicker 0x008, Pulse 0x080...). */
        if let Some(li) = w.lights.get(&key) {
            if !li.off_default() {
                lights.push((key.clone(), li.radius.max(16), li.colour, li.negative(), li.flags));
            }
        }
        let mesh = w.model_in(&key, indoors).unwrap_or_default().to_string();
        models.push((key, mesh));
    }

    let mut tb = Tables::new();
    tb.table("refs", "sdddddddissduddddddsissi", refs.len());
    for x in &refs {
        tb.s(&x.id);
        for v in x.pos.iter().chain(x.rot.iter()) {
            tb.d(*v);
        }
        tb.d(x.scale).i(x.from as i64).s(&x.key).s(x.mark).d(x.moved).u(x.flags);
        let (dp, dr, dc) = match &x.door {
            Some((p, r, c)) => (*p, *r, c.as_str()),
            None => ([0.0; 3], [0.0; 3], ""),
        };
        for v in dp.iter().chain(dr.iter()) {
            tb.d(*v);
        }
        tb.s(dc);
        match &x.lock {
            Some(l) => tb.i(i64::from(l.level)).s(&l.key).s(&l.trap),
            None => tb.i(0).s("").s(""),
        };
        tb.i(i64::from(x.count));
    }
    tb.table("doors", "ssss", doors.len());
    for (id, d) in &doors {
        tb.s(id).s(&d.name).s(&d.open).s(&d.close);
    }
    tb.table("keys", "ss", keys.len());
    for (id, name) in &keys {
        tb.s(id).s(name);
    }
    tb.table("hist", "ui", hist.len());
    for (row, p) in &hist {
        tb.u(*row as u64).i(*p as i64);
    }
    tb.table("models", "ss", models.len());
    for (k, m) in &models {
        tb.s(k).s(m);
    }
    tb.table("lights", "siuuuui", lights.len());
    for (k, radius, c, negative, flags) in &lights {
        tb.s(k).i(*radius as i64).u(c[0] as u64).u(c[1] as u64).u(c[2] as u64).u(*negative as u64).i(*flags as i64);
    }
    write_actors(&mut tb, &actors);
    tb.done()
}

/// Who put what here.
///
/// Every surviving reference remembers which plugin supplied it, and the container
/// remembers what the rest of the order did on the way — replaced, deleted, moved in,
/// moved out. The panel that shows this is how you find out that the rock you are looking
/// at came from a mod rather than from Morrowind.esm, and why the count in front of you is
/// not the count the base game had.
fn prov_json(
    w: &viewcore::world::World,
    src: Option<(
        &HashMap<viewcore::esp::RefNum, viewcore::esp::CellRef>,
        &viewcore::world::CellProv,
    )>,
) -> String {
    let mut prov = String::from("{\"sources\":{");
    let Some((list, p)) = src else {
        prov.push_str("},\"replaced\":0,\"deleted\":0,\"movedOut\":0,\"movedIn\":0}");
        return prov;
    };
    let mut by: Vec<(usize, usize)> = Vec::new();
    for r in list.values() {
        if r.plugin < 0 {
            continue;
        }
        let pi = r.plugin as usize;
        match by.iter_mut().find(|(i, _)| *i == pi) {
            Some(e) => e.1 += 1,
            None => by.push((pi, 1)),
        }
    }
    by.sort_by_key(|(i, _)| *i);
    for (n, (pi, count)) in by.iter().enumerate() {
        if n > 0 {
            prov.push(',');
        }
        prov.push('"');
        viewcore::json::escape_into(w.plugins.get(*pi).map(|s| s.as_str()).unwrap_or("?"), &mut prov);
        prov.push_str(&format!("\":{}", count));
    }
    prov.push_str(&format!(
        "}},\"replaced\":{},\"deleted\":{},\"movedOut\":{},\"movedIn\":{}}}",
        p.replaced, p.deleted, p.moved_out, p.moved_in
    ));
    prov
}

/// A plugin's file name by index, or an empty string for "nobody said".
///
/// Deliberately not next to the command it serves: a helper written between a
/// `#[tauri::command]` attribute and its function steals the attribute, and what that
/// looks like is `generate_handler!` failing to find a macro for a command that is
/// plainly there. Cost a build.
fn plugin_name(w: &viewcore::world::World, ix: Option<usize>) -> &str {
    ix.and_then(|i| w.plugins.get(i)).map(|s| s.as_str()).unwrap_or("")
}

/// Everything the viewport needs to draw one interior, by name.
///
/// The same answer `cell_data` gives (`WGCD`), minus everything that is about ground: no
/// heights, no normals, no vtex, no coverage layers, and `hasLand` false. A room is its
/// contents.
///
/// Keyed by name because an interior has no grid — which is the whole of the bug this
/// exists to fix. `CellData.loadCell` asked for `(gx, gy)`, an interior has none, so every
/// one of them arrived as (0, 0) and quietly loaded whichever exterior sits at the origin.
/// Matched without regard to case, like every other name in the tool (§50).
#[tauri::command(async)]
fn interior_data(
    name: String,
    review: Option<String>,
    without: Option<bool>,
    state: State,
) -> Result<tauri::ipc::Response, String> {
    let w = { state.app().world.clone() }
        .ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let room = w.room(&name).ok_or_else(|| viewcore::msg!("eng.no_interior", name = name))?;

    let gone = &w.history.interior(&viewcore::world::room_key(&name)).gone;
    let reviewed = review_items(&w, &room.refs, gone, review.as_deref(), without.unwrap_or(false), &|_| true);
    let refs = match &reviewed {
        Some(items) => refs_tables_marked(&w, items, !room.quasi),
        None => refs_tables(&w, Some(&room.refs), !room.quasi),
    };
    let prov = prov_json(&w, Some((&room.refs, &room.prov)));

    let mut out = J::obj();
    out.str("name", &room.name)
        .str("region", "")
        .bool("interior", true)
        // No grid. Sent as nought rather than left out so the page's reader has the same
        // shape to read either way, and `kind` is what says which this is.
        .num("gx", 0.0)
        .num("gy", 0.0)
        .bool("hasLand", false)
        /* An interior's water is wherever its own record put it, and unlike an exterior's
           sea that is not always zero. Absent means the room has none — a cellar with a
           flooded floor and a cellar with a dry one are different rooms. */
        .raw(
            "water",
            &match room.water {
                Some(z) => format!("{z:.2}"),
                None => "null".to_string(),
            },
        )
        /* And who decided, which is two answers: the last plugin to state the flag says
           whether there is water at all, the last to state a level says how high. They
           are often different plugins — a patch that re-saves a cell header commonly
           carries no level at all — and when a room's water is somewhere nobody expects,
           these two names are the whole of the explanation. */
        .str("waterFlagFrom", plugin_name(&w, room.water_flag_from))
        .str("waterLevelFrom", plugin_name(&w, room.water_from))
        /* Round 17y: whether the room behaves like an exterior (CELL flag 0x80) and, for
           the ones that do not, the AMBI it is lit by - ambient, sunlight, fog colour and
           density, colours as bytes. A room with no AMBI at all is sent null and the page
           falls back to a flat grey. */
        .bool("quasi", room.quasi)
        /* Wraithguard: the CELL flag "illegal to sleep here" (0x04). The game's NPCs take out no torch in such a room
           (cs-ghidra/archive/r69_open_rows.md; the is-dark test 0x524d00, cs-ghidra/archive/r30.md 5); 18_cellpreview.js
           `npcTorchOut`. */
        .bool("noSleep", room.flags & 0x04 != 0)
        .raw(
            "ambi",
            &match room.ambi {
                Some(a) => format!(
                    "{{\"ambient\":[{},{},{}],\"sunlight\":[{},{},{}],\"fog\":[{},{},{}],\"fogDensity\":{}}}",
                    a.ambient[0], a.ambient[1], a.ambient[2],
                    a.sunlight[0], a.sunlight[1], a.sunlight[2],
                    a.fog[0], a.fog[1], a.fog[2],
                    a.fog_density
                ),
                None => "null".to_string(),
            },
        )
        // No ground: WGCD's grids are empty (`pack_cell`).
        .raw("ltex", "{}")
        .raw("layers", "[]")
        .raw("prov", &prov)
        .raw("landEditors", "[]")
        .raw("landMerged", "null")
        .bool("reviewed", reviewed.is_some());
    Ok(tauri::ipc::Response::new(pack_cell(&out.done(), &[], &[], &[], &[], &refs)))
}


/* ---- profiles ---------------------------------------------------------------
   A profile is the person's setup — obstacle avoidance, placement, export, the
   viewport — and it applies to whatever grass rules are loaded. Several are worth
   keeping: a quick one for looking around, a careful one for the real export, one
   somebody sent you. So each is a file beside the program and a small state file
   records which is in use.

   Everything below is a thin wrapper over `viewcore::profiles`, which does the work
   against a directory it is handed and is therefore testable without a window. */

/// The program's own folder. Two things live here and nowhere else: the state file that
/// records which profile, which rules and *where the store is*, and the caches nobody
/// keeps by hand — the mesh index and the wording file. Round 9 item 5 moved everything
/// else out from under it.
fn app_dir() -> Result<PathBuf, String> {
    viewcore::profiles::dir_beside_exe()
}

/// Where the `.toml` files are kept: profiles, grass rules, the working mesh setups.
/// Beside the program until Settings says otherwise.
fn store() -> Result<PathBuf, String> {
    Ok(viewcore::profiles::store_dir(&app_dir()?))
}

/* ---- where the .toml files live (round 9 item 5) ---------------------------------

   Robin: "I want to be able to set where I store all my .toml files (except the one
   that keeps tabs of which profiles are loaded etc.). Default should be next to the
   .exe… When I choose where to save the files and I already have existing files they
   are moved to that folder by Gardenfell."

   So: the state file stays beside the program and carries one extra line saying where
   everything else is; choosing a folder moves what is there into it; a name already
   taken in the destination is reported and left alone rather than overwritten, because
   the file already there is somebody's work too.
   ---------------------------------------------------------------------------------- */

/// The game's sky, as the connected install describes it — round 13. The weather colour
/// ramp from the load order's ini, Weather Adjuster's per-region presets from the
/// overlay, MGE.ini's fog. See `viewcore::weather`.
#[tauri::command(async)]
fn atmosphere(state: State) -> Result<String, String> {
    let (order, layout, vfs) = {
        let app = state.app();
        (app.order_file.clone(), app.layout.clone(), app.vfs.clone())
    };
    let Some(order) = order else { return Err(viewcore::msg!("eng.no_install_is")) };
    let Some(vfs) = vfs else { return Err(viewcore::msg!("eng.no_install_is")) };
    let layout = layout.unwrap_or_default();
    // All ten weathers (patch 0004); Gardenfell's own reader keeps Clear only.
    Ok(viewcore::weather::atmosphere_json_with(&order, &vfs, &layout, &viewcore::weather::ALL_WEATHERS))
}








/* ---------------------------------------------------------------------------------
   Favourites.

   Starred entries live beside the exe, in the same state file the active profile does,
   because a favourite is about the mods *this* install has rather than about any one
   set of rules. Keyed by kind, not by picker: star a ground texture once and it is at
   the top of every list that offers ground textures.
   --------------------------------------------------------------------------------- */

#[tauri::command(async)]
fn favourites_list() -> Result<String, String> {
    let dir = app_dir()?;
    let mut out = J::obj();
    for (kind, items) in viewcore::profiles::favourites(&dir) {
        let mut arr = String::from("[");
        for (i, it) in items.iter().enumerate() {
            if i > 0 {
                arr.push(',');
            }
            arr.push('"');
            viewcore::json::escape_into(it, &mut arr);
            arr.push('"');
        }
        arr.push(']');
        out.raw(&kind, &arr);
    }
    Ok(out.done())
}

#[tauri::command(async)]
fn favourite_set(kind: String, item: String, on: bool) -> Result<(), String> {
    viewcore::profiles::set_favourite(&app_dir()?, &kind, &item, on)
}

/* ---- language packs (round 18aq, wording-plan.md phase 2) ------------------------

   The engine owns the files: it finds every `gardenfell.<code>.toml` in `languages\`
   under the store (round 18as — beside the program, or in the folder Settings chose),
   parses and checks it against the embedded catalogue, and says what it found. The page
   does the wording. Nothing here touches the state — a pack is a fact about a folder. */

/// Every pack in the language folder, with its coverage and its refused lines.
#[tauri::command(async)]
fn lang_list() -> Result<String, String> {
    let dir = viewcore::profiles::languages_dir()?;
    let packs: Vec<String> = viewcore::lang::list(std::slice::from_ref(&dir)).iter().map(viewcore::lang::listed_json).collect();
    let mut o = viewcore::json::J::obj();
    o.str("dir", &dir.display().to_string()).raw("packs", &format!("[{}]", packs.join(",")));
    Ok(o.done())
}

/// One pack whole, for the page to apply. An error names the file the profile asked
/// for and the folder looked in, which is the start-up warning's wording material.
#[tauri::command(async)]
fn lang_get(code: String) -> Result<String, String> {
    let dir = viewcore::profiles::languages_dir()?;
    let (path, pack) = viewcore::lang::get(std::slice::from_ref(&dir), &code)?;
    Ok(viewcore::lang::pack_json(&path, &pack))
}

/// Starts a pack: `gardenfell.<code>.toml` in the language folder, the template with
/// its header filled in and every value empty for the person to write. Refuses to write
/// over one that is there — that is somebody's translation. Round 18as, "Create new
/// language file".
#[tauri::command(async)]
fn lang_create(code: String, name: String) -> Result<String, String> {
    let dir = viewcore::profiles::languages_dir()?;
    let code = code.trim();
    let text = viewcore::lang::new_pack(code, &name)?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}: {}", dir.display(), e))?;
    let path = dir.join(viewcore::lang::file_for(code));
    if path.exists() {
        return Err(viewcore::msg!("eng.pack_exists", file = path.display().to_string()));
    }
    std::fs::write(&path, text).map_err(|e| format!("{}: {}", path.display(), e))?;
    let mut o = viewcore::json::J::obj();
    o.str("file", &path.display().to_string()).str("dir", &dir.display().to_string());
    Ok(o.done())
}

/// Refreshes a pack against the current catalogue in place — every value kept, new keys
/// appended empty with their English above, orphans listed at the end — with the old
/// text kept under `backups\languages\` like every other file's last version (round 18v).
/// Answers what changed.
#[tauri::command(async)]
fn lang_update(code: String) -> Result<String, String> {
    let store = store()?;
    let name = viewcore::lang::file_for(&code);
    let rel = std::path::Path::new(viewcore::lang::LANG_DIR).join(&name).to_string_lossy().into_owned();
    let path = store.join(&rel);
    if !path.is_file() {
        return Err(viewcore::msg!("eng.pack_missing_file", file = name));
    }
    let old = std::fs::read_to_string(&path).map_err(|e| format!("{}: {}", path.display(), e))?;
    let (text, added, orphans) = viewcore::lang::update(&old).map_err(|e| format!("{}: {}", name, e))?;
    viewcore::profiles::keep_backup(&store, &rel, text.as_bytes());
    // Round 18bf (I6): beside it and renamed over, like every other write in this file.
    write_file_whole(&path, text.as_bytes())?;
    let mut o = viewcore::json::J::obj();
    o.str("file", &path.display().to_string())
        .str("backup", &viewcore::profiles::backup_path(&store, &rel).map(|p| p.display().to_string()).unwrap_or_default())
        .int("added", added as u64)
        .raw("orphans", &viewcore::json::string_array(&orphans));
    Ok(o.done())
}

/// Opens a folder of this program's in the system's file browser: `what` is "store" —
/// where the .toml files are kept, beside the program or wherever Settings put them — or
/// "languages", the packs' folder under it. Made if it is not there yet: "Open languages
/// folder" on a fresh copy is how a person finds where a pack goes. Answers the path.
/// Round 18as.
///
/// `GARDENFELL_NO_OPEN` in the environment opens nothing and answers the same: a test
/// suite has no desktop to put a window on.
#[tauri::command(async)]
fn open_folder(what: String) -> Result<String, String> {
    let dir = match what.as_str() {
        "languages" => viewcore::profiles::languages_dir()?,
        _ => store()?,
    };
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}: {}", dir.display(), e))?;
    if std::env::var_os("GARDENFELL_NO_OPEN").is_none() {
        viewcore::profiles::show_folder(&dir)?;
    }
    let mut o = viewcore::json::J::obj();
    o.str("dir", &dir.display().to_string());
    Ok(o.done())
}


/// Write any file the user picked, as text.
///
/// Round 18bf (I6): beside it and renamed over. This is the command the rules file, the
/// profile and the `.ini` export all go out through, and truncating somebody's rules
/// file with half a rules file is the failure `write_file_whole` exists to prevent.
#[tauri::command(async)]
fn write_text(path: String, text: String) -> Result<(), String> {
    write_path_whole(&path, text.as_bytes())
}

/* Security F5 (the second audit, 2026-11-23): where the page may have the program write.
 *
 * The page names the file for every export, every Save as and every output folder, and the
 * commands used to write wherever it said. A page that is only showing a mod's text cannot
 * name anything, but one that ran a script it should not have could have had this program
 * write over a startup script or a settings file of the person's. So a write to a path the
 * page names is taken only when the person chose that path, in a way the page cannot fake:
 *
 *   * a file or folder they picked in a file dialog this run - the dialog is opened from
 *     Rust (`pick::path_pick`) and its answer is recorded here before the page sees it;
 *   * a path the page names that they then allowed in the program's own message box
 *     (`pick::path_allow`), which says the path in full - typed output folders and the
 *     paths a page keeps from an earlier run come this way;
 *   * the settings file the program was started with (`--extra` `settingsFile`), or the
 *     one beside it.
 *
 * A refused write answers `WG_NOT_GRANTED:` and the path, and the page (`Engine.inv`)
 * asks with the message box and tries once more. Paths are compared after `..` and links
 * are taken out, and without case on Windows. Grants last until the program closes. */
pub mod granted {
    use std::path::{Component, Path, PathBuf};
    use std::sync::Mutex;

    /// What a refused write's message starts with; the path follows.
    pub const REFUSED: &str = "WG_NOT_GRANTED:";

    static FILES: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());
    static FOLDERS: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());

    /// The path as it is on disk: absolute, `.` and `..` taken out, the links in the part
    /// that exists followed, and in lower case on Windows.
    pub fn norm(p: &Path) -> PathBuf {
        let abs = if p.is_absolute() { p.to_path_buf() } else { std::env::current_dir().unwrap_or_default().join(p) };
        let mut flat = PathBuf::new();
        for c in abs.components() {
            match c {
                Component::ParentDir => {
                    flat.pop();
                }
                Component::CurDir => {}
                c => flat.push(c),
            }
        }
        // The deepest part that exists, with its links followed; the rest put back on.
        let mut head = flat.clone();
        let mut tail = Vec::new();
        let real = loop {
            if let Ok(r) = std::fs::canonicalize(&head) {
                let mut r = r;
                for t in tail.iter().rev() {
                    r.push(t);
                }
                break r;
            }
            match (head.file_name().map(|n| n.to_os_string()), head.parent().map(Path::to_path_buf)) {
                (Some(n), Some(up)) => {
                    tail.push(n);
                    head = up;
                }
                _ => break flat,
            }
        };
        if cfg!(windows) {
            PathBuf::from(real.to_string_lossy().to_lowercase())
        } else {
            real
        }
    }

    fn add(list: &Mutex<Vec<PathBuf>>, p: &Path) {
        let n = norm(p);
        let mut l = list.lock().unwrap_or_else(|e| e.into_inner());
        if !l.contains(&n) {
            l.push(n);
        }
    }

    /// A file the person chose: it may be written.
    pub fn file(p: &Path) {
        add(&FILES, p)
    }

    /// A folder the person chose: anything in it may be written.
    pub fn folder(p: &Path) {
        add(&FOLDERS, p)
    }

    /// Whether the person chose this path, or a folder it is in. A picture beside a file
    /// they chose, with its name (`NAME.png`), is theirs too: the cell report's view.
    pub fn may_write(p: &Path) -> bool {
        let n = norm(p);
        let files = FILES.lock().unwrap_or_else(|e| e.into_inner());
        let png = n.extension().is_some_and(|e| e.eq_ignore_ascii_case("png"));
        let companion = |f: &PathBuf| png && f.parent() == n.parent() && f.file_stem().is_some() && f.file_stem() == n.file_stem();
        files.iter().any(|f| *f == n || companion(f)) || FOLDERS.lock().unwrap_or_else(|e| e.into_inner()).iter().any(|f| n.starts_with(f))
    }

    /// The path, when it may be written; otherwise the refusal the page asks about.
    pub fn check(p: &str) -> Result<PathBuf, String> {
        let p = p.trim();
        if p.is_empty() {
            return Err("no path was given".into());
        }
        let path = PathBuf::from(p);
        if may_write(&path) {
            Ok(path)
        } else {
            Err(format!("{REFUSED}{p}"))
        }
    }

    /// A plugin written over in place (Remove / Rename Master, a bulk take, the Editor's
    /// in-place build): one that is there, with a plugin's name. The writers read it as a
    /// plugin before they write it, so nothing else gets this far; any other path the page
    /// names is one the person has to have chosen.
    pub fn plugin_in_place(p: &str) -> Result<PathBuf, String> {
        let path = PathBuf::from(p.trim());
        let ext = path.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
        if path.is_file() && matches!(ext.as_str(), "esp" | "esm" | "omwaddon" | "omwgame") {
            Ok(path)
        } else {
            check(p)
        }
    }

    /// What a refused run's message starts with: a program the page names (an external
    /// tes3cmd, typed or kept in the settings file) is run only when the person picked it
    /// in a dialog this run or allowed it in the message box.
    pub const REFUSED_RUN: &str = "WG_NOT_GRANTED_RUN:";

    /// The program, when the person chose it; otherwise the refusal the page asks about.
    pub fn check_run(p: &str) -> Result<PathBuf, String> {
        check(p).map_err(|e| e.replacen(REFUSED, REFUSED_RUN, 1))
    }

    /// For the tests: forget every grant.
    #[cfg(test)]
    pub fn clear() {
        FILES.lock().unwrap_or_else(|e| e.into_inner()).clear();
        FOLDERS.lock().unwrap_or_else(|e| e.into_inner()).clear();
    }
}


/// Round 18r: where the mouse pointer is, and whether it can be seen.
///
/// The one command in this file that touches a `Window`, and the note at the top says
/// none of them does - so here is why this one has to, and why it is still safe.
///
/// **Why.** Turning the head in the WASD scheme needs a pointer with no edge to run into.
/// The web answer is the pointer lock, and every engine that draws this window puts a
/// bubble on the screen when a page takes it - "If you want to see the cursor, press ESC",
/// naming `tauri.localhost` in the built app. It is the browser's own chrome; no page can
/// suppress it. So the page does what a native game does instead: hide the pointer, and
/// put it back in the middle of the viewport whenever it strays. Nothing is locked, the
/// browser has nothing to announce, and the turn still never runs out of desk.
///
/// **Why it is safe off the main thread.** The rule at the top is about *work*: a command
/// without `async` runs on the thread the window is drawn on, and work there freezes the
/// application. This does no work - it hands two numbers to the runtime, which dispatches
/// the window call to the main thread itself. It is `async` like all the rest.
///
/// `x`/`y` are logical pixels in the window's own coordinates, which is what
/// `set_cursor_position` takes; `show` is left out entirely on the calls that only move
/// the pointer, because a visibility flag toggled fifteen times a second is a good way to
/// find out that some platform counts them.
///
/// **Hide before moving, move before showing.** Robin: "The cursor is visible when it
/// teleports to the center and then goes invisible. I want it to go invisible first, then
/// teleport. Same when revealed, but in reverse: Teleport to old position first while
/// invisible, then reveal." Which is one rule rather than two: the pointer is never on
/// screen while it is being moved, whichever direction the call is going.
///
/// **Held inside the window while Play looks (`grab`).** Static 2027-01-01: "its possible for
/// the mouse to leave the app and limit mouselook". A park only happens on a move the page
/// sees, and a fast flick can carry the hidden pointer out of the window between two moves:
/// the page then stops hearing it, the turn stops at the edge, and a click there lands on
/// whatever is behind. So Play's free look also asks the window to hold the pointer inside
/// itself (`set_cursor_grab`: the client area, on Windows) for as long as the look is on, and
/// lets it go with the look (Shift+Esc, a menu, another window). It is no pointer lock, so
/// the browser still has nothing to announce. Not on macOS, where a grab pins the pointer in
/// one place and the park could no longer move it, and Tauri has no grab on Linux: there the
/// park alone holds it, as before.
/// `grab` is left out on every call that only moves or shows the pointer. A grab that fails
/// is not an error: the park still works, as it did before.
#[tauri::command(async)]
fn cursor_park(
    show: Option<bool>,
    x: Option<f64>,
    y: Option<f64>,
    grab: Option<bool>,
    window: tauri::Window,
) -> Result<(), String> {
    let hiding = show == Some(false);
    // Let go before anything else, held after the pointer is where it should be (below).
    if grab == Some(false) {
        cursor_grab(&window, false);
    }
    if hiding {
        window.set_cursor_visible(false).map_err(|e| e.to_string())?;
    }
    if let (Some(x), Some(y)) = (x, y) {
        if x.is_finite() && y.is_finite() {
            window
                .set_cursor_position(tauri::LogicalPosition::new(x, y))
                .map_err(|e| e.to_string())?;
        }
    }
    if grab == Some(true) {
        cursor_grab(&window, true);
    }
    if let Some(v) = show {
        if !hiding {
            window.set_cursor_visible(v).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// `cursor_park`'s hold on the pointer (see there): nothing on macOS, and a failure is let be.
fn cursor_grab(window: &tauri::Window, grab: bool) {
    if cfg!(target_os = "macos") {
        return;
    }
    let _ = window.set_cursor_grab(grab);
}

/* ---- working outside the lock ------------------------------------------------------

   Every command runs off the main thread now (§43), which stopped the window freezing —
   but they all still queued behind one mutex, so nine cells were nine scatters one after
   another. The heavy ones read the world and change nothing in it, so they take a handle
   under the lock, let the lock go, and do the work outside it. Nine cells then scatter on
   nine threads.

   The `Arc`s are what make that cheap: a handle is a pointer, where cloning the world
   would be hundreds of megabytes. The rules and the profile *are* copied, and that is
   deliberate — they are small, a command must not read them half-changed, and
   `preview::enabled` was already copying the selectors it keeps.
   ------------------------------------------------------------------------------------ */

/// The overlay on its own, for the commands that only read files.
fn vfs_of(state: &State) -> Result<std::sync::Arc<Vfs>, String> {
    let app = state.app();
    app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))
}

/// Writes a file without destroying the one already there — round 18bf (I6).
///
/// `fs::write` truncates first and writes after, so a run that fails part way through
/// leaves a **truncated** file where a working one was. For a profile or a rules file
/// that is survivable — those have a ten-deep backup floor under them — but an export
/// has none, and overwriting a good `Grass.esp` with half a `Grass.esp` is the one
/// failure in this program that loses something the person cannot get back by pressing
/// the button again (the run that would rebuild it is the run that just failed).
///
/// So: written beside it under a temporary name, then renamed over. `fs::rename` replaces
/// an existing file on Windows and on Unix, and it is atomic on both — the old file
/// stands whole until the new one is whole. A failure at any point leaves the original
/// exactly as it was and takes the temporary away with it.
fn write_file_whole(path: &std::path::Path, bytes: &[u8]) -> Result<(), String> {
    let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let tmp = path.with_file_name(format!(".{name}.gfnew"));
    let cleanup = |e: String| {
        let _ = std::fs::remove_file(&tmp);
        e
    };
    std::fs::write(&tmp, bytes).map_err(|e| cleanup(format!("{}: {e}", tmp.display())))?;
    std::fs::rename(&tmp, path).map_err(|e| cleanup(format!("{}: {e}", path.display())))?;
    Ok(())
}

/// [`write_file_whole`] for a path the caller holds as a string.
/// A path the page names, written whole - when the person chose it (`granted`).
fn write_path_whole(path: &str, bytes: &[u8]) -> Result<(), String> {
    write_file_whole(&granted::check(path)?, bytes)
}




/// Read a file through the overlay, for the meshes and textures the viewport draws.
/// Reads one asset out of the overlay.
///
/// Returned as an ipc Response so the bytes travel the binary channel. A plain
/// `Vec<u8>` would be serialised as a JSON array of numbers — roughly six times
/// the size, and parsed as text at the other end.
#[tauri::command(async)]
fn read_asset(path: String, state: State) -> Result<tauri::ipc::Response, String> {
    // Held only long enough to take the handle: a cell load reads a hundred of these
    // and none of them should queue behind a scatter. See `snapshot`.
    let v = vfs_of(&state)?;
    /* Textures go through the family resolver — the file behind `Tx_AC_rock_01.tga` is
       usually `tx_ac_rock_01.dds` in whichever mod overrode it, and asking for the
       stated spelling across the whole overlay finds vanilla's copy at the bottom of
       the order instead. The page used to walk the extensions itself, one call each,
       which could only ever be extension-major and so could only ever get this wrong. */
    let n = viewcore::vfs::norm(&path);
    let is_tex = viewcore::vfs::Vfs::TEX_EXTS.iter().any(|e| n.ends_with(e));
    let p = if is_tex {
        v.resolve_texture(&n).or_else(|| v.resolve(&n))
    } else {
        v.resolve_mesh(&path).or_else(|| v.resolve(&path))
    }
    .ok_or_else(|| viewcore::msg!("eng.not_in_load_order", path = path))?;
    let bytes = v.load(&p).ok_or_else(|| viewcore::msg!("eng.could_not_read", path = path))?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// One texture, ready for the GPU.
///
/// The page used to read the file over `read_asset` and decode it in JavaScript, on the
/// thread the window is drawn on: **11.7 ms for a 1024² DXT1**, and then uploaded
/// uncompressed at eight times the file's size in video memory. A busy cell touches
/// hundreds of them.
///
/// Now the blocks are handed over as they are whenever the page can upload them, and
/// anything else is decoded here — off that thread, on a command that already runs in
/// parallel with the others (§43, §46). `want_bc` is the page saying whether it has
/// `WEBGL_compressed_texture_s3tc`; without it, compressed files come back as RGBA.
///
/// ```text
/// "GDN2" | u32 headLen | JSON header | levels, largest first | thumbnail
/// ```
///
/// The header names the kind (`bc1`/`bc2`/`bc3`/`rgba`/`file`), the size, each level's
/// size in pixels and bytes, and the thumbnail's size. `file` means the payload is the
/// file's own bytes for `createImageBitmap` — PNG, JPEG and BMP are the browser's job,
/// and it does them off the main thread anyway.
/// The bytes `texture_data` answers with, for one texture. `max_size` (round 16b) drops
/// the mip levels above it - a 4096² replacer arrives as its own 2048² mip, which is
/// the file's own pixels and, at the viewport's size, all of them that can be seen;
/// the two levels dropped were four fifths of the bytes. Textures without a mip chain
/// are sent whole: there is nothing smaller to send.
/// Wraithguard: a texture a NIF carries inside itself (`__nifpx/<record>@<mesh>`): the
/// mesh read again (as `mesh_payload` found it) and the record's pixels decoded.
fn embedded_payload(v: &Vfs, path: &str) -> Option<Result<(viewcore::img::Texture, String), String>> {
    let (ix, owner) = viewcore::nif::embedded_name(path)?;
    let disk = std::path::Path::new(owner.strip_prefix("file:").unwrap_or(owner));
    let bytes = if owner.starts_with("file:") || (disk.is_absolute() && disk.is_file()) {
        std::fs::read(disk).ok()
    } else {
        v.resolve_mesh(owner).or_else(|| v.resolve(owner)).and_then(|p| v.load(&p))
    };
    let Some(bytes) = bytes else {
        return Some(Err(viewcore::msg!("eng.not_in_load_order", path = owner)));
    };
    Some(match viewcore::nif::embedded_texture(&bytes, ix) {
        Some((w, h, px)) => Ok((viewcore::img::from_rgba(w, h, px), format!("inside {owner}"))),
        None => Err(format!("{owner}: its texture record {ix} is not pixel data this viewer reads")),
    })
}

/// Wraithguard (CSSE's icon overrides, TODO): an icon found in a folder of replacements, which stands above every
/// data folder for the files under `Icons\` (`key` as `vfs::norm` gives it: `icons/a/b.tga`). The folder holds what
/// `Icons\` holds (`b.tga` for `Icons\b.tga`, subfolders the same), found without case. Looked for as the game looks
/// in its own folders (`cs-ghidra/archive/r19.md` 1): a `.tga` or `.bmp` as `.dds` first, then as named.
fn icon_override(dir: &std::path::Path, key: &str) -> Option<std::path::PathBuf> {
    let rest = key.strip_prefix("icons/").filter(|r| !r.is_empty())?;
    let mut cands: Vec<String> = Vec::new();
    if let Some((stem, ext)) = rest.rsplit_once('.').filter(|(_, e)| !e.contains('/')) {
        if ext == "tga" || ext == "bmp" {
            cands.push(format!("{stem}.dds"));
        }
    }
    cands.push(rest.to_string());
    cands.iter().find_map(|c| find_without_case(dir, c))
}

/// `rel` (`/`-separated, lower case) under `dir`, each part matched without case; a part that climbs out
/// (`..`) or is empty finds nothing.
fn find_without_case(dir: &std::path::Path, rel: &str) -> Option<std::path::PathBuf> {
    let mut at = dir.to_path_buf();
    for part in rel.split('/') {
        if part.is_empty() || part == "." || part == ".." {
            return None;
        }
        let exact = at.join(part);
        at = if exact.exists() {
            exact
        } else {
            std::fs::read_dir(&at).ok()?.flatten().map(|e| e.path()).find(|p| {
                p.file_name().is_some_and(|n| n.to_string_lossy().to_lowercase() == part)
            })?
        };
    }
    at.is_file().then_some(at)
}

fn texture_payload(v: &Vfs, path: &str, bc: bool, extra: viewcore::img::Extra, max_size: u32) -> Result<Vec<u8>, String> {
    texture_payload_with(v, path, bc, extra, max_size, None)
}

/// [`texture_payload`], an icon looked for first in `icons`, the folder of replacements ([`icon_override`]).
fn texture_payload_with(
    v: &Vfs,
    path: &str,
    bc: bool,
    extra: viewcore::img::Extra,
    max_size: u32,
    icons: Option<&std::path::Path>,
) -> Result<Vec<u8>, String> {
    /* Wraithguard: a distant object's texture (`lod_payload` names them `__far/...`): the same
       file at 128 pixels at most, under its own name so the page keeps it apart from the
       full-size copy a near object of the same texture uses. */
    let (path, max_size) = match path.strip_prefix(FAR_TEX).or_else(|| path.strip_prefix("__far\\")) {
        Some(p) => (p, if max_size == 0 { FAR_TEX_SIZE } else { max_size.min(FAR_TEX_SIZE) }),
        None => (path, max_size),
    };
    let n = viewcore::vfs::norm(path);
    /* Wraithguard: what this texture cost and what was done to it, for the Report's
       bundle lines (slow cell loads, 2026-10): the file's own size before the detail cut,
       the bytes read from disk, which cut applied ("dds" a partial read, "levels" mips
       dropped after a whole read, "halved" straight RGBA shrunk here), its format by
       extension, and the engine's time on it. */
    let clock = std::time::Instant::now();
    let mut cuts: Vec<&str> = Vec::new();
    let mut orig: Option<(u32, u32)> = None;
    let mut ext = String::new();
    let (mut t, from, bytes) = if let Some(got) = embedded_payload(v, path) {
        let (t, from) = got?;
        ext.push_str("nif");
        (t, from, Vec::new())
    } else {
        let p = icons
            .and_then(|d| icon_override(d, &n))
            .map(viewcore::vfs::Loc::Disk)
            .or_else(|| v.resolve_texture(&n))
            .or_else(|| v.resolve(&n))
            .ok_or_else(|| viewcore::msg!("eng.not_in_load_order", path = path))?;
        ext = match &p {
            viewcore::vfs::Loc::Disk(d) => d.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default(),
            viewcore::vfs::Loc::Packed { key, .. } => key.rsplit_once('.').map(|(_, e)| e.to_ascii_lowercase()).unwrap_or_default(),
        };
        // Wraithguard: a DDS is read only as far as the Texture detail keeps (its header,
        // then from the first level kept to the end; `img::dds_trim`): a 4096 texture at
        // 512 is a third of a megabyte read, not twenty.
        let is_dds = ext == "dds";
        let mut trimmed = None;
        if is_dds && max_size > 0 {
            if let Some(head) = v.load_range(&p, 0, viewcore::img::DDS_HEAD) {
                if let Some((at, mut cut)) = viewcore::img::dds_trim(&head, max_size) {
                    if let Some(rest) = v.load_range(&p, at, usize::MAX) {
                        // The header's own size, before `dds_trim` rewrote it for the level kept.
                        orig = Some((u32::from_le_bytes([head[16], head[17], head[18], head[19]]),
                                     u32::from_le_bytes([head[12], head[13], head[14], head[15]])));
                        cut.extend(rest);
                        trimmed = Some(cut);
                    }
                }
            }
        }
        let bytes = match trimmed {
            Some(b) => {
                cuts.push("dds");
                b
            }
            None => v.load(&p).ok_or_else(|| viewcore::msg!("eng.could_not_read", path = path))?,
        };
        // Where it came from, for the report: a decode error names the file that failed.
        let from = p.ident(v);
        let t = viewcore::img::read_with(&bytes, &n, bc, extra).map_err(|e| format!("{e} — {from}"))?;
        (t, from, bytes)
    };
    let (src_w, src_h) = orig.unwrap_or((t.w, t.h));
    if max_size > 0 && t.levels.len() > 1 {
        let had = t.levels.len();
        while t.levels.len() > 1 && t.levels[0].0.max(t.levels[0].1) > max_size {
            t.levels.remove(0);
        }
        if t.levels.len() < had {
            cuts.push("levels");
        }
        t.w = t.levels[0].0;
        t.h = t.levels[0].1;
    }
    // Wraithguard: one level of straight RGBA (no mips in the file, or a format decoded
    // here) has none to drop, so it is halved down to the detail instead of sent whole.
    if max_size > 0 && t.levels.len() == 1 && matches!(t.kind, viewcore::img::Kind::Rgba) && t.w.max(t.h) > max_size {
        let (w, h, px) = std::mem::take(&mut t.levels[0]);
        let (w, h, px) = viewcore::img::shrink_rgba(w, h, px, max_size);
        t.levels[0] = (w, h, px);
        t.w = w;
        t.h = h;
        cuts.push("halved");
    }

    let mut head = J::obj();
    head.str("kind", t.kind.name()).int("w", t.w as u64).int("h", t.h as u64).int("depth", t.depth as u64).str("from", &from);
    /* Round 17n: what the alpha channel is for — opaque, a stencil, or a real gradient.
       A NiAlphaProperty says how to draw a shape but not what its texture holds, and the
       two want opposite treatment: cutting a gradient at a threshold turned Vivec's
       waterfalls into hard stencils. Read at full resolution in `img::read`. */
    head.str("alpha", t.alpha.name());
    head.str("ext", &ext)
        .int("srcW", src_w as u64)
        .int("srcH", src_h as u64)
        .int("read", bytes.len() as u64)
        .str("cut", &cuts.join("+"))
        .int("us", clock.elapsed().as_micros().min(u64::MAX as u128) as u64);
    let levels: Vec<String> = t
        .levels
        .iter()
        .map(|(lw, lh, b)| {
            let mut o = J::obj();
            o.int("w", *lw as u64).int("h", *lh as u64).int("bytes", b.len() as u64);
            o.done()
        })
        .collect();
    head.raw("levels", &viewcore::json::raw_array(&levels));
    if let Some((tw, th, tb)) = &t.thumb {
        let mut o = J::obj();
        o.int("w", *tw as u64).int("h", *th as u64).int("bytes", tb.len() as u64);
        head.raw("thumb", &o.done());
    }
    let head = head.done();

    let mut out = Vec::with_capacity(8 + head.len() + bytes.len());
    out.extend_from_slice(b"GDN2");
    out.extend_from_slice(&(head.len() as u32).to_le_bytes());
    out.extend_from_slice(head.as_bytes());
    for (_, _, b) in &t.levels {
        out.extend_from_slice(b);
    }
    if let Some((_, _, tb)) = &t.thumb {
        out.extend_from_slice(tb);
    }
    Ok(out)
}

#[tauri::command(async)]
fn texture_data(
    path: String,
    bc: Option<bool>,
    max_size: Option<u32>,
    bcx: Option<Vec<String>>,
    icons: Option<String>,
    state: State,
) -> Result<tauri::ipc::Response, String> {
    let v = vfs_of(&state)?;
    // `icons`: the Editor's folder of replacement icons (`icon_override`), only for a file under `Icons\`.
    let icons = icons.filter(|d| !d.trim().is_empty()).map(std::path::PathBuf::from);
    Ok(tauri::ipc::Response::new(texture_payload_with(
        &v,
        &path,
        bc.unwrap_or(false),
        extra_of(&bcx),
        max_size.unwrap_or(0),
        icons.as_deref(),
    )?))
}

/// Wraithguard: the block formats beyond S3TC the page said it can take (`bcx`).
fn extra_of(bcx: &Option<Vec<String>>) -> viewcore::img::Extra {
    let has = |n: &str| bcx.as_ref().is_some_and(|v| v.iter().any(|x| x == n));
    viewcore::img::Extra { rgtc: has("rgtc"), bptc: has("bptc") }
}

/// One mesh, parsed and ready to draw.
///
/// The page used to read the NIF bytes over this same boundary and parse them again
/// in JavaScript — a second reader of a format with no record lengths, which is
/// where a season of avoidance bugs came from. It now draws what the engine read.
/// The bytes `mesh_data` answers with, and the textures the mesh names - the bundle
/// (below) fetches those in the same call.
/// `still`: the reference's class never animates (Gardenfell 18ez; see `refs_tables_marked`),
/// so the `.kf` beside the mesh is not played. False draws the file as it animates - the
/// mesh viewer, and every request from a page that does not send the flag.
fn mesh_payload(v: &Vfs, w: Option<&World>, path: &str, still: bool) -> Result<(Vec<u8>, Vec<String>), String> {
    /* Wraithguard: an NPC, assembled from its skeleton, body parts and what it wears
       (`viewcore::npc`). The page asks for it by `__npc/<id>`. */
    if let Some((id, mut opts)) = viewcore::npc::npc_request(path) {
        let w = w.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
        // Drawn in what the game's auto-equip pass leaves on it (cs-ghidra/archive/r37.md 3); an NPC with no skills (auto-calculated,
        // without its race or class): the mesh's own pick.
        // Play's character (`look`) says what it wears itself.
        if let Some(npc) = viewcore::npc::def_of(&w.npc, id, &opts).filter(|_| opts.look.is_none()) {
            let npc = &*npc;
            let items: Vec<(String, i32)> = npc.items.iter().map(|(n, i)| (i.clone(), *n)).collect();
            if npc.skills.is_some() {
                opts.worn = Some(worn_items(w, &EquipRules::new(w), npc, &items).into_iter().map(str::to_string).collect());
            }
        }
        let a = viewcore::npc::assemble(&w.npc, v, id, opts)
            .ok_or_else(|| viewcore::msg!("eng.not_in_load_order", path = path))?;
        /* A carried torch's light rides where a lamp's does: its point as the attach
           point, its colour and radius as the light under it (the page reads it for an
           NPC as the LIGH record's light, 18_cellpreview.js). */
        let (attach, light) = match a.light {
            Some(l) => (Some(l.at), Some((l.colour, l.radius))),
            None => (None, None),
        };
        return Ok(payload_of_parts(a.parts, None, attach, a.systems, light));
    }
    // Wraithguard: a distant object's model, simplified (`viewcore::lod`): `__lod/<level>/<mode>/<model>`.
    if let Some(rest) = path.strip_prefix("__lod/").or_else(|| path.strip_prefix("__lod\\")) {
        return lod_payload(v, rest);
    }
    // Wraithguard: a Construction Set marker the viewer carries itself (`viewcore::markers`).
    if let Some(bytes) = viewcore::markers::get(path).filter(|_| path.to_ascii_lowercase().starts_with(viewcore::markers::PREFIX)) {
        return Ok(mesh_payload_of(bytes, None, None, None));
    }
    /* The corpse stand-in has no file. An NPC is assembled from body parts at runtime,
       so there is nothing on disk to draw or to keep grass out of, and the engine
       builds a body-shaped slab instead. The viewport asks for it by the same name the
       obstacle walk uses, and gets the same geometry — which is what makes "what you
       see is what blocks grass" true rather than nearly true. */
    if path == viewcore::world::CORPSE_SLAB {
        let g = viewcore::world::corpse_slab();
        let parts = viewcore::nif::draw_from_geom(&g, "npc-corpse");
        return Ok((viewcore::preview::mesh_bytes(&parts, Some(&g)), Vec::new()));
    }
    /* Wraithguard: `file:<path>` (or an absolute path) is one mod's own copy of a mesh (the mesh viewer's
       compare), read straight from disk; its textures still resolve through the setup,
       as the game would draw it. Its `.kf` is the file beside it, when there is one. */
    let disk = std::path::Path::new(path.strip_prefix("file:").unwrap_or(path));
    if path.starts_with("file:") || (disk.is_absolute() && disk.is_file()) {
        let bytes = std::fs::read(disk).map_err(|e| format!("{}: {}", path, e))?;
        let kf = std::fs::read(disk.with_extension("kf")).ok().and_then(|b| viewcore::nif::parse_kf(&b));
        return Ok(mesh_payload_of(&bytes, kf.as_ref(), None, Some(path)));
    }
    /* Wraithguard: the groups a script plays on the reference (`viewcore::anim`), asked for
       as `__grp/<spec>/<model>`: the model's `.kf` laid out with each bone group's group in
       a band of its own, each link timed to start on its group's first frame. A spec the
       file has nothing for draws the model as it always is. */
    if let Some((spec, model)) = viewcore::anim::group_request(path) {
        let p = v
            .resolve_mesh(model)
            .or_else(|| v.resolve(model))
            .ok_or_else(|| viewcore::msg!("eng.not_in_load_order", path = model))?;
        let bytes = v.load(&p).ok_or_else(|| viewcore::msg!("eng.could_not_read", path = model))?;
        let kfs = anim_sources(v, w, model);
        let refs: Vec<&viewcore::nif::KfSequence> = kfs.iter().collect();
        let laid = viewcore::anim::parse_spec(spec).and_then(|s| viewcore::anim::layered_over(&refs, &s));
        let kf = idle_source(kfs.clone());
        let Some((lk, bands)) = laid else { return Ok(mesh_payload_of(&bytes, kf.as_ref(), None, Some(model))) };
        let Some((mut r, g)) = viewcore::nif::read_for_draw_and_geom(&bytes, Some(&lk)) else {
            return Ok(mesh_payload_of(&bytes, kf.as_ref(), None, Some(model)));
        };
        viewcore::nif::own_embedded(&mut r, model);
        viewcore::anim::retime(&mut r.parts, &bands);
        return Ok(payload_of_parts(r.parts, g, r.attach, r.systems, r.light));
    }
    let p = v
        .resolve_mesh(path)
        .or_else(|| v.resolve(path))
        .ok_or_else(|| viewcore::msg!("eng.not_in_load_order", path = path))?;
    let bytes = v.load(&p).ok_or_else(|| viewcore::msg!("eng.could_not_read", path = path))?;
    /* Round 18ag: the animation beside the mesh. Morrowind keeps an actor's keys in a
       `.kf` of the same name - `r\xsiltstrider.nif` walks by `r\xsiltstrider.kf` - and
       so do the banners and flags under `f\`. Looked up the way the mesh was, so a
       replacer's mesh takes the game's own `.kf` from the archive when it ships none of
       its own, which is what the game does too. A mesh with none is the still thing it
       always was. */
    /* Gardenfell 18ey/18ez: **and only when the game would ever open it.** A `.kf` is
       played through the animation system, which belongs to ACTI, CONT, DOOR, LIGH
       (OpenMW's `useAnim()`) and to actors; a STAT never gets one, even when its `model`
       names an `x` file with a `.kf` beside it. `still` is the reference's answer. */
    let kf = if still { None } else { idle_source(anim_sources(v, w, path)) };
    // Round 17m: and where a light hangs on it, for the LIGH records that name it.
    // Round 18cr: the parts, the particle systems and the light in one read of the file.
    Ok(mesh_payload_of(&bytes, kf.as_ref(), None, Some(path)))

}


/// Wraithguard: a model's drawable parts as the file has them (no `.kf`: a distant copy
/// stands still), or None when it cannot be read.
fn model_parts(v: &Vfs, model: &str) -> Option<Vec<viewcore::nif::DrawPart>> {
    let p = v.resolve_mesh(model).or_else(|| v.resolve(model))?;
    let bytes = v.load(&p)?;
    let (mut r, _) = viewcore::nif::read_for_draw_and_geom(&bytes, None)?;
    viewcore::nif::own_embedded(&mut r, model);
    Some(r.parts)
}

/// Wraithguard: the payload of a distant object's model (`viewcore::lod`): `rest` is
/// `<tier>/<mode>/<model>`, the tier the model's own size puts it in. The parts simplified, and nothing a far copy needs - no
/// collision, no particles, no light. The texture-aware mode reads each part's base
/// texture's small image, from the head of the file only when it is a DDS.
fn lod_payload(v: &Vfs, rest: &str) -> Result<(Vec<u8>, Vec<String>), String> {
    let mut it = rest.splitn(3, ['/', '\\']);
    let tier: u8 = it.next().and_then(|s| s.parse().ok()).unwrap_or(1);
    let mode = viewcore::lod::Mode::parse(it.next().unwrap_or("plain"));
    let model = it.next().filter(|m| !m.is_empty()).ok_or_else(|| format!("__lod/{rest}: no model"))?;
    let mut parts = model_parts(v, model).ok_or_else(|| viewcore::msg!("eng.not_in_load_order", path = model))?;
    let swatch = |tex: &str| -> Option<viewcore::lod::Swatch> {
        let n = viewcore::vfs::norm(tex);
        let p = v.resolve_texture(&n).or_else(|| v.resolve(&n))?;
        let bytes = v
            .load_range(&p, 0, viewcore::img::DDS_HEAD)
            .and_then(|head| viewcore::img::dds_trim(&head, 128))
            .and_then(|(at, mut head)| {
                head.extend(v.load_range(&p, at, usize::MAX)?);
                Some(head)
            })
            .or_else(|| v.load(&p))?;
        viewcore::img::read_with(&bytes, &n, true, viewcore::img::Extra::default()).ok()?.thumb
    };
    viewcore::lod::simplify_parts(&mut parts, tier.min(2), mode, &swatch);
    // Its textures small, under their own names (`texture_payload`).
    let far = |t: &mut String| {
        if !t.is_empty() && !t.starts_with(viewcore::nif::EMBEDDED) && !t.starts_with(FAR_TEX) {
            *t = format!("{FAR_TEX}{t}");
        }
    };
    for p in parts.iter_mut() {
        for t in [&mut p.tex, &mut p.detail_tex, &mut p.glow_tex, &mut p.gloss_tex, &mut p.dark_tex, &mut p.decal_tex, &mut p.env_tex, &mut p.bump_tex] {
            far(t);
        }
        if let Some(f) = p.flip.as_mut() {
            for t in f.frames.iter_mut() {
                far(t);
            }
        }
    }
    Ok(payload_of_parts(parts, None, None, Vec::new(), None))
}

/// Wraithguard: the prefix a distant object's texture is named by, and the most it is.
const FAR_TEX: &str = "__far/";
const FAR_TEX_SIZE: u32 = 128;

/// Wraithguard: the most distant objects one scene draws - instances and models - so a long
/// draw distance on a big install cannot run the page out of memory (Static, 2026-10-13:
/// the viewer closed itself). What is kept is what looks biggest from the centre.
const DISTANT_MAX_REFS: usize = 30_000;
const DISTANT_MAX_MODELS: usize = 1_500;

/// Wraithguard: how far a model reaches from its origin (`viewcore::lod::radius`), read
/// once per model and world and kept.
fn model_radius(v: &Vfs, rev: u64, model: &str) -> f32 {
    static CACHE: std::sync::OnceLock<std::sync::Mutex<HashMap<String, f32>>> = std::sync::OnceLock::new();
    let cache = CACHE.get_or_init(|| std::sync::Mutex::new(HashMap::new()));
    let key = format!("{rev}|{}", model.to_ascii_lowercase());
    if let Some(r) = cache.lock().ok().and_then(|c| c.get(&key).copied()) {
        return r;
    }
    let r = model_parts(v, model).map(|p| viewcore::lod::radius(&p)).unwrap_or(0.0);
    if let Ok(mut c) = cache.lock() {
        c.insert(key, r);
    }
    r
}

/// Wraithguard: distant objects (OpenMW's object paging, for the viewer) - the references
/// placed in every exterior within `radius` cells of (`x`, `y`) and outside the `inner`
/// rings, grouped by model, as bytes (`WGTB`, Static 2026-11-17: JSON only where it is
/// needed; up to 30,000 references of seven numbers each): `meta` `uuu` (references kept,
/// beyond their band, over the budget), `models` `sdu` (mesh, radius, tier) and `refs`
/// `uddddddd` (its row in `models`, x y z, rx ry rz, scale - to 0.1, 1e-5 and 1e-4, as the
/// JSON had them). Read by 58_wg_distant_objects.js. Budgeted as MGE XE budgets its
/// distant statics (`viewcore::lod`): each reference is near, far or very far by its radius
/// times its scale, and drawn only within its tier's band of the cells past the rings;
/// `t` is the model's own tier, which its one simplified copy is made for. Left out too:
/// what is deleted, actors (they move), grass from `groundcover=` plugins (drawn only
/// near), and markers (not drawn in the game).
#[tauri::command(async)]
fn distant_objects(x: i32, y: i32, inner: i32, radius: i32, state: State) -> Result<tauri::ipc::Response, String> {
    let (w, v, rev) = {
        let app = state.app();
        (
            app.world.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?,
            app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?,
            app.world_rev,
        )
    };
    let (radius, inner) = (radius.clamp(0, 64), inner.max(0));
    let span = (radius - inner).max(1);
    type Placed = ([f32; 3], [f32; 3], f32, i32);
    let mut by_model: HashMap<String, Vec<Placed>> = HashMap::new();
    for gy in y - radius..=y + radius {
        for gx in x - radius..=x + radius {
            let d = (gx - x).abs().max((gy - y).abs());
            if d <= inner {
                continue;
            }
            let Some(c) = w.cells.get(&(gx, gy)) else { continue };
            for r in c.refs.values() {
                if r.deleted || usize::try_from(r.plugin).map(|p| w.groundcover.contains(&p)).unwrap_or(false) {
                    continue;
                }
                let key = r.id.to_ascii_lowercase();
                if w.actors.contains_key(&key) {
                    continue;
                }
                let Some(m) = w.models.get(&key) else { continue };
                if m.is_empty() || m.to_ascii_lowercase().contains("marker") {
                    continue;
                }
                let low = m.to_ascii_lowercase();
                let m = if low.starts_with("meshes\\") || low.starts_with("meshes/") { m.clone() } else { format!("meshes\\{m}") };
                by_model.entry(m).or_default().push((r.pos, r.rot, r.scale, d - inner));
            }
        }
    }
    let models: Vec<String> = by_model.keys().cloned().collect();
    let radii = viewcore::pool::par_map(&models, |_, m| model_radius(&v, rev, m));
    let (cx, cy) = (x as f32 * 8192.0 + 4096.0, y as f32 * 8192.0 + 4096.0);
    // Every reference within its tier's band, with how big it looks from the centre.
    let mut beyond = 0usize;
    let mut seen: Vec<(f32, usize, usize)> = Vec::new(); // (apparent size, model, ref)
    for (mi, (m, rad)) in models.iter().zip(radii.iter()).enumerate() {
        for (ri, (pos, _, scale, d)) in by_model[m].iter().enumerate() {
            let size = rad * scale;
            if *rad <= 0.0 || *d > viewcore::lod::band_end(viewcore::lod::tier_of(size), span) {
                beyond += 1;
                continue;
            }
            let dist = ((pos[0] - cx).powi(2) + (pos[1] - cy).powi(2)).sqrt().max(1.0);
            seen.push((size / dist, mi, ri));
        }
    }
    // Within the budget, biggest first: the instances, and the models they need.
    seen.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    let mut chosen: Vec<Vec<usize>> = vec![Vec::new(); models.len()];
    let (mut kept, mut used_models, mut over) = (0usize, 0usize, 0usize);
    for (_, mi, ri) in seen {
        if kept >= DISTANT_MAX_REFS || (chosen[mi].is_empty() && used_models >= DISTANT_MAX_MODELS) {
            over += 1;
            continue;
        }
        if chosen[mi].is_empty() {
            used_models += 1;
        }
        chosen[mi].push(ri);
        kept += 1;
    }
    let rows: Vec<usize> = (0..models.len()).filter(|&mi| !chosen[mi].is_empty()).collect();
    let mut tb = Tables::new();
    tb.table("meta", "uuu", 1);
    tb.u(kept as u64).u(beyond as u64).u(over as u64);
    tb.table("models", "sdu", rows.len());
    for &mi in &rows {
        tb.s(&models[mi]).d(rounded(radii[mi], 1)).u(viewcore::lod::tier_of(radii[mi]) as u64);
    }
    tb.table("refs", "uddddddd", kept);
    for (row, &mi) in rows.iter().enumerate() {
        let list = &by_model[&models[mi]];
        for &ri in &chosen[mi] {
            let (pos, rot, scale, _) = &list[ri];
            tb.u(row as u64);
            for v in pos {
                tb.d(rounded(*v, 1));
            }
            for v in rot {
                tb.d(rounded(*v, 5));
            }
            tb.d(rounded(*scale, 4));
        }
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// A mesh's payload from its bytes: the drawable parts, the collision geometry (`geom`
/// when the world has it cached, else parsed here), attach point, particles and light,
/// and every texture it names.
fn mesh_payload_of(
    bytes: &[u8],
    kf: Option<&viewcore::nif::KfSequence>,
    geom: Option<viewcore::nif::MeshGeom>,
    owner: Option<&str>,
) -> (Vec<u8>, Vec<String>) {
    // One read of the file for both the drawing and the collision (the world no longer
    // reads every mesh's collision at startup - that was for grass generation).
    let (parts, attach, systems, light, read_geom) = match viewcore::nif::read_for_draw_and_geom(bytes, kf) {
        Some((mut r, g)) => {
            /* Wraithguard: a texture the mesh carries inside itself is named after the mesh,
               so the page fetches it as it fetches the rest (`texture_payload`). */
            if let Some(o) = owner {
                viewcore::nif::own_embedded(&mut r, o);
            }
            (r.parts, r.attach, r.systems, r.light, g)
        }
        None => (Vec::new(), None, Vec::new(), None, None),
    };
    payload_of_parts(parts, geom.or(read_geom), attach, systems, light)
}

/// The payload from what a mesh read gave: the parts, collision, attach point, particle
/// systems and light, and every texture they name.
fn payload_of_parts(
    parts: Vec<viewcore::nif::DrawPart>,
    geom: Option<viewcore::nif::MeshGeom>,
    attach: Option<[f32; 3]>,
    systems: Vec<viewcore::nif::ParticleSystem>,
    light: Option<([f32; 3], f32)>,
) -> (Vec<u8>, Vec<String>) {
    let mut texs: Vec<String> = Vec::new();
    for part in &parts {
        if !part.tex.is_empty() && !texs.iter().any(|t| t == &part.tex) {
            texs.push(part.tex.clone());
        }
        // The detail map counts as one of the mesh's textures (round 17h): the bundle
        // sends it with the rest, so a scum sheet arrives coloured rather than white.
        if !part.detail_tex.is_empty() && !texs.iter().any(|t| t == &part.detail_tex) {
            texs.push(part.detail_tex.clone());
        }
        // Round 17y: and the dark map, the same way.
        if !part.dark_tex.is_empty() && !texs.iter().any(|t| t == &part.dark_tex) {
            texs.push(part.dark_tex.clone());
        }
        /* Round 18dl: and the glow map, the decal, the environment map and its bump map -
           the page fetched the first two on its own, a trip per file after the bundle
           had answered; now everything a mesh names comes in the one answer. */
        for t in [&part.glow_tex, &part.decal_tex, &part.env_tex, &part.bump_tex, &part.gloss_tex] {
            if !t.is_empty() && !texs.iter().any(|x| x == t) {
                texs.push(t.clone());
            }
        }
        /* Gardenfell 18ey: and every frame of a flipbook. It runs at fifteen frames a second,
           so a frame the page has to come back for is a hole in the water for as long as
           the trip takes (Tamriel Rebuilt's water circle: thirty-two 256-pixel frames). */
        if let Some(f) = &part.flip {
            for t in &f.frames {
                if !t.is_empty() && !texs.iter().any(|x| x == t) {
                    texs.push(t.clone());
                }
            }
        }
    }
    /* Round 17w: the mesh's particle systems ride along, and their textures are bundled
       with the parts' — a waterfall's mist and a candle's flame are textures like any
       other, and the page should not have to come back for them. */
    for sys in &systems {
        if !sys.tex.is_empty() && !texs.iter().any(|t| t == &sys.tex) {
            texs.push(sys.tex.clone());
        }
    }
    let pj = if systems.is_empty() { String::new() } else { viewcore::nif::particles_json_of(&systems) };
    /* Round 17y: and the light under AttachLight, if the file put one there — Glow in the
       Dahrk's windows do, for the light they throw into a room by day. (Read with the
       rest since 18cr, see `nif::read_for_draw`.) */
    (viewcore::preview::mesh_bytes_all(&parts, geom.as_ref(), attach, &pj, light), texs)
}

/// Round 18ag: the `.kf` that goes with a mesh path, parsed, or `None` when there is
/// none where the mesh is (or it is not one).
fn kf_beside(v: &Vfs, path: &str) -> Option<viewcore::nif::KfSequence> {
    // Round 18be (G7): the engine's, so the hull the world builds and the picture this
    // command draws are posed by the same sequence.
    viewcore::models::kf_beside(v, path)
}

/// The animation sources a model plays by, base first (OpenMW's `Animation::addAnimSource`): a
/// creature with the **Biped** flag gets `xbase_anim` as its base - a Dremora has the humanoid
/// skeleton and no walk of its own - with its own `.kf` over it, the last source that has a group
/// winning; any other model has its own alone. `w` is the world that knows which creature
/// meshes are Biped.
fn anim_sources(v: &Vfs, w: Option<&World>, model: &str) -> Vec<viewcore::nif::KfSequence> {
    let biped = w.is_some_and(|w| w.is_biped_mesh(model));
    match w {
        Some(w) => w.npc.models.anim_sources(v, model, biped),
        None => kf_beside(v, model).into_iter().collect(),
    }
}

/// The one source a still picture of the model is posed from: the last that has an idle (its
/// own, else the base's), else its own `.kf`, else none.
fn idle_source(kfs: Vec<viewcore::nif::KfSequence>) -> Option<viewcore::nif::KfSequence> {
    viewcore::models::idle_source(kfs)
}

#[tauri::command(async)]
fn mesh_data(path: String, still: Option<bool>, state: State) -> Result<tauri::ipc::Response, String> {
    let (v, w) = {
        let app = state.app();
        (app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?, app.world.clone())
    };
    Ok(tauri::ipc::Response::new(mesh_payload(&v, w.as_deref(), &path, still.unwrap_or(false))?.0))
}

/// Wraithguard's mesh viewer: a mesh's collision shape, for drawing over it.
///
/// ```text
/// "GDCL" | u8 shape (0 hull, 1 the visible mesh standing in, 2 none) | u32 n | n × 9 f32
/// ```
/// Object space, three corners a triangle - the soup the engine tests grass against.
#[tauri::command(async)]
fn mesh_collision(path: String, state: State) -> Result<tauri::ipc::Response, String> {
    let (v, w) = {
        let app = state.app();
        (app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?, app.world.clone())
    };
    Ok(tauri::ipc::Response::new(collision_payload(&v, w.as_deref(), &path)?))
}

/// A mesh's bytes by the mesh viewer's path: a file on disk (`file:` or an absolute path,
/// one mod's own copy) or a load-order path.
fn mesh_bytes(v: &Vfs, path: &str) -> Result<Vec<u8>, String> {
    let disk = std::path::Path::new(path.strip_prefix("file:").unwrap_or(path));
    if path.starts_with("file:") || (disk.is_absolute() && disk.is_file()) {
        return std::fs::read(disk).map_err(|e| format!("{}: {}", path, e));
    }
    let p = v
        .resolve_mesh(path)
        .or_else(|| v.resolve(path))
        .ok_or_else(|| viewcore::msg!("eng.not_in_load_order", path = path))?;
    v.load(&p).ok_or_else(|| viewcore::msg!("eng.could_not_read", path = path))
}

/* ---- the mesh viewer's block panel and Save (4.6, folding native/) ------------------

   These came from the Python host (`wraithguard/nif/inspect.py` and `edit.py` over
   `native/src/nif.rs`), handed to the page in the extra file and a loopback Save. The
   reader and the editor are conflictcore's now (`nifedit`, `nif_order`), so the viewer
   answers both itself, for any mesh it shows. */

/// The block tree, every block's fields (the editable ones marked) and what Optimize
/// would do (`conflictcore::nifedit::blocks`), as JSON text; `{"complete": false}` for a
/// mesh the crate cannot read through.
#[tauri::command(async)]
fn mesh_inspect(path: String, state: State) -> Result<String, String> {
    let v = { state.app().vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))? };
    let bytes = mesh_bytes(&v, &path)?;
    Ok(match conflictcore::nifedit::blocks(&bytes) {
        Ok(x) => x.to_string(),
        Err(e) => serde_json::json!({"tree": [], "blocks": {}, "complete": false, "error": e.to_string()}).to_string(),
    })
}

/// The mesh at `path` with `edits` applied (field sets by block index, `{"op":"optimize"}`
/// for the draw order) written to `out`, the path the user picked; through a `.tmp` so a
/// failed write leaves nothing half done.
#[tauri::command(async)]
fn mesh_save(path: String, edits: String, out: String, state: State) -> Result<String, String> {
    granted::check(&out)?;
    let v = { state.app().vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))? };
    let bytes = mesh_bytes(&v, &path)?;
    let edits: Vec<serde_json::Value> = serde_json::from_str(&edits).map_err(|e| e.to_string())?;
    let edited = conflictcore::nifedit::edit(&bytes, &edits).map_err(|e| e.to_string())?;
    let tmp = std::path::PathBuf::from(format!("{out}.tmp"));
    std::fs::write(&tmp, &edited).map_err(|e| format!("{}: {}", tmp.display(), e))?;
    std::fs::rename(&tmp, &out).map_err(|e| format!("{out}: {e}"))?;
    Ok(out)
}

/// `w` is the world that knows which creature meshes are Biped: their hull is posed as their
/// picture is (the base's idle, the creature's own `.kf` over it, `Models::pose_kf`), any other
/// mesh's from its own `.kf` (`None`: every mesh's).
pub(crate) fn collision_payload(v: &Vfs, w: Option<&World>, path: &str) -> Result<Vec<u8>, String> {
    // A group a script plays changes the picture, not what the object is: its file's hull.
    let path = viewcore::anim::model_of(path);
    let disk = std::path::Path::new(path.strip_prefix("file:").unwrap_or(path));
    let (bytes, kf) = if path.starts_with("file:") || (disk.is_absolute() && disk.is_file()) {
        let b = std::fs::read(disk).map_err(|e| format!("{}: {}", path, e))?;
        (b, std::fs::read(disk.with_extension("kf")).ok().and_then(|b| viewcore::nif::parse_kf(&b)))
    } else {
        let p = v
            .resolve_mesh(path)
            .or_else(|| v.resolve(path))
            .ok_or_else(|| viewcore::msg!("eng.not_in_load_order", path = path))?;
        let b = v.load(&p).ok_or_else(|| viewcore::msg!("eng.could_not_read", path = path))?;
        let kf = match w {
            Some(w) => w.npc.models.pose_kf(v, path, w.is_biped_mesh(path)),
            None => kf_beside(v, path),
        };
        (b, kf)
    };
    let mut out = b"GDCL".to_vec();
    match viewcore::nif::parse_with_kf(&bytes, kf.as_ref()) {
        Some(g) => {
            out.push(match g.shape {
                viewcore::nif::ColShape::Hull => 0,
                viewcore::nif::ColShape::Visible => 1,
                _ => 2,
            });
            out.extend_from_slice(&((g.tris.len() / 3) as u32).to_le_bytes());
            for c in g.tris.iter().take(g.tris.len() / 3 * 3) {
                for f in c {
                    out.extend_from_slice(&f.to_le_bytes());
                }
            }
        }
        None => {
            out.push(2);
            out.extend_from_slice(&0u32.to_le_bytes());
        }
    }
    Ok(out)
}

/// Several meshes and the textures they name, in one answer (round 16b).
///
/// A cell load used to ask for every mesh, and then for every texture each mesh
/// turned out to name: a round trip per file, four hundred of them for nine cells,
/// each carrying its own overhead through the shell's IPC. The engine work behind
/// them is milliseconds (measured: 220 textures decode in 9 ms, 190 meshes parse in
/// 15 ms); the trips were the cost. Now the page sends a batch of mesh paths and the
/// texture keys it already holds, and gets back every mesh, parsed, and every texture
/// those meshes name that it did not have - read, decoded and capped on the engine's
/// threads, in parallel.
///
/// ```text
/// "GDNC" | u32 engineMs | u32 nMesh | per mesh: u16 len, path, u8 ok, u32 len, GDN2 mesh or the error
///        | u32 nTex  | per texture: u16 len, name as the mesh spells it, u8 ok, u32 len, GDN2 texture or the error
/// ```
#[tauri::command(async)]
// Each parameter is a named field of the page's request, not a positional argument
// anybody has to keep in order; the eighth is Gardenfell 18ez's `still`.
#[allow(clippy::too_many_arguments)]
fn assets_bundle(
    meshes: Vec<String>,
    have: Vec<String>,
    bc: Option<bool>,
    max_size: Option<u32>,
    bcx: Option<Vec<String>>,
    maps: Option<Vec<String>>,
    // Gardenfell 18ez: one flag a mesh, aligned with `meshes`; absent means none is still.
    still: Option<Vec<bool>>,
    state: State,
) -> Result<tauri::ipc::Response, String> {
    let extra = extra_of(&bcx);
    let maps = maps.unwrap_or_default();
    let (v, w) = {
        let app = state.app();
        (app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?, app.world.clone())
    };
    let bc = bc.unwrap_or(false);
    let max_size = max_size.unwrap_or(0);
    /* Round 18cr: the engine's own clock on the bundle, for the report's Loading line -
       so a slow "placing objects" can be told apart into the engine's reading, the trip
       through the shell, and the page's decoding. */
    let clock = std::time::Instant::now();
    let got: Vec<Result<(Vec<u8>, Vec<String>), String>> =
        {
            let still = still.unwrap_or_default();
            let asks: Vec<(&String, bool)> =
                meshes.iter().enumerate().map(|(i, m)| (m, still.get(i).copied().unwrap_or(false))).collect();
            viewcore::pool::par_map(&asks, |_, (m, st)| mesh_payload(&v, w.as_deref(), m, *st))
        };
    // Every texture the meshes name that the page does not hold, once each.
    let have: std::collections::HashSet<String> = have.iter().map(|h| viewcore::vfs::norm(h)).collect();
    let mut want: Vec<String> = Vec::new();
    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
    for r in got.iter().flatten() {
        for t in &r.1 {
            let k = viewcore::vfs::norm(t);
            if have.contains(&k) || !seen.insert(k) {
                continue;
            }
            want.push(t.clone());
        }
    }
    /* Wraithguard: and the maps beside them - `maps` is the suffixes the page reads
       (`_nh`, `_n`, `_spec`, as the setup's OpenMW names them) - in the same bundle, the
       way the textures themselves come, rather than one trip each after it. Named as the
       page's own index names them: lower case, without `textures/`, the file's own
       extension. */
    if !maps.is_empty() {
        let bases: Vec<String> = want.clone();
        for t in bases {
            let n = viewcore::vfs::norm(&t).to_ascii_lowercase();
            let n = n.strip_prefix("textures/").unwrap_or(&n).to_string();
            let stem = match n.rfind('.') {
                Some(d) if !n[d..].contains('/') => n[..d].to_string(),
                _ => n.clone(),
            };
            for suf in &maps {
                let suf = suf.trim().to_ascii_lowercase();
                if suf.is_empty() || stem.ends_with(&suf) {
                    continue;
                }
                for ext in ["dds", "tga", "bmp", "png"] {
                    let name = format!("{stem}{suf}.{ext}");
                    if v.resolve(&format!("textures/{name}")).is_none() && v.resolve(&name).is_none() {
                        continue;
                    }
                    let k = viewcore::vfs::norm(&name);
                    if !have.contains(&k) && !have.contains(&format!("textures/{k}")) && seen.insert(k) {
                        want.push(name);
                    }
                    break;
                }
            }
        }
    }
    let texs: Vec<Result<Vec<u8>, String>> =
        viewcore::pool::par_map(&want, |_, t| texture_payload(&v, t, bc, extra, max_size));

    let mut out: Vec<u8> = Vec::new();
    let put_str = |out: &mut Vec<u8>, s: &str| {
        let b = s.as_bytes();
        out.extend_from_slice(&(b.len().min(65535) as u16).to_le_bytes());
        out.extend_from_slice(&b[..b.len().min(65535)]);
    };
    let put_res = |out: &mut Vec<u8>, r: Result<&[u8], &str>| {
        let (ok, b) = match r {
            Ok(b) => (1u8, b),
            Err(e) => (0u8, e.as_bytes()),
        };
        out.push(ok);
        out.extend_from_slice(&(b.len() as u32).to_le_bytes());
        out.extend_from_slice(b);
    };
    // "GDNC": "GDNB" with the engine's milliseconds for the whole bundle after the tag.
    out.extend_from_slice(b"GDNC");
    out.extend_from_slice(&(clock.elapsed().as_millis().min(u32::MAX as u128) as u32).to_le_bytes());
    out.extend_from_slice(&(meshes.len() as u32).to_le_bytes());
    for (m, r) in meshes.iter().zip(got.iter()) {
        put_str(&mut out, m);
        put_res(&mut out, r.as_ref().map(|x| x.0.as_slice()).map_err(|e| e.as_str()));
    }
    out.extend_from_slice(&(want.len() as u32).to_le_bytes());
    for (t, r) in want.iter().zip(texs.iter()) {
        put_str(&mut out, t);
        put_res(&mut out, r.as_ref().map(|b| b.as_slice()).map_err(|e| e.as_str()));
    }
    Ok(tauri::ipc::Response::new(out))
}

#[tauri::command(async)]
fn cpu_threads() -> usize {
    viewcore::pool::threads()
}

/// Wraithguard: Settings' "Read past unknown subrecords" (`editcore::plugin::set_lenient`):
/// set when `on` is given, and answered as it stands. Off until the page sets it from the
/// viewer profile.
#[tauri::command(async)]
fn plugins_lenient(on: Option<bool>) -> bool {
    match on {
        Some(v) => editcore::plugin::set_lenient(v),
        None => editcore::plugin::lenient(),
    }
}

/* ---- ORI: what a picked reference is, and where every part of it comes from ---------

   Wraithguard's object inspector, after the console's `ori`: click a placed object and
   see the reference, its base record, which plugins created and changed it, which
   plugins define the base record, and which data folder or archive the mesh and each
   of its textures resolve from in this setup. */

fn tag_text(t: &viewcore::esp::Tag) -> String {
    String::from_utf8_lossy(t).to_string()
}

/// `key` is the reference key the viewport carries (`plugin:index`); `model` the mesh
/// it drew, when the page has one.
#[tauri::command(async)]
fn ori(key: String, model: Option<String>, state: State) -> Result<String, String> {
    let (v, w) = {
        let app = state.app();
        (app.vfs.clone(), app.world.clone())
    };
    let w = w.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let want = key.to_ascii_lowercase();
    let is_key = |num: &viewcore::esp::RefNum| {
        viewcore::refkey::RefKey::of(*num, &w.plugins)
            .map(|k| viewcore::refkey::key_text(&k).to_ascii_lowercase() == want)
            .unwrap_or(false)
    };
    // The reference, the cell it stands in, which cell that is for a plugin, and the
    // cell's key in the conflict viewer (an interior's name; an exterior's, or its grid).
    use viewcore::inspect::CellSel;
    // Also the cell's key as a plugin's records key it (an interior's name, an exterior's
    // grid), and the plugins with a CELL record for it - the editor reads those.
    type Found<'a> = (&'a viewcore::esp::CellRef, String, CellSel, String, String, &'a [u32]);
    let mut found: Option<Found> = None;
    for (g, c) in &w.cells {
        if let Some(r) = c.refs.iter().find(|(n, _)| is_key(n)).map(|(_, r)| r) {
            let label = if c.name.is_empty() { format!("{}, {}", g.0, g.1) } else { format!("{} ({}, {})", c.name, g.0, g.1) };
            let grid = format!("({}, {})", g.0, g.1);
            let ck = if c.name.is_empty() { grid.clone() } else { c.name.clone() };
            found = Some((r, label, CellSel::Exterior(g.0, g.1), ck, grid, &w.history.exterior(*g).touched_by));
            break;
        }
    }
    if found.is_none() {
        for (k, room) in &w.interiors {
            if let Some(r) = room.refs.iter().find(|(n, _)| is_key(n)).map(|(_, r)| r) {
                let n = room.name.clone();
                found = Some((r, n.clone(), CellSel::Interior(n.clone()), n.clone(), n, &w.history.interior(k).touched_by));
                break;
            }
        }
    }
    let (r, cell, cell_sel, cell_key, ref_cell, cell_by) = found.ok_or_else(|| format!("no reference {key} in the loaded world"))?;
    let name = |i: i32| usize::try_from(i).ok().and_then(|i| w.plugins.get(i)).cloned().unwrap_or_default();
    let lid = r.id.to_ascii_lowercase();

    let mut o = J::obj();
    o.str("key", &key).str("id", &r.id).str("cell", &cell);
    // The plugin that created the reference, spelled as the load order spells it.
    let created = viewcore::refkey::RefKey::of(r.num, &w.plugins).map(|k| k.plugin).unwrap_or_default();
    let created = w.plugins.iter().find(|p| p.eq_ignore_ascii_case(&created)).cloned().unwrap_or(created);
    o.str("createdBy", &created);
    o.str("lastChangedBy", &name(r.plugin));
    let touched: Vec<String> = w.history.of(&r.num).touched.iter().map(|&i| name(i)).collect();
    o.raw("touchedBy", &string_array(&touched));
    o.raw("pos", &format!("[{:.1},{:.1},{:.1}]", r.pos[0], r.pos[1], r.pos[2]))
        .raw("rot", &format!("[{:.4},{:.4},{:.4}]", r.rot[0], r.rot[1], r.rot[2]))
        .num("scale", r.scale as f64);
    if let Some(d) = &r.door {
        o.str("doorTo", if d.cell.is_empty() { "exterior" } else { &d.cell });
    }
    // The base record: its type, name, and every plugin that defines it (the last wins).
    let defs: Vec<String> = w
        .record_where
        .get(&lid)
        .map(|v| {
            v.iter()
                .map(|(p, t)| {
                    let mut d = J::obj();
                    d.str("plugin", w.plugins.get(*p).map(String::as_str).unwrap_or("")).str("tag", &tag_text(t));
                    d.done()
                })
                .collect()
        })
        .unwrap_or_default();
    o.raw("definedIn", &format!("[{}]", defs.join(",")));
    if let Some(def) = w.objects.get(&lid) {
        o.str("name", &def.name);
    }
    o.str("cellKey", &cell_key).str("refCell", &ref_cell).num("refIndex", r.num.index as f64);
    let cell_plugins: Vec<String> = cell_by.iter().map(|&i| name(i as i32)).collect();
    o.raw("cellPlugins", &string_array(&cell_plugins));
    /* Wraithguard: the full help. The reference's own fields from the plugin that last
       changed it, and the base record's from the plugin that last defines it - read from
       the files now, as the world keeps only what drawing needs. */
    let read = |ix: i32| usize::try_from(ix).ok().and_then(|i| w.plugin_paths.get(i)).and_then(|p| std::fs::read(p).ok());
    if let Some(buf) = read(r.plugin) {
        if let Some(d) = viewcore::inspect::ref_details(&buf, &cell_sel, r.num.index, &r.id) {
            let mut j = J::obj();
            let npc_name = |id: &str| w.npc.npcs.get(&id.to_ascii_lowercase()).map(|n| n.name.clone()).unwrap_or_default();
            j.str("owner", &d.owner).str("ownerName", &npc_name(&d.owner)).str("ownerGlobal", &d.owner_global);
            j.str("faction", &d.faction).str("soul", &d.soul).str("key", &d.key).str("trap", &d.trap);
            let opt = |j: &mut J, k: &str, v: Option<f64>| {
                if let Some(v) = v {
                    j.num(k, v);
                }
            };
            opt(&mut j, "rank", d.rank.map(f64::from));
            opt(&mut j, "charge", d.charge.map(f64::from));
            opt(&mut j, "uses", d.uses.map(f64::from));
            opt(&mut j, "count", d.count.map(f64::from));
            opt(&mut j, "lock", d.lock.map(f64::from));
            // A key that names a record locks the lock in the game whatever its level, when it is
            // read from a plugin (this is): cs-ghidra/archive/r44_cells.md, KNAM.
            j.bool("keyFound", !d.key.is_empty() && w.record_where.contains_key(&d.key.to_ascii_lowercase()));
            j.bool("blocked", d.blocked);
            o.raw("refData", &j.done());
        }
    }
    let last_def = w.record_where.get(&lid).and_then(|v| v.last()).copied();
    if let Some((p, tag)) = last_def {
        if let Some(fields) = read(p as i32).and_then(|b| viewcore::inspect::record_fields(&b, tag, &r.id)) {
            let b = viewcore::inspect::base_details(tag, &fields);
            let mut j = J::obj();
            j.str("tag", &tag_text(&tag)).str("name", &b.name).str("script", &b.script);
            j.str("race", &b.race).str("class", &b.class).str("faction", &b.faction).bool("female", b.female);
            if let Some(l) = b.level {
                j.num("level", l as f64);
            }
            if let Some(c) = b.capacity {
                j.num("capacity", c as f64);
            }
            /* The items' names, icons and meshes, and a leveled list's entries - read from
               the plugins that define them, each plugin once (inspect::records_many). */
            let lookup = |ids: &[String]| -> HashMap<String, (viewcore::esp::Tag, Vec<(viewcore::esp::Tag, Vec<u8>)>)> {
                let mut by_plugin: HashMap<usize, std::collections::HashSet<String>> = HashMap::new();
                for id in ids {
                    let k = id.to_ascii_lowercase();
                    if let Some(&(p, _)) = w.record_where.get(&k).and_then(|v| v.last()) {
                        by_plugin.entry(p).or_default().insert(k);
                    }
                }
                let mut out = HashMap::new();
                for (p, want) in by_plugin {
                    if let Some(buf) = read(p as i32) {
                        out.extend(viewcore::inspect::records_many(&buf, &want));
                    }
                }
                out
            };
            let mut ids: Vec<String> = b.items.iter().map(|(_, id)| id.clone()).collect();
            if let Some(l) = &b.list {
                ids.extend(l.entries.iter().map(|(_, id)| id.clone()));
            }
            let mut found = lookup(&ids);
            // A leveled list's own entries, one level down.
            let inner: Vec<String> = found
                .values()
                .filter(|(t, _)| t == b"LEVI" || t == b"LEVC")
                .flat_map(|(_, f)| viewcore::inspect::leveled_list(f).entries.into_iter().map(|(_, id)| id))
                .filter(|id| !found.contains_key(&id.to_ascii_lowercase()))
                .collect();
            found.extend(lookup(&inner));
            let info = |id: &str| -> (String, viewcore::inspect::ItemInfo) {
                match found.get(&id.to_ascii_lowercase()) {
                    Some((t, f)) => (tag_text(t), viewcore::inspect::item_info(*t, f)),
                    None => (String::new(), viewcore::inspect::ItemInfo::default()),
                }
            };
            fn list_json(l: &viewcore::inspect::LeveledList, info: &dyn Fn(&str) -> (String, viewcore::inspect::ItemInfo)) -> String {
                let rows: Vec<String> = l
                    .entries
                    .iter()
                    .map(|(lv, id)| {
                        let (tag, i) = info(id);
                        let mut e = J::obj();
                        e.num("level", *lv as f64).str("id", id).str("tag", &tag).str("name", &i.name).str("icon", &i.icon).str("model", &i.model);
                        e.done()
                    })
                    .collect();
                let mut j = J::obj();
                j.raw("entries", &format!("[{}]", rows.join(","))).num("chanceNone", l.chance_none as f64).raw("flags", &string_array(&l.flags));
                j.done()
            }
            let items: Vec<String> = b
                .items
                .iter()
                .map(|(n, id)| {
                    let (tag, i) = info(id);
                    let mut it = J::obj();
                    it.num("count", *n as f64).str("id", id).str("tag", &tag).str("name", &i.name).str("icon", &i.icon).str("model", &i.model);
                    if let Some(l) = &i.list {
                        it.raw("list", &list_json(l, &info));
                    }
                    it.done()
                })
                .collect();
            j.raw("items", &format!("[{}]", items.join(",")));
            if let Some(l) = &b.list {
                j.raw("list", &list_json(l, &info));
            }
            if let Some(ai) = b.ai {
                j.raw("ai", &format!("[{},{},{},{}]", ai[0], ai[1], ai[2], ai[3]));
            }
            j.raw("services", &string_array(&b.services)).raw("travel", &string_array(&b.travel));
            j.raw("spells", &string_array(&b.spells));
            j.raw("flags", &string_array(&b.flags));
            o.raw("base", &j.done());
        }
    }
    // The mesh and its textures, and where each resolves in the setup.
    let mesh = model.filter(|m| !m.is_empty()).or_else(|| w.models.get(&lid).cloned()).unwrap_or_default();
    o.str("mesh", &mesh);
    if let Some(v) = v.as_ref() {
        if !mesh.is_empty() {
            /* Wraithguard: the meshes the viewer makes itself have no file in the setup -
               saying "not found" for them read as a missing asset. */
            let lm = mesh.to_ascii_lowercase().replace('\\', "/");
            let src = if lm.starts_with(viewcore::markers::PREFIX) {
                "built into Wraithguard (R-Zero's Construction Set markers)".to_string()
            } else if viewcore::npc::npc_request(&mesh).is_some() {
                "assembled from the NPC's skeleton and body parts".to_string()
            } else {
                v.resolve_mesh(&mesh).map(|l| l.ident(v)).unwrap_or_default()
            };
            o.str("meshFrom", &src);
            if let Ok((_, texs)) = mesh_payload(v, Some(&w), &mesh, false) {
                let rows: Vec<String> = texs
                    .iter()
                    .map(|t| {
                        let mut d = J::obj();
                        let from = if t.starts_with(viewcore::nif::EMBEDDED) {
                            "inside the mesh (an embedded texture)".to_string()
                        } else {
                            v.resolve_texture(t).map(|l| l.ident(v)).unwrap_or_default()
                        };
                        d.str("texture", t).str("from", &from);
                        d.done()
                    })
                    .collect();
                o.raw("textures", &format!("[{}]", rows.join(",")));
            }
        }
    }
    Ok(o.done())
}

/// Wraithguard: an actor's dialogue across the load order - the topics it has lines of its
/// own in (with how many, and from which plugins) and the quests those lines touch. Reads
/// every plugin, so the inspector asks for it only when the user does.
#[tauri::command(async)]
fn ori_dialogue(id: String, state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let bufs: Vec<Vec<u8>> = viewcore::pool::par_map(&w.plugin_paths, |_, p| std::fs::read(p).unwrap_or_default());
    let views: Vec<&[u8]> = bufs.iter().map(|b| b.as_slice()).collect();
    let (topics, quests) = viewcore::inspect::dialogue_of(&views, &id);
    let rows: Vec<String> = topics
        .iter()
        .map(|t| {
            let mut j = J::obj();
            let names: Vec<&str> = t.plugins.iter().filter_map(|&i| w.plugins.get(i).map(String::as_str)).collect();
            j.str("topic", &t.name).num("kind", t.kind as f64).num("lines", t.lines as f64).raw("plugins", &string_array(&names));
            j.done()
        })
        .collect();
    let mut o = J::obj();
    o.raw("topics", &format!("[{}]", rows.join(","))).raw("quests", &string_array(&quests));
    Ok(o.done())
}

/// Wraithguard: where a record can be seen - for the conflict viewer's "Show in Cell
/// Preview". A CELL by its conflict key (an interior's name, an exterior's name or
/// "(x, y)"); anything else by the first reference to it (interiors by name, then the
/// exterior by grid, so the answer is the same every time), with how many there are.
/// `{kind:"int"|"ext", name, x, y, key, pos, count}`.
/// Wraithguard: where the load order's scripts set a variable (`viewcore::search::writes`; Script
/// Edit's "Where is it set?", Static 2026-11-24): `[{id, line, text}]`, at most 500.
#[tauri::command(async)]
fn script_writes(name: String, state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let hits = viewcore::search::writes(w.script_texts.values().map(|(id, text)| (id, text)), &name);
    let list: Vec<serde_json::Value> = hits.into_iter().take(500).map(|(id, line, text)| serde_json::json!({"id": id, "line": line, "text": text})).collect();
    Ok(serde_json::Value::Array(list).to_string())
}

/// Wraithguard: records by part of their id, best first, for the Editor's command palette
/// (`viewcore::search::ids`; Static 2026-11-24): `[{id, tag}]`, at most `limit` (40 without).
#[tauri::command(async)]
fn record_search(q: String, limit: Option<usize>, state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let hits = viewcore::search::ids(&w.record_where, &q, limit.unwrap_or(40).min(200));
    let list: Vec<serde_json::Value> = hits.into_iter().map(|(id, tag)| serde_json::json!({"id": id, "tag": tag})).collect();
    Ok(serde_json::Value::Array(list).to_string())
}

#[tauri::command(async)]
fn find_record(tag: String, id: String, state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let want = id.trim().to_ascii_lowercase();
    let mut o = J::obj();
    if tag.eq_ignore_ascii_case("CELL") {
        if let Some(room) = w.interiors.get(&viewcore::world::room_key(&id)) {
            o.str("kind", "int").str("name", &room.name);
            return Ok(o.done());
        }
        let grid = want
            .strip_prefix('(')
            .and_then(|r| r.strip_suffix(')'))
            .and_then(|r| r.split_once(','))
            .and_then(|(a, b)| Some((a.trim().parse::<i32>().ok()?, b.trim().parse::<i32>().ok()?)));
        let mut cells: Vec<&(i32, i32)> = w.cells.keys().collect();
        cells.sort();
        let hit = match grid {
            Some(g) => w.cells.contains_key(&g).then_some(g),
            None => cells.into_iter().find(|g| w.cells[g].name.eq_ignore_ascii_case(id.trim())).copied(),
        };
        let g = hit.ok_or_else(|| format!("no cell {id} in the loaded world"))?;
        o.str("kind", "ext").str("name", &w.cells[&g].name).num("x", g.0 as f64).num("y", g.1 as f64);
        return Ok(o.done());
    }
    let key_of = |r: &viewcore::esp::CellRef| {
        viewcore::refkey::RefKey::of(r.num, &w.plugins).map(|k| viewcore::refkey::key_text(&k)).unwrap_or_default()
    };
    let mut count = 0usize;
    let mut first: Option<(String, &viewcore::esp::CellRef, Option<(i32, i32)>)> = None;
    let mut rooms: Vec<&viewcore::world::Interior> = w.interiors.values().collect();
    rooms.sort_by_key(|a| a.name.to_ascii_lowercase());
    for room in rooms {
        let mut refs: Vec<&viewcore::esp::CellRef> = room.refs.values().filter(|r| !r.deleted && r.id.eq_ignore_ascii_case(&want)).collect();
        refs.sort_by_key(|r| (r.num.content_file, r.num.index));
        count += refs.len();
        if first.is_none() {
            if let Some(r) = refs.first() {
                first = Some((room.name.clone(), r, None));
            }
        }
    }
    let mut grids: Vec<&(i32, i32)> = w.cells.keys().collect();
    grids.sort();
    for g in grids {
        let c = &w.cells[g];
        let mut refs: Vec<&viewcore::esp::CellRef> = c.refs.values().filter(|r| !r.deleted && r.id.eq_ignore_ascii_case(&want)).collect();
        refs.sort_by_key(|r| (r.num.content_file, r.num.index));
        count += refs.len();
        if first.is_none() {
            if let Some(r) = refs.first() {
                first = Some((c.name.clone(), r, Some(*g)));
            }
        }
    }
    let (name, r, grid) = first.ok_or_else(|| format!("{id} is not placed in any cell of the loaded world"))?;
    match grid {
        Some(g) => o.str("kind", "ext").num("x", g.0 as f64).num("y", g.1 as f64),
        None => o.str("kind", "int"),
    };
    o.str("name", &name).str("key", &key_of(r)).num("count", count as f64);
    o.raw("pos", &format!("[{:.1},{:.1},{:.1}]", r.pos[0], r.pos[1], r.pos[2])).num("rot", r.rot[2] as f64);
    Ok(o.done())
}

/* ---- the settings file and the Setup page (port step 4.5) ----------------------------

   Wraithguard's settings file (`toolscore::settings`) is where every page's paths and options
   live: the openmw.cfg, the customizations TOML, the rule files, MOMW's file, tes3cmd and the
   rest. Launched by the Tk app it is the file the Tk app names (`extra.settingsFile`); on its
   own the program keeps it beside itself, where the Tk app kept it too.

   The Setup page shows and checks every one of them (`toolscore::setup`) and saves them. It
   opens by itself on a first launch (no cfg yet) and after a start that never finished
   loading its install (`setup_mark`: the page marks the start before it connects and clears
   it after), and is one button away the rest of the time, the connect's card included, so a
   malformed install can be put right without the load that hangs on it. */

/// The marker of a start that is loading its install (`setup_mark`), beside the program.
const LAST_START: &str = "wraithguard_last_start.json";

/// The settings file: the one named, else the one beside the program.
pub(crate) fn settings_path(given: &str) -> Result<PathBuf, String> {
    if given.trim().is_empty() { Ok(app_dir()?.join(toolscore::settings::FILE)) } else { Ok(PathBuf::from(given.trim())) }
}

/// The openmw.cfg the settings file names, when it is there: what the program opens on when
/// it is started on its own (no `--openmw-cfg`). (`mod.rs` calls it; check-commands, which
/// compiles this file without `mod.rs`, does not.)
#[allow(dead_code)]
pub(crate) fn settings_cfg() -> Option<String> {
    let s = toolscore::settings::read(&settings_path("").ok()?);
    let cfg = s.get("cfg")?.as_str()?.trim().to_string();
    // An openmw.cfg, an MO2 install (`mo2:...`) or a Data Files folder (`setup_spec`).
    let (_, path, _) = setup_spec(&cfg);
    std::path::Path::new(&path).exists().then_some(cfg)
}

/// Wraithguard: the pages' fields from the settings file, so each page opens on the setup the
/// person last used: `{loadorder, tools, conflicts, theme}`, each holding only the fields the
/// file sets. `settingsFile` empty: the one beside the program.
#[tauri::command(async)]
fn settings_seed(settings_file: String) -> Result<String, String> {
    let s = toolscore::settings::read(&settings_path(&settings_file)?);
    Ok(toolscore::settings::pages(&s).to_string())
}

/// Wraithguard: page fields (`toolscore::settings::all_fields`' names, a JSON object) written to
/// the settings file, every other key kept. Answers the file's fields after.
#[tauri::command(async)]
fn settings_write(settings_file: String, fields: String) -> Result<String, String> {
    let f: serde_json::Value = serde_json::from_str(&fields).map_err(|e| format!("the settings did not read: {e}"))?;
    let f = f.as_object().ok_or("the settings are not an object")?;
    let path = settings_path(&settings_file)?;
    // Security F5: the one beside the program, or the one it was started with (granted at
    // start-up, `mod.rs`); any other the person has to have chosen.
    if path != settings_path("")? {
        granted::check(&path.to_string_lossy())?;
    }
    let s = toolscore::settings::write_fields(&path, f).map_err(|e| format!("{} could not be written: {e}", path.display()))?;
    Ok(serde_json::Value::Object(toolscore::settings::all_fields(&s)).to_string())
}

/// Wraithguard: the Setup page's state - `{settingsFile, exists, fields, lastStart}`:
/// `lastStart` the marker of a start still loading (`{state, cfg, at}`), or null.
#[tauri::command(async)]
fn setup_state(settings_file: String) -> Result<String, String> {
    let path = settings_path(&settings_file)?;
    let s = toolscore::settings::read(&path);
    let last: serde_json::Value = std::fs::read_to_string(app_dir()?.join(LAST_START))
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or(serde_json::Value::Null);
    Ok(serde_json::json!({
        "settingsFile": path.to_string_lossy(),
        "exists": path.is_file(),
        "fields": toolscore::settings::all_fields(&s),
        "lastStart": last,
    })
    .to_string())
}

/// Wraithguard: every field checked as the program will read it (`toolscore::setup`):
/// `{field: {level: empty|ok|warn|error, lines}}`.
#[tauri::command(async)]
fn setup_check(fields: String) -> Result<String, String> {
    let f: serde_json::Value = serde_json::from_str(&fields).map_err(|e| format!("the fields did not read: {e}"))?;
    Ok(toolscore::setup::check_all(f.as_object().ok_or("the fields are not an object")?).to_string())
}

/// Wraithguard: the openmw.cfg files OpenMW keeps on this machine (`toolscore::setup::find_cfgs`).
#[tauri::command(async)]
fn setup_find_cfgs() -> Result<String, String> {
    let home = std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE")).map(PathBuf::from);
    // Windows' Documents can be OneDrive's; the profile's own folder is looked in as well
    let onedrive = std::env::var_os("OneDrive").map(|o| PathBuf::from(o).join("Documents"));
    let mut found = toolscore::setup::find_cfgs(home.as_deref(), onedrive.as_deref());
    found.dedup();
    Ok(serde_json::json!(found.iter().map(|p| p.to_string_lossy()).collect::<Vec<_>>()).to_string())
}

/// Wraithguard: marks a start (`state` `connecting`, with the `cfg` it is loading) or clears
/// the mark (`state` `ok`). A mark still there at the next start means that start never
/// finished loading, and the Setup page opens first.
#[tauri::command(async)]
fn setup_mark(state: String, cfg: String) -> Result<(), String> {
    let path = app_dir()?.join(LAST_START);
    if state == "ok" {
        let _ = std::fs::remove_file(&path);
        return Ok(());
    }
    let at = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    std::fs::write(&path, serde_json::json!({"state": state, "cfg": cfg, "at": at}).to_string()).map_err(|e| e.to_string())
}

/// Wraithguard: starts the program again, as it was started (the Setup page's "Restart",
/// for when the install it is loading will not finish), and ends this one.
#[tauri::command(async)]
fn app_restart() -> Result<(), String> {
    let exe = self_exe()?;
    std::process::Command::new(exe).args(std::env::args().skip(1)).spawn().map_err(|e| format!("the program could not be started again: {e}"))?;
    std::process::exit(0);
}

/// Wraithguard: each rule file's age in days (`null`: missing), for the page's rule list.
#[tauri::command(async)]
fn loadorder_rule_ages(rules: Vec<String>) -> Result<String, String> {
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs_f64()).unwrap_or(0.0);
    let paths: Vec<PathBuf> = rules.iter().map(PathBuf::from).collect();
    let ages = viewcore::ordercore::updates::rule_file_ages(&paths, now);
    Ok(serde_json::Value::from(ages.into_iter().map(|(n, a)| serde_json::json!([n, a])).collect::<Vec<_>>()).to_string())
}

/// Wraithguard: a mods folder scanned for the subset, `{lines, folders, plugins, start}`; the
/// lines go straight into the sort (`subsetLines`).
#[tauri::command(async)]
fn loadorder_scan(dir: String) -> Result<tauri::ipc::Response, String> {
    let scan = viewcore::ordercore::inputs::scan_mod_directories(&dir);
    let mut tb = Tables::new();
    tb.table("scan", "uus", 1);
    tb.u(scan.folders as u64).u(scan.plugins as u64).s(&scan.start);
    tb.table("lines", "s", scan.lines.len());
    for l in &scan.lines {
        tb.s(l);
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/* ---- the cell map's coverage (Wraithguard) -------------------------------------------

   Which plugins touch which cells - Wraithguard's modmapper-style cell map, answered
   from the world the viewer already loaded rather than a second scan. Each exterior grid
   and each interior lists the plugins with a CELL record for it, by index into
   `plugins`, so a large load order does not repeat every name on every cell. */

/// Wraithguard: as bytes (`WGTB`, Static 2026-11-17: JSON only where it is needed): `plugins`
/// `s`; `ext` `iiu` (x, y, a plugin with a CELL record for it - one row per plugin, in order);
/// `int` `su` (the room's name, a plugin, likewise); `extc` `iiuu` (x, y, contested
/// references, plugins editing the ground). Cells in the order the JSON had them. Read by
/// 39_wg_coverage.js.
#[tauri::command(async)]
fn cell_coverage(state: State) -> Result<tauri::ipc::Response, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    // Sorted as the JSON's text was (`[x,y,...]` as a string), so the page's maps fill in
    // the same order.
    let mut ext: Vec<(String, (i32, i32), &Vec<u32>)> = w
        .cells
        .values()
        .map(|c| (c, &w.history.exterior(c.grid).touched_by))
        .filter(|(_, by)| !by.is_empty())
        .map(|(c, by)| {
            let ixs = by.iter().map(|i| i.to_string()).collect::<Vec<_>>().join(",");
            (format!("[{},{},[{}]]", c.grid.0, c.grid.1, ixs), c.grid, by)
        })
        .collect();
    ext.sort_by(|a, b| a.0.cmp(&b.0));
    /* Wraithguard: and per exterior, how contested its references are and how many
       plugins edit its ground - the map's other two heat modes. */
    let mut grids: std::collections::BTreeSet<(i32, i32)> = w.cells.keys().copied().collect();
    grids.extend(w.land_edits.keys().copied());
    let extc: Vec<((i32, i32), usize, usize)> = grids
        .into_iter()
        .filter_map(|g| {
            let conf = w.cells.get(&g).map(|c| viewcore::usage::conflicts(&c.refs, &w.history, w.history.exterior(g))).unwrap_or(0);
            let land = w.land_edits.get(&g).map(|v| v.len()).unwrap_or(0);
            (conf > 0 || land > 1).then_some((g, conf, land))
        })
        .collect();
    let mut int: Vec<(String, &str, &Vec<u32>)> = w
        .interiors
        .iter()
        .map(|(k, r)| (r, &w.history.interior(k).touched_by))
        .filter(|(_, by)| !by.is_empty())
        .map(|(r, by)| {
            let mut name = String::new();
            viewcore::json::escape_into(&r.name, &mut name);
            let ixs = by.iter().map(|i| i.to_string()).collect::<Vec<_>>().join(",");
            (format!("[\"{}\",[{}]]", name, ixs), r.name.as_str(), by)
        })
        .collect();
    int.sort_by(|a, b| a.0.cmp(&b.0));
    let mut tb = Tables::new();
    tb.table("plugins", "s", w.plugins.len());
    for p in &w.plugins {
        tb.s(p);
    }
    tb.table("ext", "iiu", ext.iter().map(|e| e.2.len()).sum());
    for (_, g, by) in &ext {
        for p in by.iter() {
            tb.i(g.0 as i64).i(g.1 as i64).u(*p as u64);
        }
    }
    tb.table("int", "su", int.iter().map(|e| e.2.len()).sum());
    for (_, name, by) in &int {
        for p in by.iter() {
            tb.s(name).u(*p as u64);
        }
    }
    tb.table("extc", "iiuu", extc.len());
    for (g, conf, land) in &extc {
        tb.i(g.0 as i64).i(g.1 as i64).u(*conf as u64).u(*land as u64);
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// Wraithguard: the path grids of the cells asked for - `"x,y"` or `"int:<name>"` - with
/// their points in world units: `[{spec, from, points:[[x,y,z]..], edges:[[a,b]..]}]`.
/* Wraithguard: as bytes (`WGTB`, Static 2026-11-17: JSON only where it is needed): `grids`
   `ss` (the cell's spec, the plugin it is from), `points` `uddd` (its row in `grids`, x y z
   in world units) and `edges` `uuu` (its row in `grids`, the two points' indices within
   that grid). Read by 48_wg_tools.js. */
#[tauri::command(async)]
fn pathgrid(cells: Vec<String>, state: State) -> Result<tauri::ipc::Response, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let mut grids: Vec<(&str, &str)> = Vec::new();
    let mut points: Vec<(usize, [f64; 3])> = Vec::new();
    let mut edges: Vec<(usize, u32, u32)> = Vec::new();
    for spec in &cells {
        let (pg, origin) = match viewcore::cells::CellKey::parse(spec) {
            Some(viewcore::cells::CellKey::Interior(name)) => (w.pathgrids_int.get(&viewcore::world::room_key(&name)), (0.0, 0.0)),
            Some(viewcore::cells::CellKey::Exterior(x, y)) => (w.pathgrids_ext.get(&(x, y)), (x as f32 * 8192.0, y as f32 * 8192.0)),
            None => (None, (0.0, 0.0)),
        };
        let Some(pg) = pg else { continue };
        let row = grids.len();
        grids.push((spec, plugin_name(&w, usize::try_from(pg.plugin).ok())));
        points.extend(pg.points.iter().map(|p| (row, [(p[0] as f32 + origin.0) as f64, (p[1] as f32 + origin.1) as f64, p[2] as f64])));
        edges.extend(pg.edges.iter().map(|&(a, b)| (row, a, b)));
    }
    let mut tb = Tables::new();
    tb.table("grids", "ss", grids.len());
    for (spec, from) in &grids {
        tb.s(spec).s(from);
    }
    tb.table("points", "uddd", points.len());
    for (row, p) in &points {
        tb.u(*row as u64).d(p[0]).d(p[1]).d(p[2]);
    }
    tb.table("edges", "uuu", edges.len());
    for (row, a, b) in &edges {
        tb.u(*row as u64).u(*a as u64).u(*b as u64);
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// Wraithguard: OpenMW's navigation mesh over the cells asked for (as `pathgrid` takes
/// them), read from `navmesh.db` (`viewcore::navmesh`; its `encode` gives the layout).
/// `db` is a file or folder the user chose; without one the file is looked for beside
/// the setup's openmw.cfg, then in OpenMW's user data folder.
#[tauri::command(async)]
fn navmesh(cells: Vec<String>, db: Option<String>, state: State) -> Result<tauri::ipc::Response, String> {
    let order = { state.app().order_file.clone() };
    let chosen = db.filter(|d| !d.trim().is_empty()).map(PathBuf::from);
    let cands = viewcore::navmesh::candidates(chosen.as_deref(), order.as_deref());
    let nav = viewcore::navmesh::NavDb::find(&cands)?;
    let found = nav.cells(&cells)?;
    Ok(tauri::ipc::Response::new(viewcore::navmesh::encode(&nav.path, &found)))
}

/// Wraithguard: several meshes' collision, in one answer (as `mesh_collision` gives one):
///
/// ```text
/// "GDCB" | u32 n | per mesh: u16 len, path, then mesh_collision's "GDCL" answer's length
///        (u32) and bytes
/// ```
#[tauri::command(async)]
fn collision_bundle(meshes: Vec<String>, state: State) -> Result<tauri::ipc::Response, String> {
    let (v, w) = {
        let app = state.app();
        (app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?, app.world.clone())
    };
    let got = viewcore::pool::par_map(&meshes, |_, m| collision_payload(&v, w.as_deref(), m).unwrap_or_else(|_| {
        let mut e = b"GDCL".to_vec();
        e.push(2);
        e.extend_from_slice(&0u32.to_le_bytes());
        e
    }));
    let mut out = b"GDCB".to_vec();
    out.extend_from_slice(&(meshes.len() as u32).to_le_bytes());
    for (m, b) in meshes.iter().zip(got) {
        let pb = m.as_bytes();
        out.extend_from_slice(&(pb.len().min(65535) as u16).to_le_bytes());
        out.extend_from_slice(&pb[..pb.len().min(65535)]);
        out.extend_from_slice(&(b.len() as u32).to_le_bytes());
        out.extend_from_slice(&b);
    }
    Ok(tauri::ipc::Response::new(out))
}

/// Wraithguard: every cell where something is used - `kind` "mesh" (a mesh path), "id"
/// (a base record) or "texture" (on the meshes that name it, and on the ground):
/// `{ids, meshes, places:[{spec,label,count,pos,rot,ground}]}`.
/* Wraithguard: as bytes (`WGTB`, Static 2026-11-17: JSON only where it is needed): `ids`
   `s` (the records that use it), `meshes` `s` (the meshes that name it) and `places`
   `ssuddddu` (spec, label, count, x y z to 0.1, rot, 1 when it is the ground's). Read by
   48_wg_tools.js. */
#[tauri::command(async)]
fn where_used(kind: String, name: String, state: State) -> Result<tauri::ipc::Response, String> {
    let (v, w) = {
        let app = state.app();
        (app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?, app.world.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?)
    };
    let mut meshes: Vec<String> = Vec::new();
    let mut ids: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut ground: Vec<viewcore::usage::Place> = Vec::new();
    match kind.as_str() {
        "id" => {
            ids.insert(name.to_ascii_lowercase());
        }
        "mesh" => {
            meshes.push(viewcore::usage::mesh_key(&name));
            ids = viewcore::usage::ids_using_mesh(&w, &name);
        }
        "texture" => {
            meshes = viewcore::usage::meshes_naming_texture(&w, &v, &name);
            for m in &meshes {
                ids.extend(viewcore::usage::ids_using_mesh(&w, m));
            }
            ground = viewcore::usage::land_places(&w, &name);
        }
        _ => return Err(format!("unknown kind {kind}")),
    }
    let places = viewcore::usage::places_of(&w, &ids);
    let mut idv: Vec<String> = ids.into_iter().collect();
    idv.sort();
    let mut tb = Tables::new();
    tb.table("ids", "s", idv.len());
    for id in &idv {
        tb.s(id);
    }
    tb.table("meshes", "s", meshes.len());
    for m in &meshes {
        tb.s(m);
    }
    tb.table("places", "ssuddddu", places.len() + ground.len());
    for (p, on_ground) in places.iter().map(|p| (p, false)).chain(ground.iter().map(|p| (p, true))) {
        tb.s(&p.spec).s(&p.label).u(p.count as u64);
        for v in p.pos {
            tb.d(rounded(v, 1));
        }
        tb.d(p.rot as f64).u(on_ground as u64);
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// Wraithguard: the marker a teleport of the game goes to (`viewcore::usage::nearest_marker`), from the room `room` (empty:
/// outside, at `x`, `y`): `{cell, pos, rot, door, chest}` as JSON, `door` where the marker itself leads (a prison's), `chest`
/// the reference key of the `stolen_goods` confiscated goods go to there (`viewcore::usage::prison_chest`, else null), or `null`.
#[tauri::command(async)]
fn nearest_marker(id: String, room: String, x: f64, y: f64, state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let room = Some(room.as_str()).filter(|r| !r.is_empty());
    let hit = viewcore::usage::nearest_marker(&w, &id, room, [x as f32, y as f32]);
    Ok(match hit {
        None => "null".to_string(),
        Some((cell, r)) => serde_json::json!({ "cell": cell, "pos": r.pos, "rot": r.rot,
            "door": r.door.as_ref().map(|d| serde_json::json!({ "cell": d.cell, "pos": d.pos, "rot": d.rot })),
            "chest": viewcore::usage::prison_chest(&w, r)
                .and_then(|c| viewcore::refkey::RefKey::of(c.num, &w.plugins))
                .map(|k| viewcore::refkey::key_text(&k)) }).to_string(),
    })
}

/// Wraithguard: every place in the setup that supplies an asset, winner first -
/// `[{label, from, disk, winner}]` (`disk` the file's path when it is loose, for the mesh
/// viewer's side-by-side compare).
#[tauri::command(async)]
fn asset_providers(path: String, kind: String, state: State) -> Result<String, String> {
    let v = { state.app().vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))? };
    /* The places in the order the resolver looks (patch 0003), so the first row - the
       winner - is the file the viewer draws: for a texture `.dds` before the spelled name,
       in every folder and then every archive, with and without `textures/`. */
    let list = match kind.as_str() {
        "texture" => v.texture_providers(&path),
        "mesh" => v.mesh_providers(&path),
        _ => v.providers(&path, &[]),
    };
    let rows: Vec<String> = list
        .iter()
        .enumerate()
        .map(|(i, (label, loc))| {
            let mut o = J::obj();
            o.str("label", label)
                .str("from", &loc.ident(&v))
                .str(
                    "disk",
                    &match loc {
                        viewcore::vfs::Loc::Disk(p) => p.to_string_lossy().to_string(),
                        _ => String::new(),
                    },
                )
                .bool("winner", i == 0);
            o.done()
        })
        .collect();
    Ok(format!("[{}]", rows.join(",")))
}

/// Wraithguard: the records Play's menus and character creation read (`viewcore::playdata`): items,
/// spells, enchantments, effects, races, classes, birthsigns, factions, skills, heads and hair, the
/// player's record, the load order's GMSTs and the effects' GMST names by index.
#[tauri::command(async)]
fn play_data(state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let mut data = viewcore::playdata::read(&w.plugin_paths);
    let mut gmst: serde_json::Map<String, serde_json::Value> = w.gmst.iter().map(|(k, v)| (k.clone(), serde_json::json!(v))).collect();
    gmst.extend(w.gmst_text.iter().map(|(k, v)| (k.clone(), serde_json::json!(v))));
    let effects: Vec<String> = editcore::mwscript::data::EFFECT_IDS.iter().map(|n| String::from_utf8_lossy(n).to_ascii_lowercase()).collect();
    if let Some(o) = data.as_object_mut() {
        o.insert("gmst".into(), serde_json::Value::Object(gmst));
        o.insert("effectNames".into(), serde_json::json!(effects));
    }
    Ok(data.to_string())
}

/// Wraithguard: a book's or a scroll's text by id (`viewcore::playdata::book_text`), read when Play opens it rather than
/// sent with every record: `{"id", "text"}`, `text` null where the load order has no such book.
#[tauri::command(async)]
fn play_book_text(id: String, state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    Ok(serde_json::json!({ "id": id, "text": viewcore::playdata::read_book_text(&w.plugin_paths, &id) }).to_string())
}

/// Wraithguard: a journal topic's entries for Play's journal, in the order the game reads them (the chain of
/// `editcore::dialogue::topic_order`; cs-ghidra/archive/r14.md 1, 4): `{"quest", "name", "entries": [{info, index, text, name,
/// finished, restart}]}`, the deleted ones left out. `name` is the quest's name: the text of the first entry with QSTN.
#[tauri::command(async)]
fn play_journal(quest: String, state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    Ok(play_journal_json(&quest, &viewcore::playdata::read_journal_infos(&w.plugin_paths, &quest)).to_string())
}

/// `play_journal`'s answer from the topic's definitions in load order.
fn play_journal_json(quest: &str, defs: &[viewcore::playdata::JournalInfo]) -> serde_json::Value {
    let responses: Vec<editcore::dialogue::Response> =
        defs.iter().map(|d| editcore::dialogue::Response { key: d.key.clone(), prev: d.prev.clone(), plugin: d.plugin.to_string(), deleted: d.deleted }).collect();
    // The fields are the last definition's; a deleted entry stays deleted however it is defined again (r14 1).
    let mut last: HashMap<&str, &viewcore::playdata::JournalInfo> = HashMap::new();
    for d in defs.iter().filter(|d| !d.deleted) {
        last.insert(d.key.as_str(), d);
    }
    let mut name = String::new();
    let entries: Vec<serde_json::Value> = editcore::dialogue::topic_order(&responses)
        .iter()
        .filter(|p| !p.deleted)
        .filter_map(|p| last.get(p.key.as_str()))
        .map(|d| {
            if d.name && name.is_empty() {
                name = d.text.clone();
            }
            serde_json::json!({ "info": d.key, "index": d.index, "text": d.text, "name": d.name, "finished": d.finished, "restart": d.restart })
        })
        .collect();
    serde_json::json!({ "quest": quest, "name": name, "entries": entries })
}

/// Wraithguard: the player's rebound keys as Morrowind saved them in the Windows registry, `{action name: DWORD}`, with
/// the mouse settings beside them under the game's own value names (`Mouse Sensitivity`, `Horizontal Sensitivity`: radians
/// a mouse count; `Mouse Flip Y`: true or false), or null where there is none of either (`viewcore::winkeys`; read only).
#[tauri::command(async)]
fn game_keys() -> Result<String, String> {
    Ok(game_keys_json(viewcore::winkeys::read(), viewcore::winkeys::mouse()).to_string())
}

/// `game_keys`' answer from what the registry held.
fn game_keys_json(keys: Option<Vec<(&str, u32)>>, mouse: Option<viewcore::winkeys::Mouse>) -> serde_json::Value {
    if keys.is_none() && mouse.is_none() {
        return serde_json::Value::Null;
    }
    let mut map: serde_json::Map<String, serde_json::Value> = keys.unwrap_or_default().into_iter().map(|(n, d)| (n.to_string(), serde_json::json!(d))).collect();
    if let Some(m) = mouse {
        map.insert("Mouse Sensitivity".into(), serde_json::json!(m.vertical));
        map.insert("Horizontal Sensitivity".into(), serde_json::json!(m.horizontal));
        map.insert("Mouse Flip Y".into(), serde_json::json!(m.flip_y));
    }
    serde_json::Value::Object(map)
}

/// Wraithguard: the game settings the overlays use, from the load order's GMSTs (the
/// game's defaults where no plugin sets one).
#[tauri::command(async)]
fn game_settings(state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let g = |k: &str, d: f32| w.gmst.get(k).copied().unwrap_or(d);
    // The first-person body's movement (06_gl.js, 71_wg_walk.js): OpenMW's formulas over
    // these, each the game's default where the load order sets none.
    let movement: serde_json::Map<String, serde_json::Value> = MOVEMENT_GMSTS.iter().map(|(k, d)| (k.to_string(), serde_json::json!(g(&k.to_ascii_lowercase(), *d)))).collect();
    let ai: serde_json::Map<String, serde_json::Value> = AI_GMSTS.iter().map(|k| (k.to_string(), serde_json::json!(w.gmst.get(&k.to_ascii_lowercase()).copied()))).collect();
    Ok(serde_json::json!({
        "activate": g("imaxactivatedist", 192.0),
        "greetMult": g("igreetdistancemultiplier", 10.0), // the exe's own value (cs-ghidra/archive/r8.md), when no plugin sets it
        // The greeting's length and how far the player goes before another (77_wg_ai.js `greet`).
        "greetDuration": g("igreetduration", 3.0), // the exe's own value (cs-ghidra/archive/r8.md)
        "greetReset": g("fgreetdistancereset", 512.0),
        "move": movement,
        // The AI's game settings (77_wg_ai.js `AI_GMSTS`): a number where the load order sets
        // one, null where it does not (the page then uses the exe's own default).
        "ai": ai,
        // Play's messages and door tooltips (cs-ghidra/archive/r52_misc.md 9, 11): the exe's defaults and the load order's words.
        "play": {
            "fMessageTimePerChar": g("fmessagetimeperchar", 0.1),
            "words": PLAY_WORDS.iter().filter_map(|k| w.gmst_text.get(&k.to_ascii_lowercase()).map(|v| (k.to_string(), serde_json::json!(v)))).collect::<serde_json::Map<_, _>>(),
        },
    })
    .to_string())
}

/// The words Play shows on doors and locks.
const PLAY_WORDS: [&str; 6] = ["sTo", "sLockLevel", "sUnlocked", "sTrapped", "sKeyUsed", "sTeleportDisabled"];

/// The GMSTs the Preview's AI works by (viewer-shell/cs-ghidra/archive/r8.md, cs-ghidra/archive/r9.md): greeting, fleeing,
/// fight start, wander idles, the actors' walk, run and swim speeds, fights, sneaking and crimes. Sent as the load order has
/// them, or null (the page holds the exe's defaults).
const AI_GMSTS: [&str; 109] = [
    "iGreetDistanceMultiplier",
    "iGreetDuration",
    "fGreetDistanceReset",
    "fAIFleeFleeMult",
    "fAIFleeHealthMult",
    "fFleeDistance",
    "iFightDistanceBase",
    "fFightDistanceMultiplier",
    "fFightDispMult",
    "fIdleChanceMultiplier",
    "fMinWalkSpeed",
    "fMaxWalkSpeed",
    "fMinWalkSpeedCreature",
    "fMaxWalkSpeedCreature",
    "fEncumberedMoveEffect",
    "fBaseRunMultiplier",
    "fAthleticsRunBonus",
    "fSwimRunBase",
    "fSwimRunAthleticsMult",
    // An NPC's sneak and the fly pace (cs-ghidra/archive/r9.md 1).
    "fSneakSpeedMultiplier",
    "fMinFlySpeed",
    "fMaxFlySpeed",
    "fEncumbranceStrMult",
    "iWereWolfFightMod",
    // A low-level NPC's flee from a werewolf and the guards' bounty confront (cs-ghidra/archive/r42_fight.md 1.2, 2.1).
    "iWereWolfFleeMod",
    "iWereWolfLevelToAttack",
    "iCrimeThreshold",
    "iCrimeThresholdMultiplier",
    // A werewolf's run's animation rate (cs-ghidra/archive/r9.md 1, cs-ghidra/archive/r44_anim.md 1e).
    "fWereWolfRunMult",
    // Head tracking and the AI's swim depth (cs-ghidra/archive/r9.md; the unpatched exe's defaults 400, 0.5, 0.9, cs-ghidra/archive/r36.md).
    "fMaxHeadTrackDistance",
    "fInteriorHeadTrackMult",
    "fSwimHeightScale",
    // A fight (92_wg_combat.js; cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md): the unpatched exe's defaults are the page's.
    "fFatigueBase",
    "fFatigueMult",
    "fCombatKODamageMult",
    "fCombatArmorMinMult",
    "fHandtoHandHealthPer",
    "fFatigueAttackBase",
    "fFatigueAttackMult",
    "fWeaponFatigueMult",
    "fKnockDownMult",
    "iKnockDownOddsBase",
    "iKnockDownOddsMult",
    "fCombatDistance",
    "fHandToHandReach",
    "fCombatDelayNPC",
    "fCombatDelayCreature",
    "fSwingBlockBase",
    "fSwingBlockMult",
    "iBlockMinChance",
    "iBlockMaxChance",
    "fFatigueBlockBase",
    "fFatigueBlockMult",
    "fWeaponFatigueBlockMult",
    "fFatigueReturnBase",
    "fFatigueReturnMult",
    "fEndFatigueMult",
    // The sneak roll (cs-ghidra/archive/r50_stealth.md) and the fall distance a position is reached within.
    "fSneakDistanceBase",
    "fSneakDistanceMultiplier",
    "fSneakViewMult",
    "fSneakNoViewMult",
    "fSneakSkillMult",
    "fSneakBootMult",
    "fFallDamageDistanceMin",
    // Crimes, their witnesses and the bounty (cs-ghidra/archive/r48_crimes.md 6; the page's `CRIME_GMSTS`).
    "fAlarmRadius",
    "iCrimeKilling",
    "iCrimeAttack",
    "iCrimePickPocket",
    "iCrimeTresspass",
    "fCrimeStealing",
    "iWereWolfBounty",
    "iDispAttackMod",
    "fDispAttacking",
    "fDispStealing",
    "fDispPickPocketMod",
    "iDispTresspass",
    "iDispKilling",
    "iFightAttack",
    "iFightAttacking",
    "fFightStealing",
    "iFightPickpocket",
    "iFightTrespass",
    "iFightKilling",
    // Play's player in a fight (95_wg_play_fight.js): the critical strike, the difficulty, the reach's cone.
    "fCombatCriticalStrikeMult",
    "fDifficultyMult",
    "fCombatAngleXY",
    "fCombatAngleZ",
    // The rest of 92_wg_combat.js `GS`: wear, shots, casts, the choice of an attack, an enchanted item's recharge.
    "fWeaponDamageMult",
    "fProjectileMinSpeed",
    "fProjectileMaxSpeed",
    "fThrownWeaponMinSpeed",
    "fThrownWeaponMaxSpeed",
    "fProjectileThrownStoreChance",
    "fAIMagicSpellMult",
    "fAIRangeMagicSpellMult",
    "fAIMeleeArmorMult",
    "fAIMeleeWeaponMult",
    "fAIRangeMeleeWeaponMult",
    "fEffectCostMult",
    "fFatigueSpellBase",
    "fFatigueSpellMult",
    "fTargetSpellMaxSpeed",
    "fCombatInvisoMult",
    "fElementalShieldMult",
    "fMagicItemRechargePerSecond",
    "fFatigueRunBase",
    "fFatigueRunMult",
    // The storm idle's wind (cs-ghidra/archive/r74_todo_guesses.md 5; the game's own spelling).
    "fStromWindSpeed",
    // How much that wind speeds or slows a walk (77_wg_ai.js `stormWalk`; cs-ghidra/archive/r74_todo_guesses.md 4.4).
    "fStromWalkMult",
];

/// The game settings the first-person body moves by, with Morrowind's defaults.
// The fallbacks are the exe's own values (cs-ghidra/archive/r9.md section 1, cs-ghidra/archive/r16.md 5a), what the game uses when no plugin sets
// one; Morrowind.esm sets its own, which the load order then supplies (these were 100 / 200, 1.75, 1.0, 0.3 before).
const MOVEMENT_GMSTS: [(&str, f32); 29] = [
    ("fMinWalkSpeed", 150.0),
    ("fMaxWalkSpeed", 300.0),
    // A creature's walk (77_wg_ai.js): the same formula over these.
    ("fMinWalkSpeedCreature", 5.0),
    ("fMaxWalkSpeedCreature", 300.0),
    ("fBaseRunMultiplier", 1.5),
    ("fAthleticsRunBonus", 1.5),
    ("fEncumberedMoveEffect", 0.75),
    ("fSneakSpeedMultiplier", 0.5),
    ("fSwimRunBase", 0.5),
    ("fSwimRunAthleticsMult", 0.1),
    ("fSwimHeightScale", 0.9),
    ("fMinFlySpeed", 5.0),
    ("fMaxFlySpeed", 300.0),
    ("fJumpAcrobaticsBase", 128.0),
    ("fJumpAcroMultiplier", 4.0),
    ("fJumpRunMultiplier", 1.2), // the exe's own default (cs-ghidra/archive/r16.md 5a); OpenMW's is 1
    ("fJumpEncumbranceBase", 0.5),
    ("fJumpEncumbranceMultiplier", 1.0),
    ("fFatigueBase", 1.0),
    ("fFatigueMult", 1.0),
    // The air, the fall and the jump's fatigue (cs-ghidra/archive/r45_magic.md 5.1-5.3), the exe's own defaults.
    ("fJumpMoveBase", 0.5),
    ("fJumpMoveMult", 0.5),
    ("fFallDamageDistanceMin", 300.0),
    ("fFallDistanceBase", 0.0),
    ("fFallDistanceMult", 0.1),
    ("fFallAcroBase", 0.25),
    ("fFallAcroMult", 0.01),
    ("fFatigueJumpBase", 3.0),
    ("fFatigueJumpMult", 10.0),
];

/// Wraithguard: what the scene's script interpreter (`ui/src/73_wg_scripts.js`) starts from:
/// for the object ids asked about, the script each runs (`objects: {id: script}`); those
/// scripts' and the start scripts' source (`scripts: {lowercased id: {id, text}}`); the start
/// scripts (`start`); every global variable (`globals: [{name, kind, value}]`); and the actors
/// and containers among the ids (`actors: {id: {tag, items: [[item, count]], stats}}`).
/* Wraithguard: as bytes (`WGTB`, Static 2026-11-17: JSON only where it is needed; the scene's
   scripts whole): `objects` `ss` (object id, its script), `scripts` `sss` (name, id, text - the
   scripts of those objects and the start scripts), `start` `s`, `globals` `ssd` (name, kind,
   value), `actors` `ssu` (id, NPC_ / CREA / CONT, has stats 0/1), with
   `actor_items` `usi` (its row, item, count) and `actor_stats` `ui` (its row, a stat, in
   order), and for the Preview's walk (77_wg_ai.js `speeds`, cs-ghidra/archive/r16.md 2 and 4): `races`
   `sdd` (the race, its RADT weight male and female - only the races these NPCs are, once each),
   `actor_race` `uuu` (an NPC's row, its row in `races`, 1 for a woman) and `item_weights` `sd`
   (an item the NPCs and creatures carry, its weight; a weightless one is left out),
   `actor_boots` `uu` (an NPC's row, the weight class of the boots it ends up wearing by the
   game's auto-equip pass: 1 Light, 2 Medium, 3 Heavy; none without boots; cs-ghidra/archive/r27.md 2),
   `actor_flies` `u` (the rows of the creatures with the Flies flag; cs-ghidra/archive/r16.md), `actor_bipeds` `u` (the
   rows of the creatures with the Biped flag, who open swinging doors; cs-ghidra/archive/r67_teleports.md 3), `actor_respawns` `u`
   (the containers, NPCs and creatures with the Respawns flag), `actor_organic` `u` (the containers with the Organic
   flag, which the Lock spell leaves alone; cs-ghidra/archive/r69_open_rows.md), `statics` `s` (the ids asked about that are
   statics; PlaceAtMe, cs-ghidra/archive/r72_guesses_and_rows.md 5), `actor_guard` `u`
   (the NPCs of class "guard") and `actor_consts` `uiiii` (row, Burden, Feather, change to
   Strength, Resist Magicka less Weakness to Magicka: an NPC's abilities, cs-ghidra/archive/r27.md 5, cs-ghidra/archive/r31.md). An actor's
   Strength is `actor_stats`' fifth. Read by `WgScripts.readScene` (73_wg_scripts.js). */
#[tauri::command(async)]
fn scene_scripts(ids: Vec<String>, state: State) -> Result<tauri::ipc::Response, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let mut objects: Vec<(String, &String)> = Vec::new();
    let mut statics: Vec<String> = Vec::new();
    let mut want: std::collections::BTreeSet<String> = w.start_scripts.iter().map(|s| s.to_ascii_lowercase()).collect();
    // The actors and containers among them: their type, what they carry, their health,
    // magicka and fatigue (the scripts' GetItemCount, GetHealth, AI and combat).
    let mut actors: Vec<SceneActor> = Vec::new();
    let mut seen = std::collections::HashSet::new();
    // `<id>?roll=<item>*<count>|...`: an actor as it is with what its leveled lists gave (Play, 95_wg_play_spawn.js), a
    // row of its own under that name.
    let rolls: Vec<(String, String, Vec<(String, i32)>)> = ids
        .iter()
        .map(|id| id.to_ascii_lowercase())
        .collect::<std::collections::BTreeSet<_>>()
        .into_iter()
        .filter_map(|name| {
            let (id, roll) = name.split_once("?roll=")?;
            let had = w.inventories.get(id)?;
            let items = viewcore::npc::rolled_items(&w.npc, had.iter().map(|(i, n)| (i.as_str(), *n)), &viewcore::npc::read_roll(roll));
            Some((id.to_string(), name.clone(), items))
        })
        .collect();
    for id in ids {
        let k = id.to_ascii_lowercase();
        if k.contains("?roll=") || !seen.insert(k.clone()) {
            continue;
        }
        if let Some(sc) = w.object_scripts.get(&k) {
            want.insert(sc.clone());
            objects.push((k.clone(), sc));
        }
        let tag = w.records.placed_type(&k);
        if tag.as_ref() == Some(b"STAT") {
            statics.push(k.clone());
        }
        if let Some(t @ (b"NPC_" | b"CREA" | b"CONT")) = tag.as_ref() {
            let items = w.inventories.get(&k).map(|v| v.as_slice()).unwrap_or(&[]);
            actors.push((k.clone(), String::from_utf8_lossy(t).into_owned(), w.actor_stats.get(&k), items));
        }
    }
    // The rolled ones after them: looked up by their record's id, sent under their own name.
    let plain = actors.len();
    for (id, _, items) in &rolls {
        if let Some(t @ (b"NPC_" | b"CREA")) = w.records.placed_type(id).as_ref() {
            actors.push((id.clone(), String::from_utf8_lossy(t).into_owned(), w.actor_stats.get(id), items));
        }
    }
    let rolled: Vec<&String> = rolls.iter().filter(|(id, _, _)| matches!(w.records.placed_type(id).as_ref(), Some(b"NPC_" | b"CREA"))).map(|r| &r.1).collect();
    let scripts: Vec<(&String, &(String, String))> = want.iter().filter_map(|k| w.script_texts.get(k).map(|s| (k, s))).collect();
    let mut tb = Tables::new();
    tb.table("objects", "ss", objects.len());
    for (k, s) in &objects {
        tb.s(k).s(s);
    }
    // The statics among them: what PlaceAtMe's test for something in the way counts (73_wg_scripts.js `isStaticObj`).
    tb.table("statics", "s", statics.len());
    for k in &statics {
        tb.s(k);
    }
    tb.table("scripts", "sss", scripts.len());
    for (k, (id, text)) in &scripts {
        tb.s(k).s(id).s(text);
    }
    tb.table("start", "s", w.start_scripts.len());
    for s in &w.start_scripts {
        tb.s(s);
    }
    tb.table("globals", "ssd", w.globals.len());
    for (name, kind, value) in w.globals.values() {
        // The f32's own value, widened (as serde_json wrote it).
        tb.s(name).s(&kind.to_string()).d(*value as f64);
    }
    tb.table("actors", "ssu", actors.len());
    for (row, (k, tag, stats, _)) in actors.iter().enumerate() {
        let name = if row < plain { k } else { rolled[row - plain] };
        tb.s(name).s(tag).u(stats.is_some() as u64);
    }
    tb.table("actor_items", "usi", actors.iter().map(|a| a.3.len()).sum());
    for (row, (_, _, _, items)) in actors.iter().enumerate() {
        for (item, n) in items.iter() {
            tb.u(row as u64).s(item).i(*n as i64);
        }
    }
    tb.table("actor_stats", "ui", actors.iter().map(|a| a.2.map(|s| s.len()).unwrap_or(0)).sum());
    for (row, (_, _, stats, _)) in actors.iter().enumerate() {
        for v in stats.iter().flat_map(|s| s.iter()) {
            tb.u(row as u64).i(*v as i64);
        }
    }
    actor_body_tables(&w, &actors, &mut tb);
    // The ids asked about that are items, with no actor: what Play's player carries (95_wg_play_fight.js).
    let mut asked: Vec<String> = seen.iter().cloned().collect();
    asked.sort();
    actor_fight_tables(&w, &actors, &asked, &mut tb);
    item_tables(&w, &asked, &mut tb);
    actor_magic_tables(&w, &actors, &mut tb);
    /* Wraithguard: the AI ratings, `actor_rates` `uuuuu` (row; hello, fight, flee, alarm), for
       the Preview's AI (77_wg_ai.js): an auto-calculated NPC has them too. */
    let rated: Vec<(usize, &[u8; 4])> = actors.iter().enumerate().filter_map(|(i, a)| w.ai_rates.get(&a.0).map(|r| (i, r))).collect();
    tb.table("actor_rates", "uuuuu", rated.len());
    for (row, r) in &rated {
        tb.u(*row as u64).u(r[0] as u64).u(r[1] as u64).u(r[2] as u64).u(r[3] as u64);
    }
    /* Wraithguard: each actor's own AI packages, in order, `actor_packages` `uss` (row; kind;
       args as MWScript's Ai* take them, `|` between, the Reset flag last), started when the Scripts run. */
    let packs: Vec<(usize, &(String, String))> =
        actors.iter().enumerate().flat_map(|(i, a)| w.ai_packages.get(&a.0).into_iter().flatten().map(move |p| (i, p))).collect();
    tb.table("actor_packages", "uss", packs.len());
    for (row, (kind, args)) in &packs {
        tb.u(*row as u64).s(kind).s(args);
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// The armor slots' shares of an actor's armor rating (cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md 3): by `Worn::armor`'s index, helmet,
/// cuirass, the pauldrons, greaves, boots, the gauntlets (a bracer in its gauntlet's), shield.
const ARMOR_SHARE: [f32; 9] = [0.1, 0.3, 0.1, 0.1, 0.1, 0.1, 0.05, 0.05, 0.1];

/// An NPC's armor rating as the game works it out (cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md 3: the total, not the slot hit): each slot's share of
/// what is worn there (its rating against the NPC's skill for its weight class, as the auto-equip pass rates it, at full
/// condition) or, bare, of Unarmored squared x fUnarmoredBase1 x fUnarmoredBase2.
fn armor_rating(rules: &EquipRules, worn: &Worn, skills: &[u8; 27]) -> f32 {
    let u = skills[17] as f32;
    let bare = u * u * rules.unarmored[0] * rules.unarmored[1];
    worn.armor.iter().zip(ARMOR_SHARE).map(|(a, w)| w * a.map_or(bare, |a| a.0)).sum()
}

/// `scene_scripts`' tables for the Preview's fights (cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md; `80_wg_combat.js`):
/// - `actor_fight` `uuui` + 8 `i` + 6 `i` + `i`: row, a creature (1), uses weapons and a shield (a creature's FLAG 0x4), its
///   combat skill (a creature's), the eight attributes, a creature's three attacks (least, most), and its type (2 Undead;
///   -1 for an NPC);
/// - `actor_skills` `u` + 27 `u`: an NPC's row and its skills (an auto-calculated NPC's worked out by `World`);
/// - `actor_gear` `usdusi`: an NPC's row, the weapon the auto-equip pass gives it (empty for none), its armor rating,
///   whether it wears a shield, its ammunition (empty for none; a thrown weapon its own) and how many it carries;
/// - `weapons` `suuuuuuudddiuu`: each weapon and ammunition worn: id, type, chop, slash and thrust (least, most), speed,
///   reach, weight, condition at its best, 1 when it is enchanted, 1 when its WPDT flag ignores normal weapon resistance
///   (either passes Resist Normal Weapons over: cs-ghidra/archive/r40_combat.md 1.5, r126_blow_against_play.md 1);
/// - `actor_armor` `uudiis`: an NPC's row, a slot (`ARMOR_SHARE`'s index), the piece's rating against its skill at full
///   condition, its condition at its best (wear, r39.md 4), and the skill its weight class is rated by (21 Light,
///   2 Medium, 3 Heavy, -1 for none: the sound it makes when struck, r55), and its id (Lua's `getEquipment`);
/// - `actor_spells` `us`: an actor's row and a spell it can cast (an NPC's and a creature's own; spells and powers);
/// - `spells` `siii` and `spell_all` `siiiiiiii`: each of those spells' type, cost and flags, and every effect of it (id,
///   attribute, range, area, duration, least, most, skill: Absorb Skill's, cs-ghidra/archive/r40_combat.md 5);
/// - `item_ench` `ss`, `ench_defs` `siii`, `ench_all` `siiiiiiii`, `ench_bolts` `siiiiis`: the enchantments that cast of
///   those weapons and of the items among the ids asked about (`enchant_tables`);
/// - `mgef_info` `iiidd`: each effect those spells and enchantments have: id, school, flags, base cost, bolt speed (r39.md 3).
fn actor_fight_tables(w: &World, actors: &[SceneActor], asked: &[String], tb: &mut Tables) {
    let rows: Vec<(usize, &viewcore::world::FightDef)> = actors.iter().enumerate().filter_map(|(i, a)| w.actor_fight.get(&a.0).map(|f| (i, f))).collect();
    tb.table("actor_fight", "uuuiiiiiiiiiiiiiiii", rows.len());
    for (row, f) in &rows {
        tb.u(*row as u64).u(f.creature as u64).u(f.weapon_shield as u64).i(f.combat as i64);
        for a in f.attrs {
            tb.i(a as i64);
        }
        for [lo, hi] in f.attacks {
            tb.i(lo as i64).i(hi as i64);
        }
        // The creature's type (2 Undead: 93_wg_magic.js `mindTakes`, Turn Undead), -1 for an NPC.
        tb.i(f.kind as i64);
    }
    let skilled: Vec<(usize, &[u8; 27])> = rows.iter().filter_map(|(i, f)| f.skills.as_ref().map(|s| (*i, s))).collect();
    tb.table("actor_skills", &format!("u{}", "u".repeat(27)), skilled.len());
    for (row, sk) in &skilled {
        tb.u(*row as u64);
        for v in sk.iter() {
            tb.u(*v as u64);
        }
    }
    let rules = EquipRules::new(w);
    let mut gear: Vec<(usize, String, f32, bool, String, i32)> = Vec::new();
    for (row, a) in actors.iter().enumerate() {
        if a.1 != "NPC_" {
            continue;
        }
        let Some(npc) = w.npc.npcs.get(&a.0) else { continue };
        let Some(skills) = npc.skills.as_ref() else { continue };
        let Some(worn) = auto_equip(w, &rules, npc, a.3) else { continue };
        let ammo = worn.ammo.unwrap_or("").to_ascii_lowercase();
        let count: i32 = a.3.iter().filter(|(i, _)| !ammo.is_empty() && i.eq_ignore_ascii_case(&ammo)).map(|(_, n)| n.abs()).sum();
        gear.push((row, worn.weapon.unwrap_or("").to_ascii_lowercase(), armor_rating(&rules, &worn, skills), worn.armor[8].is_some(), ammo, count));
    }
    tb.table("actor_gear", "usdusi", gear.len());
    for (row, weapon, ar, shield, ammo, count) in &gear {
        tb.u(*row as u64).s(weapon).d(*ar as f64).u(*shield as u64).s(ammo).i(*count as i64);
    }
    let mut ids: Vec<&String> = gear.iter().flat_map(|g| [&g.1, &g.4]).filter(|x| !x.is_empty()).collect();
    // The Bound weapons' (120-125) too: an actor's Bound effect equips one (93_wg_magic.js).
    let bound: Vec<String> = magic_ids(w).into_iter().filter(|(e, _)| (120..=125).contains(e)).map(|(_, id)| id).collect();
    ids.extend(bound.iter());
    ids.extend(asked.iter().filter(|id| w.npc.wear.get(*id).is_some_and(|d| d.weapon)));
    ids.sort();
    ids.dedup();
    let defs: Vec<(&String, &viewcore::npc::WearDef)> = ids.into_iter().filter_map(|id| w.npc.wear.get(id).map(|d| (id, d))).collect();
    let ench = cast_enchants(w, &defs, asked);
    tb.table("weapons", "suuuuuuudddiuu", defs.len());
    for (id, d) in &defs {
        tb.s(id).u(d.kind as u64);
        for v in d.attack {
            tb.u(v as u64);
        }
        tb.d(d.speed as f64).d(d.reach as f64).d(w.item_weights.get(*id).copied().unwrap_or(0.0) as f64).i(d.health as i64).u(u64::from(!d.enchant.is_empty())).u(u64::from(d.ignores_resist));
    }
    // Each worn armor piece: its rating at full condition and its best condition (wear and its rating by condition).
    let mut pieces: Vec<(usize, usize, f32, i32, i32, String)> = Vec::new();
    for (row, a) in actors.iter().enumerate() {
        if a.1 != "NPC_" {
            continue;
        }
        let Some(npc) = w.npc.npcs.get(&a.0) else { continue };
        if npc.skills.is_none() {
            continue;
        }
        let Some(worn) = auto_equip(w, &rules, npc, a.3) else { continue };
        for (slot, piece) in worn.armor.iter().enumerate() {
            if let Some((rating, id)) = piece {
                let id = id.to_ascii_lowercase();
                let weight = w.item_weights.get(&id).copied().unwrap_or(0.0);
                let (health, skill) = w.npc.wear.get(&id).map_or((0, -1), |d| (d.health, rules.skill(d.kind, weight)));
                pieces.push((row, slot, *rating, health, skill, id));
            }
        }
    }
    tb.table("actor_armor", "uudiis", pieces.len());
    for (row, slot, rating, health, skill, id) in &pieces {
        tb.u(*row as u64).u(*slot as u64).d(*rating as f64).i(*health as i64).i(*skill as i64).s(id);
    }
    // What each can cast (r39.md 3): its race's, then an NPC's own spells; a creature's; spells (0) and powers (5).
    let mut cast: Vec<(usize, String)> = Vec::new();
    for (row, a) in actors.iter().enumerate() {
        let list: Vec<&String> = match a.1.as_str() {
            "NPC_" => w
                .npc
                .npcs
                .get(&a.0)
                .map(|n| w.npc.races.get(&n.race.to_ascii_lowercase()).into_iter().flat_map(|r| r.spells.iter()).chain(n.spells.iter()).collect())
                .unwrap_or_default(),
            "CREA" => w.npc.creature_spells.get(&a.0).map(|v| v.iter().collect()).unwrap_or_default(),
            _ => Vec::new(),
        };
        for k in list {
            let k = k.to_ascii_lowercase();
            if w.npc.spells.get(&k).is_some_and(|d| matches!(d.kind, 0 | 5)) && !cast.iter().any(|c| c.0 == row && c.1 == k) {
                cast.push((row, k));
            }
        }
    }
    tb.table("actor_spells", "us", cast.len());
    for (row, k) in &cast {
        tb.u(*row as u64).s(k);
    }
    let mut ks: Vec<&String> = cast.iter().map(|c| &c.1).collect();
    // The spells among the ids asked about: the ones Play's player knows (95_wg_play_fight.js).
    ks.extend(asked.iter().filter(|k| w.npc.spells.get(*k).is_some_and(|d| matches!(d.kind, 0 | 5))));
    ks.sort();
    ks.dedup();
    let mut fx: Vec<i32> = Vec::new();
    let defs: Vec<(&String, &viewcore::npc::SpellDef)> = ks.into_iter().filter_map(|k| w.npc.spells.get(k).map(|d| (k, d))).collect();
    tb.table("spells", "siii", defs.len());
    for (k, d) in &defs {
        tb.s(k).i(d.kind as i64).i(d.cost as i64).i(d.flags as i64);
    }
    let n: usize = defs.iter().map(|(_, d)| d.effects.len()).sum();
    fx.extend(enchant_tables(w, &ench, tb));
    tb.table("spell_all", "siiiiiiii", n);
    for (k, d) in &defs {
        for [id, skill, attr, range, area, dur, lo, hi] in &d.effects {
            tb.s(k).i(*id as i64).i(*attr as i64).i(*range as i64).i(*area as i64).i(*dur as i64).i(*lo as i64).i(*hi as i64).i(*skill as i64);
            fx.push(*id);
        }
    }
    fx.sort();
    fx.dedup();
    let known: Vec<(i32, &viewcore::npc::Bolt)> = fx.iter().filter_map(|e| w.npc.mgef.get(e).map(|b| (*e, b))).collect();
    tb.table("mgef_info", "iiidd", known.len());
    for (e, b) in &known {
        tb.i(*e as i64).i(b.school as i64).i(b.flags as i64).d(b.base_cost as f64).d(b.speed as f64);
    }
}

/// The GMSTs that name what a Summon or a Bound effect brings (cs-ghidra/archive/r45_magic.md 2: GMST 1457-1490), by effect id.
/// Bound Gloves (131) gives both gauntlets.
const MAGIC_GMSTS: [(u32, &str); 34] = [
    (102, "sMagicScampID"),
    (103, "sMagicClannfearID"),
    (104, "sMagicDaedrothID"),
    (105, "sMagicDremoraID"),
    (106, "sMagicAncestralGhostID"),
    (107, "sMagicSkeletalMinionID"),
    (108, "sMagicLeastBonewalkerID"),
    (109, "sMagicGreaterBonewalkerID"),
    (110, "sMagicBonelordID"),
    (111, "sMagicWingedTwilightID"),
    (112, "sMagicHungerID"),
    (113, "sMagicGoldenSaintID"),
    (114, "sMagicFlameAtronachID"),
    (115, "sMagicFrostAtronachID"),
    (116, "sMagicStormAtronachID"),
    (134, "sMagicCenturionSphereID"),
    (137, "sMagicFabricantID"),
    (138, "sMagicCreature01ID"),
    (139, "sMagicCreature02ID"),
    (140, "sMagicCreature03ID"),
    (141, "sMagicCreature04ID"),
    (142, "sMagicCreature05ID"),
    (120, "sMagicBoundDaggerID"),
    (121, "sMagicBoundLongswordID"),
    (122, "sMagicBoundMaceID"),
    (123, "sMagicBoundBattleAxeID"),
    (124, "sMagicBoundSpearID"),
    (125, "sMagicBoundLongbowID"),
    (127, "sMagicBoundCuirassID"),
    (128, "sMagicBoundHelmID"),
    (129, "sMagicBoundBootsID"),
    (130, "sMagicBoundShieldID"),
    (131, "sMagicBoundLeftGauntletID"),
    (131, "sMagicBoundRightGauntletID"),
];

/// Each Summon and Bound effect's record id (lowercased), as the load order's GMSTs name it; one the load order
/// lacks or leaves empty is left out.
fn magic_ids(w: &World) -> Vec<(u32, String)> {
    MAGIC_GMSTS
        .iter()
        .filter_map(|(e, k)| w.gmst_text.get(&k.to_ascii_lowercase()).map(|v| (*e, v.trim().to_ascii_lowercase())))
        .filter(|(_, v)| !v.is_empty())
        .collect()
}

/// `scene_scripts`' tables for the Preview's magic effects (`93_wg_magic.js`, cs-ghidra/archive/r45_magic.md 2, 3):
/// - `magic_ids` `us`: an effect id and the record its GMST names (`MAGIC_GMSTS`): the creature a Summon brings, the
///   item a Bound effect gives;
/// - `actor_beast` `u`: the NPC rows whose race is a beast race (Bound Helm and Bound Boots are refused them);
/// - `actor_afflictions` `usuu`: an actor's row, a blight (2), common disease (3) or curse (4) in its own spell list
///   (an NPC's or a creature's), that type, and 1 when it has a Corprus effect (132; Cure Blight Disease spares it);
/// - `potions` `si` and `potion_all` `siiiiiiii`: each potion (ALCH) an actor carries, its value, and every effect of it
///   (id, attribute, range, area, duration, least, most, skill), as `spells` and `spell_all` (what the AI drinks in a fight:
///   cs-ghidra/archive/r40_combat.md 2.6).
fn actor_magic_tables(w: &World, actors: &[SceneActor], tb: &mut Tables) {
    let ids = magic_ids(w);
    tb.table("magic_ids", "us", ids.len());
    for (e, id) in &ids {
        tb.u(*e as u64).s(id);
    }
    let beast: Vec<usize> = actors
        .iter()
        .enumerate()
        .filter(|(_, a)| a.1 == "NPC_")
        .filter(|(_, a)| w.npc.npcs.get(&a.0).and_then(|n| w.npc.races.get(&n.race.to_ascii_lowercase())).is_some_and(|r| r.beast))
        .map(|(row, _)| row)
        .collect();
    tb.table("actor_beast", "u", beast.len());
    for row in &beast {
        tb.u(*row as u64);
    }
    let mut ill: Vec<(usize, String, i32, bool)> = Vec::new();
    for (row, a) in actors.iter().enumerate() {
        let list: Vec<&String> = match a.1.as_str() {
            "NPC_" => w.npc.npcs.get(&a.0).map(|n| n.spells.iter().collect()).unwrap_or_default(),
            "CREA" => w.npc.creature_spells.get(&a.0).map(|v| v.iter().collect()).unwrap_or_default(),
            _ => Vec::new(),
        };
        for k in list {
            let k = k.to_ascii_lowercase();
            if let Some(d) = w.npc.spells.get(&k).filter(|d| matches!(d.kind, 2..=4)) {
                if !ill.iter().any(|x| x.0 == row && x.1 == k) {
                    let corprus = d.effects.iter().any(|e| e[0] == 132);
                    ill.push((row, k, d.kind, corprus));
                }
            }
        }
    }
    tb.table("actor_afflictions", "usuu", ill.len());
    for (row, k, kind, corprus) in &ill {
        tb.u(*row as u64).s(k).u(*kind as u64).u(*corprus as u64);
    }
    let mut carried: Vec<String> = actors.iter().filter(|a| a.1 != "CONT").flat_map(|a| a.3.iter().map(|(item, _)| item.to_ascii_lowercase())).collect();
    carried.sort();
    carried.dedup();
    let potions: Vec<(&String, &viewcore::npc::PotionDef)> = carried.iter().filter_map(|k| w.npc.potions.get(k).map(|d| (k, d))).collect();
    tb.table("potions", "si", potions.len());
    for (k, d) in &potions {
        tb.s(k).i(d.value as i64);
    }
    tb.table("potion_all", "siiiiiiii", potions.iter().map(|(_, d)| d.effects.len()).sum());
    for (k, d) in &potions {
        for [id, skill, attr, range, area, dur, lo, hi] in &d.effects {
            tb.s(k).i(*id as i64).i(*attr as i64).i(*range as i64).i(*area as i64).i(*dur as i64).i(*lo as i64).i(*hi as i64).i(*skill as i64);
        }
    }
}

/// The items with an enchantment that casts (once, on strike, when used), and which: the weapons and ammunition worn, and
/// any thing among the ids asked about, a scroll too.
fn cast_enchants<'a>(w: &'a World, weapons: &[(&'a String, &viewcore::npc::WearDef)], asked: &'a [String]) -> Vec<(&'a String, String)> {
    let mut ids: Vec<&String> = weapons.iter().map(|d| d.0).chain(asked).collect();
    ids.sort();
    ids.dedup();
    let of = |id: &String| w.npc.wear.get(id).map(|d| d.enchant.as_str()).or_else(|| w.npc.scrolls.get(id).map(String::as_str)).unwrap_or("").to_ascii_lowercase();
    ids.into_iter().map(|id| (id, of(id))).filter(|(_, e)| w.npc.castable.get(e).is_some_and(Option::is_some)).collect()
}

/// `item_ench` `ss` (an item, its enchantment), `ench_defs` `siii` (an enchantment, its type: 0 cast once, 1 on strike, 2
/// when used, its cost and its charge), `ench_all` (every effect, as `spell_all`) and `ench_bolts` (what a Target effect
/// flies as, as `spell_bolts`). The effects' ids, for `mgef_info`.
fn enchant_tables(w: &World, items: &[(&String, String)], tb: &mut Tables) -> Vec<i32> {
    tb.table("item_ench", "ss", items.len());
    for (id, e) in items {
        tb.s(id).s(e);
    }
    let keys: std::collections::BTreeSet<&String> = items.iter().map(|x| &x.1).collect();
    let defs: Vec<(&String, &viewcore::npc::CastDef)> = keys.into_iter().filter_map(|k| w.npc.castable.get(k)?.as_ref().map(|d| (k, d))).collect();
    tb.table("ench_defs", "siii", defs.len());
    for (k, d) in &defs {
        tb.s(k).i(i64::from(d.kind)).i(i64::from(d.cost)).i(i64::from(d.charge));
    }
    tb.table("ench_all", "siiiiiiii", defs.iter().map(|(_, d)| d.effects.len()).sum());
    for (k, d) in &defs {
        for [id, skill, attr, range, area, dur, lo, hi] in &d.effects {
            tb.s(k).i(i64::from(*id)).i(i64::from(*attr)).i(i64::from(*range)).i(i64::from(*area)).i(i64::from(*dur)).i(i64::from(*lo)).i(i64::from(*hi)).i(i64::from(*skill));
        }
    }
    let bolts: Vec<(&String, i32, Vec<i32>)> =
        defs.iter().filter_map(|(k, d)| d.effects.iter().find(|e| e[3] == 2).map(|e| (*k, e[0], d.effects.iter().map(|e| e[0]).collect()))).collect();
    tb.table("ench_bolts", "siiiiis", bolts.len());
    for (k, e, all) in &bolts {
        bolt_row(w, k, *e, all, tb);
    }
    defs.iter().flat_map(|(_, d)| d.effects.iter().map(|e| e[0])).collect()
}

/// A bolt's row (`spell_bolts`, `ench_bolts`): the id, its first Target effect, the speed in thousandths, the color and the
/// model. The speed is the average over all the effects (cs-ghidra/archive/r37.md 1); the look is the first Target effect's.
fn bolt_row(w: &World, k: &str, e: i32, all: &[i32], tb: &mut Tables) {
    let b = w.npc.mgef.get(&e).cloned().unwrap_or(viewcore::npc::Bolt { speed: 1.0, rgb: [255, 255, 255], model: String::new(), ..Default::default() });
    let milli = (viewcore::npc::bolt_speed(all, &w.npc.mgef) * 1000.0).round() as i64;
    tb.s(k).i(e as i64).i(milli).i(b.rgb[0] as i64).i(b.rgb[1] as i64).i(b.rgb[2] as i64).s(&b.model);
}

/// `scene_scripts`' tables for the items among the ids asked about (Play's player, who has no record of its own to
/// auto-equip from): `item_defs` `sdiiii`: id, weight, the armor slot (`ARMOR_SHARE`'s index, -1 for no armor), the skill its
/// weight class is rated by (21 Light, 2 Medium, 3 Heavy, -1 for none), its raw rating and its condition at its best;
/// `item_rules` `dd`: iBaseArmorSkill and fUnarmoredBase1 x fUnarmoredBase2.
fn item_tables(w: &World, asked: &[String], tb: &mut Tables) {
    let rules = EquipRules::new(w);
    let mut rows: Vec<(&String, f32, i32, i32, i32, i32)> = Vec::new();
    // The Bound armor (127-131) too: an actor's Bound effect puts it on (93_wg_magic.js `equip`).
    let bound: Vec<String> = magic_ids(w).into_iter().filter(|(e, _)| (127..=131).contains(e)).map(|(_, id)| id).filter(|id| !asked.contains(id)).collect();
    for id in asked.iter().chain(&bound) {
        let weight = w.item_weights.get(id).copied().unwrap_or(0.0);
        let d = w.npc.wear.get(id);
        if weight <= 0.0 && d.is_none() {
            continue;
        }
        let (mut slot, mut skill, mut rating, mut health) = (-1, -1, 0, 0);
        if let Some(d) = d {
            health = d.health;
            if d.armor {
                slot = match d.kind {
                    0..=8 => d.kind as i32,
                    9 | 10 => d.kind as i32 - 3,
                    _ => -1,
                };
                skill = rules.skill(d.kind, weight);
                rating = d.rank;
            }
        }
        rows.push((id, weight, slot, skill, rating, health));
    }
    tb.table("item_defs", "sdiiii", rows.len());
    for (id, weight, slot, skill, rating, health) in &rows {
        tb.s(id).d(*weight as f64).i(*slot as i64).i(*skill as i64).i(*rating as i64).i(*health as i64);
    }
    tb.table("item_rules", "dd", 1);
    tb.d(rules.base_skill as f64).d((rules.unarmored[0] * rules.unarmored[1]) as f64);
}

/// The actor rows as `scene_scripts` collects them: id, record type, stats, what it carries.
type SceneActor<'a> = (String, String, Option<&'a [i32; 10]>, &'a [(String, i32)]);

/// The game's numbers for the auto-equip pass (cs-ghidra/archive/r27.md 2), from the load order's GMSTs
/// with the game's defaults: the slots' weight limits, `iBaseArmorSkill` (30), `fUnarmoredBase1`
/// (0.1) and `fUnarmoredBase2` (0.065).
struct EquipRules {
    settings: editcore::columns::Settings,
    base_skill: f32,
    unarmored: [f32; 2],
}

/// An armor's slot name by its type (AODT's first word), for the weight limits.
const ARMOR_SLOT_NAMES: [&str; 11] =
    ["Helmet", "Cuirass", "LeftPauldron", "RightPauldron", "Greaves", "Boots", "LeftGauntlet", "RightGauntlet", "Shield", "LeftBracer", "RightBracer"];

impl EquipRules {
    fn new(w: &World) -> Self {
        let mut settings = editcore::columns::settings_from(std::iter::empty());
        for (name, _) in editcore::columns::DEFAULTS.iter() {
            if let Some(v) = w.gmst.get(&name.to_ascii_lowercase()) {
                settings.insert(name.to_string(), *v as f64);
            }
        }
        let g = |name: &str, default: f32| w.gmst.get(&name.to_ascii_lowercase()).copied().unwrap_or(default);
        EquipRules { settings, base_skill: g("iBaseArmorSkill", 30.0), unarmored: [g("fUnarmoredBase1", 0.1), g("fUnarmoredBase2", 0.065)] }
    }

    /// The weight class of an armor of this type and weight: 1 Light, 2 Medium, 3 Heavy (by
    /// editcore's `weight_class`), or 0 for a weightless piece or a type with no slot.
    fn class(&self, kind: u32, weight: f32) -> u8 {
        let Some(slot) = ARMOR_SLOT_NAMES.get(kind as usize) else { return 0 };
        if weight <= 0.0 {
            return 0;
        }
        match editcore::columns::weight_class(slot, weight as f64, &self.settings).as_str() {
            "Light" => 1,
            "Medium" => 2,
            "Heavy" => 3,
            _ => 0,
        }
    }

    /// The skill that class is rated by: 21 Light, 2 Medium, 3 Heavy, -1 for none.
    fn skill(&self, kind: u32, weight: f32) -> i32 {
        match self.class(kind, weight) {
            1 => 21,
            2 => 2,
            3 => 3,
            _ => -1,
        }
    }

    /// An armor piece's rating for an NPC with these skills: its armor rating times the NPC's
    /// skill for its weight class (Light Armor 21, Medium 2, Heavy 3) over `iBaseArmorSkill`;
    /// a weightless piece keeps its raw rating (`ComputeArmorPieceRatingAlt`, 0x4a0fd0).
    fn rating(&self, kind: u32, weight: f32, raw: i32, skills: &[u8; 27]) -> f32 {
        let skill = match self.class(kind, weight) {
            1 => skills[21],
            2 => skills[2],
            3 => skills[3],
            _ => return raw as f32,
        };
        raw as f32 * skill as f32 / self.base_skill
    }
}

/// The weight class of an armor worn in the Boots slot (1 Light, 2 Medium, 3 Heavy, by
/// editcore's `weight_class` with the load order's iBootsWeight, fLightMaxMod and fMedMaxMod),
/// or 0 for anything else. cs-ghidra/archive/r16.md: the game picks the foot sounds by the boots' class.
fn boots_class(w: &World, rules: &EquipRules, item: &str) -> u8 {
    const BOOTS: u32 = 5;
    match w.npc.wear.get(item) {
        Some(d) if d.armor && d.kind == BOOTS => rules.class(BOOTS, w.item_weights.get(item).copied().unwrap_or(0.0)),
        _ => 0,
    }
}

/// What the auto-equip pass leaves on an NPC: each armor slot's `(rating, item id)` (by type
/// 0 to 8; a bracer is in its gauntlet's slot) and each clothing type's `(value, item id)`.
#[derive(Default)]
struct Worn<'a> {
    armor: [Option<(f32, &'a str)>; 9],
    cloth: [Option<(i32, &'a str)>; 10],
    /// The second ring (the first is `cloth[8]`): the game wears two (cs-ghidra/archive/r37.md 3).
    ring2: Option<(i32, &'a str)>,
    /// The weapon the pass equips (cs-ghidra/archive/r37.md 3), if any.
    weapon: Option<&'a str>,
    /// Its ammunition (r39.md 2): for a bow the arrows, for a crossbow the bolts, of the highest chop maximum; a thrown
    /// weapon is its own.
    ammo: Option<&'a str>,
}

/// The six weapon skills the auto-equip tries in turn, in the exe's order (cs-ghidra/archive/r37.md 3): Long Blade, Axe, Spear, Short Blade,
/// Marksman, Blunt Weapon (skill numbers).
const WEAPON_SKILLS: [usize; 6] = [5, 6, 7, 22, 23, 4];

/// The skill a weapon type uses (WPDT's type): short blade 0; long blade 1, 2; blunt 3 to 5; spear 6; axe 7, 8; bow,
/// crossbow and thrown 9 to 11 Marksman. Arrows and bolts (12, 13): none.
fn weapon_skill(kind: u32) -> Option<usize> {
    Some(match kind {
        0 => 22,
        1 | 2 => 5,
        3..=5 => 4,
        6 => 7,
        7 | 8 => 6,
        9..=11 => 23,
        _ => return None,
    })
}

/// The game's auto-equip pass (FUN_004d9a20, cs-ghidra/archive/r27.md 2): the NPC's inventory in order,
/// equipping as it goes.
/// - Armor: rating (see `EquipRules::rating`) strictly greater than the same-slot armor worn
///   (0 for none) and greater than Unarmored squared x fUnarmoredBase1 x fUnarmoredBase2.
///   A tie keeps the first.
/// - Clothing competes only within its slot, by value, strictly greater.
/// - Boots and shoes unequip each other, as do a gauntlet and the glove on its hand.
/// - A beast race skips armor with a Head part (0) or a foot part (15, 16) and clothing with a foot part; a piece that
///   lists no parts passes, and hair does not count (cs-ghidra/archive/r37.md 3).
/// - Two rings: a third replaces the first when it is worth more (cs-ghidra/archive/r37.md 3: medium).
/// - Then a weapon (cs-ghidra/archive/r37.md 3): of the six weapon skills, the NPC's highest unused one above 0 (a tie to the earlier in
///   `WEAPON_SKILLS`), and of its weapons of that skill the one with the highest attack maximum (a tie to the later in
///   the inventory); none of that skill, the next skill. A weapon in both hands, a bow or a crossbow takes the shield
///   off. Lights are not this pass's.
///
/// `None` for an NPC with no skills: an auto-calculated one without its race or class record (the others' are worked
/// out by `World`).
fn auto_equip<'a>(w: &'a World, rules: &EquipRules, npc: &'a viewcore::npc::NpcDef, items: &'a [(String, i32)]) -> Option<Worn<'a>> {
    let skills = npc.skills.as_ref()?;
    let beast = w.npc.races.get(&npc.race.to_ascii_lowercase()).map(|r| r.beast).unwrap_or(false);
    let unarmored = skills[17] as f32;
    let floor = unarmored * unarmored * rules.unarmored[0] * rules.unarmored[1];
    let mut worn = Worn::default();
    let has = |d: &viewcore::npc::WearDef, refs: &[u8]| d.parts.iter().any(|p| refs.contains(&p.0));
    for (item, count) in items {
        if *count == 0 {
            continue;
        }
        let Some(item) = viewcore::npc::level_item(&w.npc, item, npc.level) else { continue };
        let Some(d) = w.npc.wear.get(&item.to_ascii_lowercase()) else { continue };
        if d.armor {
            let slot = match d.kind {
                0..=8 => d.kind as usize,
                9 | 10 => d.kind as usize - 3,
                _ => continue,
            };
            // Part references: 0 head; 15 and 16 the feet (hair does not count, a piece with no parts passes).
            if beast && has(d, &[0, 15, 16]) {
                continue;
            }
            let weight = w.item_weights.get(&item.to_ascii_lowercase()).copied().unwrap_or(0.0);
            let rating = rules.rating(d.kind, weight, d.rank, skills);
            if rating > worn.armor[slot].map(|a| a.0).unwrap_or(0.0) && rating > floor {
                worn.armor[slot] = Some((rating, item));
                match slot {
                    5 => worn.cloth[1] = None, // the boots take off the shoes
                    6 => worn.cloth[6] = None, // a left gauntlet, the left glove
                    7 => worn.cloth[5] = None,
                    _ => {}
                }
            }
        } else if d.clothing && d.kind <= 9 {
            let kind = d.kind as usize;
            if beast && has(d, &[15, 16]) {
                continue;
            }
            // A second ring goes on beside the first; a third replaces the first when it is worth more.
            if kind == 8 && worn.cloth[8].is_some() && worn.ring2.is_none() {
                worn.ring2 = Some((d.rank, item));
                continue;
            }
            if worn.cloth[kind].map(|v| d.rank > v.0).unwrap_or(true) {
                worn.cloth[kind] = Some((d.rank, item));
                match kind {
                    1 => worn.armor[5] = None, // the shoes take off the boots
                    6 => worn.armor[6] = None,
                    5 => worn.armor[7] = None,
                    _ => {}
                }
            }
        }
    }
    // The weapon.
    let mut tried: Vec<usize> = Vec::new();
    for _ in 0..WEAPON_SKILLS.len() {
        // The highest unused weapon skill above 0; a tie to the earlier in the exe's order.
        let mut pick: Option<usize> = None;
        for &k in &WEAPON_SKILLS {
            if !tried.contains(&k) && skills[k] > 0 && pick.is_none_or(|p| skills[k] > skills[p]) {
                pick = Some(k);
            }
        }
        let Some(skill) = pick else { break };
        tried.push(skill);
        let mut best: Option<(u8, &str)> = None;
        for (item, count) in items {
            if *count == 0 {
                continue;
            }
            let Some(item) = viewcore::npc::level_item(&w.npc, item, npc.level) else { continue };
            let Some(d) = w.npc.wear.get(&item.to_ascii_lowercase()).filter(|d| d.weapon) else { continue };
            if weapon_skill(d.kind) == Some(skill) && best.is_none_or(|b| d.attack_max() >= b.0) {
                best = Some((d.attack_max(), item));
            }
        }
        if let Some((_, item)) = best {
            worn.weapon = Some(item);
            // The ammunition for a bow (arrows, 12) or a crossbow (bolts, 13): the stack with the highest chop maximum
            // (0x49b570, r39.md 2); a thrown weapon (11) is its own.
            let kind = w.npc.wear.get(&item.to_ascii_lowercase()).map(|d| d.kind);
            worn.ammo = match kind {
                Some(11) => Some(item),
                Some(k @ (9 | 10)) => {
                    let want = if k == 9 { 12 } else { 13 };
                    let mut best: Option<(u8, &str)> = None;
                    for (a, count) in items {
                        if *count == 0 {
                            continue;
                        }
                        let Some(a) = viewcore::npc::level_item(&w.npc, a, npc.level) else { continue };
                        if let Some(d) = w.npc.wear.get(&a.to_ascii_lowercase()).filter(|d| d.weapon && d.kind == want) {
                            if best.is_none_or(|b| d.attack[1] > b.0) {
                                best = Some((d.attack[1], a));
                            }
                        }
                    }
                    best.map(|b| b.1)
                }
                _ => None,
            };
            if w.npc.wear.get(&item.to_ascii_lowercase()).is_some_and(|d| d.two_handed()) {
                worn.armor[8] = None; // the shield
            }
            break;
        }
    }
    Some(worn)
}

/// The boots class (0 bare or in shoes, 1 to 3) the auto-equip pass leaves an NPC in; `None` for
/// an NPC with no skills (the caller then takes the first boots).
fn equip_boots_class(w: &World, rules: &EquipRules, npc: &viewcore::npc::NpcDef, items: &[(String, i32)]) -> Option<u8> {
    let worn = auto_equip(w, rules, npc, items)?;
    Some(worn.armor[5].map(|(_, id)| boots_class(w, rules, &id.to_ascii_lowercase())).unwrap_or(0))
}

/// The constant effects of one ability: `(Burden, Feather, change to Strength)`, magnitudes at
/// the effect's low end. The change to Strength is Fortify Attribute less Drain Attribute on
/// attribute 0 (Strength).
fn effect_sums(effects: &[[i32; 4]]) -> (i32, i32, i32, i32) {
    let (mut burden, mut feather, mut strength, mut magicka) = (0, 0, 0, 0);
    for [id, attr, low, _] in effects {
        match (id, attr) {
            (7, _) => burden += low,
            (8, _) => feather += low,
            (79, 0) => strength += low,
            (17, 0) => strength -= low,
            (93, _) => magicka += low,
            (31, _) => magicka -= low,
            _ => {}
        }
    }
    (burden, feather, strength, magicka)
}

/// The resistance slots (cs-ghidra/archive/r40_combat.md 1.1) a Resist or Weakness effect adds to: 2 Magicka, 3 Fire, 4 Frost,
/// 5 Shock, 6 Common Disease, 7 Blight, 8 Corprus, 9 Poison, 10 Paralysis, 12 Normal Weapons; `+` for Resist, `-` for
/// Weakness. And the other effect slots of the same array whose effect the notes name (cs-ghidra/archive/r40_combat.md 1.1, cs-ghidra/archive/r10.md 3,
/// cs-ghidra/archive/r43_script.md 3: the scripts' Get/Set/Mod families): 0 Fortify Attack, 1 Sanctuary, 11 Chameleon, 17 Levitate (the
/// Flying slot), 18 Shield (ArmorBonus), 21 Blind, 22 Paralyze, 23 Invisibility. `None` for any other effect.
fn resist_slot(effect: i32) -> Option<(usize, i32)> {
    Some(match effect {
        117 => (0, 1),
        42 => (1, 1),
        40 => (11, 1),
        10 => (17, 1),
        3 => (18, 1),
        47 => (21, 1),
        45 => (22, 1),
        39 => (23, 1),
        93 => (2, 1),
        90 => (3, 1),
        91 => (4, 1),
        // The elemental shields resist their own element too (cs-ghidra/archive/r60_enchanted_items.md 5).
        4 => (3, 1),
        5 => (5, 1),
        6 => (4, 1),
        92 => (5, 1),
        94 => (6, 1),
        95 => (7, 1),
        96 => (8, 1),
        97 => (9, 1),
        99 => (10, 1),
        98 => (12, 1),
        31 => (2, -1),
        28 => (3, -1),
        29 => (4, -1),
        30 => (5, -1),
        32 => (6, -1),
        33 => (7, -1),
        34 => (8, -1),
        35 => (9, -1),
        36 => (12, -1),
        _ => return None,
    })
}

/// An actor's resistances from its constant effects, by slot (`resist_slot`, all 24): `.0` its abilities', blights',
/// diseases' and curses' (SPEL types 1-4: an NPC's own and its race's, a creature's own: always in force, never resisted;
/// cs-ghidra/archive/r40_combat.md 1.2), `.1` the constant-effect enchantments of what it wears (in force while it fights). Magnitudes are
/// the effects' low ends, as `constant_effects`. A spell with no whole record falls back to `abilities`' effects.
fn constant_resists<'s>(w: &World, spells: impl Iterator<Item = &'s String>, worn: &[&str]) -> ([i32; 24], [i32; 24]) {
    let (mut ab, mut en) = ([0; 24], [0; 24]);
    let add = |to: &mut [i32; 24], fx: &[[i32; 4]]| {
        for [id, _, low, _] in fx {
            if let Some((slot, sign)) = resist_slot(*id) {
                to[slot] += sign * low;
            }
        }
    };
    let mut seen = std::collections::HashSet::new();
    for spell in spells {
        let k = spell.to_ascii_lowercase();
        if seen.insert(k.clone()) {
            match w.npc.spells.get(&k) {
                Some(sp) if (1..=4).contains(&sp.kind) => {
                    let fx: Vec<[i32; 4]> = sp.effects.iter().map(|e| [e[0], e[2], e[6], e[7]]).collect();
                    add(&mut ab, &fx);
                }
                Some(_) => {}
                None => add(&mut ab, w.npc.abilities.get(&k).map(|v| v.as_slice()).unwrap_or(&[])),
            }
        }
    }
    for fx in worn_enchant_fx(w, worn) {
        let fx: Vec<[i32; 4]> = fx.iter().map(|e| [e[0], e[2], e[6], e[7]]).collect();
        add(&mut en, &fx);
    }
    (ab, en)
}

/// An actor's constant elemental shields (Fire 4, Lightning 5, Frost 6), which burn whoever hits it, and its Reflect (67) and
/// Spell Absorption (68): `(effect, magnitude (the low end), whether a worn enchantment gives it)`, its abilities' and
/// afflictions' first.
fn constant_shields<'s>(w: &World, spells: impl Iterator<Item = &'s String>, worn: &[&str]) -> Vec<(i32, i32, bool)> {
    let mut seen = std::collections::HashSet::new();
    let own = spells.map(|s| s.to_ascii_lowercase()).filter(|k| seen.insert(k.clone())).filter_map(|k| w.npc.spells.get(&k)).filter(|d| (1..=4).contains(&d.kind));
    let own = own.flat_map(|d| d.effects.iter().map(|e| (e[0], e[6], false)));
    let ench = worn_enchant_fx(w, worn).into_iter().flatten().map(|e| (e[0], e[6], true));
    own.chain(ench).filter(|(e, m, _)| ((4..=6).contains(e) || (67..=68).contains(e)) && *m > 0).collect()
}

/// The effects of each constant-effect enchantment on what an NPC wears, one list per item, each effect as
/// `SpellDef::effects` has it: every effect from the whole record (`enchant_fx`), else `enchants`' few (the skill then
/// -1).
fn worn_enchant_fx(w: &World, worn: &[&str]) -> Vec<Vec<[i32; 8]>> {
    worn.iter()
        .filter_map(|item| w.npc.wear.get(&item.to_ascii_lowercase()).filter(|d| !d.enchant.is_empty()))
        .map(|d| {
            let k = d.enchant.to_ascii_lowercase();
            match w.npc.enchant_fx.get(&k) {
                Some(fx) => fx.clone(),
                None => w.npc.enchants.get(&k).map(|v| v.iter().map(|[id, attr, lo, hi]| [*id, -1, *attr, 0, 0, 0, *lo, *hi]).collect()).unwrap_or_default(),
            }
        })
        .collect()
}

/// The effects of an NPC's worn constant enchantments the Preview puts on while it fights (cs-ghidra/archive/r40_combat.md 1.2) beyond
/// `actor_consts` (Burden, Feather, Strength: always on) and its effect slots (`actor_resists`): Fortify and Drain
/// Attribute on any attribute but Strength (79, 17), Fortify and Drain Skill (83, 21), Fortify and Drain Health, Magicka,
/// Fatigue (80-82, 18-20), and the magnitudes 93_wg_magic.js keeps (Swift Swim 1, Water Walking 2, Jump 9, Levitate 10,
/// Slow Fall 11, Invisibility 39, Chameleon 40, Sanctuary 42, Paralyze 45, Silence 46). `[effect, attribute, skill,
/// magnitude (the low end)]`.
fn fight_enchant_fx(w: &World, worn: &[&str]) -> Vec<[i32; 4]> {
    worn_enchant_fx(w, worn)
        .iter()
        .flatten()
        .filter(|e| match e[0] {
            17 | 79 => (1..8).contains(&e[2]),
            18..=21 | 80..=83 | 1 | 2 | 9 | 10 | 11 | 39 | 40 | 42 | 45 | 46 => true,
            _ => false,
        })
        .map(|e| [e[0], e[2], e[1], e[6]])
        .collect()
}

/// An actor's constant effects: `(Burden, Feather, change to Strength, Resist Magicka less Weakness to Magicka)` summed, and the abilities
/// (lowercased ids, each once, only those with an effect here) that made part of it.
/// - Abilities: an NPC's own and its race's, or a creature's own (SPEL type 1; `spells`).
/// - Worn items: the constant-effect enchantment (ENCH type 3) of each item the auto-equip pass
///   leaves worn (`worn`: item ids), one per item, as the game applies it while equipped.
///
/// The magnitude is the effect's low end (an ability's and an enchantment's effects are fixed in
/// the base game). Not here: the effects of spells in force. The weapon the pass equips counts (cs-ghidra/archive/r37.md 3).
fn constant_effects<'s>(w: &World, spells: impl Iterator<Item = &'s String>, worn: &[&str]) -> ((i32, i32, i32, i32), Vec<String>) {
    let mut seen = std::collections::HashSet::new();
    let mut abils = Vec::new();
    let mut sum = (0, 0, 0, 0);
    let mut add = |(b, f, st, rm): (i32, i32, i32, i32)| {
        sum = (sum.0 + b, sum.1 + f, sum.2 + st, sum.3 + rm);
    };
    for spell in spells {
        let k = spell.to_ascii_lowercase();
        if !seen.insert(k.clone()) {
            continue;
        }
        let e = effect_sums(w.npc.abilities.get(&k).map(|v| v.as_slice()).unwrap_or(&[]));
        if e != (0, 0, 0, 0) {
            add(e);
            abils.push(k);
        }
    }
    for item in worn {
        if let Some(d) = w.npc.wear.get(&item.to_ascii_lowercase()).filter(|d| !d.enchant.is_empty()) {
            add(effect_sums(w.npc.enchants.get(&d.enchant.to_ascii_lowercase()).map(|v| v.as_slice()).unwrap_or(&[])));
        }
    }
    (sum, abils)
}

/// The ids of the items an NPC's auto-equip pass leaves worn (none for one with no skills).
fn worn_items<'a>(w: &'a World, rules: &EquipRules, npc: &'a viewcore::npc::NpcDef, items: &'a [(String, i32)]) -> Vec<&'a str> {
    match auto_equip(w, rules, npc, items) {
        Some(x) => x.armor.iter().flatten().map(|a| a.1).chain(x.cloth.iter().flatten().map(|c| c.1)).chain(x.ring2.map(|r| r.1)).chain(x.weapon).collect(),
        None => Vec::new(),
    }
}

/// `scene_scripts`' tables for how an actor walks: `races`, `actor_race` and `item_weights` (and `race_spells` `us`: a race's row, a spell of its own),
/// and for what it sounds and fights like: `actor_boots` and `actor_flies` (see there). A race
/// or item the load order has no weight for is left out, so the page divides by nothing and
/// counts nothing for it. The boots are what the game's auto-equip pass leaves on the NPC
/// (`equip_boots_class`, cs-ghidra/archive/r27.md 2); an NPC with no skills (see `auto_equip`) takes the
/// first Boots armor in its inventory as a stand-in. `actor_guard` `u` lists the NPCs whose class
/// id is "guard" (case-insensitive), `actor_faction` `us` (row, faction id) an NPC's own faction, and `actor_consts` `uiiii` (row, Burden, Feather, change to
/// Strength, Resist Magicka less Weakness to Magicka) the constant effects of an NPC's abilities and worn enchantments and a creature's
/// abilities (`constant_effects`), `actor_resists` `uuii` (row, slot, the abilities' part, the worn enchantments'
/// part: `constant_resists`, one row per slot not 0), `actor_ench_fx` `uiiii` (row, effect, attribute, skill,
/// magnitude: `fight_enchant_fx`), `actor_abils` `us` (row, ability id) the abilities among
/// them and `ability_consts` `siiii` (ability id, Burden, Feather, change to Strength, Resist Magicka less
/// Weakness to Magicka) every
/// ability with such an effect (for AddSpell and RemoveSpell at run time). `spell_effects`
/// `siiiiiii` (spell id, effect id, magnitude low, magnitude high, duration in seconds, range 0 Self,
/// 1 Touch, 2 Target, the number of the spell's other effects the Preview does not work out, area
/// in feet) is
/// one row per Burden, Feather and Strength Fortify or Drain effect of every spell that is not
/// an ability (for Cast and ExplodeSpell); spells with none of these are left out. `spell_bolts`
/// `siiiiis` (spell id, the id of its first Target-range effect, that effect's MGEF speed in
/// thousandths of `fTargetSpellMaxSpeed`'s multiplier, the effect's red, green and blue, the id of the
/// static (BVFX) its bolt is: empty when the record names none) is one row per spell that has a Target
/// effect, whichever its effects are (a Cast launches a bolt for it); an MGEF the data lacks gives speed
/// 1000 and white. `actor_resists` covers every effect slot (0-23), and `actor_effect_tables` adds `actor_level`,
/// `actor_cspells` and `spell_fx` (see there).
fn actor_body_tables(w: &World, actors: &[SceneActor], tb: &mut Tables) {
    let mut races: Vec<(String, [f32; 2])> = Vec::new();
    let mut by_actor: Vec<(usize, usize, bool)> = Vec::new();
    for (row, (k, tag, _, _)) in actors.iter().enumerate() {
        if tag != "NPC_" {
            continue;
        }
        let Some(n) = w.npc.npcs.get(k) else { continue };
        let race = n.race.to_ascii_lowercase();
        let Some(r) = w.npc.races.get(&race) else { continue };
        let at = match races.iter().position(|(id, _)| *id == race) {
            Some(i) => i,
            None => {
                races.push((race, r.weight));
                races.len() - 1
            }
        };
        by_actor.push((row, at, n.female));
    }
    tb.table("races", "sdd", races.len());
    for (id, wt) in &races {
        tb.s(id).d(wt[0] as f64).d(wt[1] as f64);
    }
    tb.table("actor_race", "uuu", by_actor.len());
    for (row, at, female) in &by_actor {
        tb.u(*row as u64).u(*at as u64).u(*female as u64);
    }
    // Each listed race's own spells (RACE NPCS), lower case: AddSpell finds a spell there before it adds it
    // (0x50ba40, cs-ghidra/archive/r105_blight_heights_placeatme.md 1).
    let race_spells: Vec<(usize, String)> = races
        .iter()
        .enumerate()
        .flat_map(|(i, (id, _))| w.npc.races.get(id).into_iter().flat_map(move |r| r.spells.iter().map(move |k| (i, k.to_ascii_lowercase()))))
        .collect();
    tb.table("race_spells", "us", race_spells.len());
    for (at, k) in &race_spells {
        tb.u(*at as u64).s(k);
    }
    let mut seen = std::collections::BTreeSet::new();
    let mut weights: Vec<(&str, f32)> = Vec::new();
    for (_, tag, _, items) in actors {
        if tag == "CONT" {
            continue;
        }
        for (item, _) in items.iter() {
            if let Some(&x) = w.item_weights.get(item) {
                if x > 0.0 && seen.insert(item.as_str()) {
                    weights.push((item, x));
                }
            }
        }
    }
    tb.table("item_weights", "sd", weights.len());
    for (item, x) in &weights {
        tb.s(item).d(*x as f64);
    }
    let rules = EquipRules::new(w);
    let boots: Vec<(usize, u8)> = actors
        .iter()
        .enumerate()
        .filter(|(_, a)| a.1 == "NPC_")
        .filter_map(|(row, a)| {
            let first = || a.3.iter().filter(|(_, n)| *n != 0).map(|(item, _)| boots_class(w, &rules, item)).find(|c| *c > 0);
            let c = match w.npc.npcs.get(&a.0) {
                Some(n) => equip_boots_class(w, &rules, n, a.3).or_else(first),
                None => first(),
            };
            c.filter(|c| *c > 0).map(|c| (row, c))
        })
        .collect();
    tb.table("actor_boots", "uu", boots.len());
    for (row, c) in &boots {
        tb.u(*row as u64).u(*c as u64);
    }
    let guards: Vec<usize> = actors
        .iter()
        .enumerate()
        .filter(|(_, a)| a.1 == "NPC_" && w.npc.npcs.get(&a.0).is_some_and(|n| n.class.eq_ignore_ascii_case("guard")))
        .map(|(row, _)| row)
        .collect();
    tb.table("actor_guard", "u", guards.len());
    for row in &guards {
        tb.u(*row as u64);
    }
    // The NPCs' own faction (NPC_ ANAM), the victim's faction a crime against them expels from
    // (`crimeWitnessed` 0x5315be, cs-ghidra/archive/r85_data_rows.md 1).
    let factions: Vec<(usize, &str)> = actors
        .iter()
        .enumerate()
        .filter(|(_, a)| a.1 == "NPC_")
        .filter_map(|(row, a)| w.npc.npcs.get(&a.0).filter(|n| !n.faction.is_empty()).map(|n| (row, n.faction.as_str())))
        .collect();
    tb.table("actor_faction", "us", factions.len());
    for (row, f) in &factions {
        tb.u(*row as u64).s(f);
    }
    let mut consts: Vec<(usize, (i32, i32, i32, i32))> = Vec::new();
    let mut abils: Vec<(usize, String)> = Vec::new();
    let mut resists: Vec<(usize, usize, i32, i32)> = Vec::new();
    let mut ench_fx: Vec<(usize, [i32; 4])> = Vec::new();
    let mut shields: Vec<(usize, (i32, i32, bool))> = Vec::new();
    for (row, a) in actors.iter().enumerate() {
        let ((sum, ab), res) = match a.1.as_str() {
            "NPC_" => match w.npc.npcs.get(&a.0) {
                Some(n) => {
                    let race = w.npc.races.get(&n.race.to_ascii_lowercase());
                    let spells = || n.spells.iter().chain(race.iter().flat_map(|r| r.spells.iter()));
                    let worn = worn_items(w, &rules, n, a.3);
                    ench_fx.extend(fight_enchant_fx(w, &worn).into_iter().map(|e| (row, e)));
                    shields.extend(constant_shields(w, spells(), &worn).into_iter().map(|s| (row, s)));
                    (constant_effects(w, spells(), &worn), constant_resists(w, spells(), &worn))
                }
                None => continue,
            },
            "CREA" => match w.npc.creature_spells.get(&a.0) {
                Some(sp) => {
                    shields.extend(constant_shields(w, sp.iter(), &[]).into_iter().map(|s| (row, s)));
                    (constant_effects(w, sp.iter(), &[]), constant_resists(w, sp.iter(), &[]))
                }
                None => continue,
            },
            _ => continue,
        };
        resists.extend((0..24).filter(|&k| res.0[k] != 0 || res.1[k] != 0).map(|k| (row, k, res.0[k], res.1[k])));
        if sum != (0, 0, 0, 0) {
            consts.push((row, sum));
        }
        abils.extend(ab.into_iter().map(|k| (row, k)));
    }
    tb.table("actor_consts", "uiiii", consts.len());
    for (row, (b, f, st, rm)) in &consts {
        tb.u(*row as u64).i(*b as i64).i(*f as i64).i(*st as i64).i(*rm as i64);
    }
    // Resistances by slot: the abilities' part and the worn enchantments' part (cs-ghidra/archive/r40_combat.md 1).
    tb.table("actor_resists", "uuii", resists.len());
    for (row, slot, ab, en) in &resists {
        tb.u(*row as u64).u(*slot as u64).i(*ab as i64).i(*en as i64);
    }
    // The worn constant enchantments' other effects, on while it fights (`fight_enchant_fx`).
    tb.table("actor_ench_fx", "uiiii", ench_fx.len());
    for (row, [e, attr, skill, m]) in &ench_fx {
        tb.u(*row as u64).i(*e as i64).i(*attr as i64).i(*skill as i64).i(*m as i64);
    }
    // The constant elemental shields, which burn whoever hits the actor, and Reflect and Spell Absorption (`constant_shields`).
    tb.table("actor_shields", "uiiu", shields.len());
    for (row, (e, m, worn)) in &shields {
        tb.u(*row as u64).i(i64::from(*e)).i(i64::from(*m)).u(u64::from(*worn));
    }
    // The abilities in each actor's constant effects, and every ability's own sums, for a script's
    // AddSpell / RemoveSpell at run time.
    tb.table("actor_abils", "us", abils.len());
    for (row, k) in &abils {
        tb.u(*row as u64).s(k);
    }
    actor_effect_tables(w, actors, tb);
    let ability_sums: std::collections::BTreeMap<&String, (i32, i32, i32, i32)> =
        w.npc.abilities.iter().map(|(k, v)| (k, effect_sums(v))).filter(|(_, e)| *e != (0, 0, 0, 0)).collect();
    tb.table("ability_consts", "siiii", ability_sums.len());
    for (k, (b, f, st, rm)) in &ability_sums {
        tb.s(k).i(*b as i64).i(*f as i64).i(*st as i64).i(*rm as i64);
    }
    let mut spells: Vec<(&String, i32, &[i32; 7])> = Vec::new();
    for (k, (others, effects)) in &w.npc.spell_effects {
        spells.extend(effects.iter().map(|e| (k, *others, e)));
    }
    spells.sort_by(|a, b| a.0.cmp(b.0));
    tb.table("spell_effects", "siiiiiii", spells.len());
    for (k, others, [id, _, low, high, dur, range, area]) in &spells {
        tb.s(k).i(*id as i64).i(*low as i64).i(*high as i64).i(*dur as i64).i(*range as i64).i(*others as i64).i(*area as i64);
    }
    let mut bolts: Vec<(&String, i32)> = w.npc.spell_target.iter().filter_map(|(k, e)| e.map(|e| (k, e))).collect();
    bolts.sort();
    tb.table("spell_bolts", "siiiiis", bolts.len());
    for (k, e) in &bolts {
        bolt_row(w, k, *e, w.npc.spell_fx.get(*k).map(Vec::as_slice).unwrap_or(&[*e]), tb);
    }
    let flies: Vec<usize> = actors.iter().enumerate().filter(|(_, a)| a.1 == "CREA" && w.flyers.contains(&a.0)).map(|(row, _)| row).collect();
    tb.table("actor_flies", "u", flies.len());
    for row in &flies {
        tb.u(*row as u64);
    }
    let bipeds: Vec<usize> = actors.iter().enumerate().filter(|(_, a)| a.1 == "CREA" && w.bipeds.contains(&a.0)).map(|(row, _)| row).collect();
    tb.table("actor_bipeds", "u", bipeds.len());
    for row in &bipeds {
        tb.u(*row as u64);
    }
    let respawns: Vec<usize> = actors.iter().enumerate().filter(|(_, a)| w.respawning.contains(&a.0)).map(|(row, _)| row).collect();
    tb.table("actor_respawns", "u", respawns.len());
    for row in &respawns {
        tb.u(*row as u64);
    }
    let organic: Vec<usize> = actors.iter().enumerate().filter(|(_, a)| a.1 == "CONT" && w.organic.contains(&a.0)).map(|(row, _)| row).collect();
    tb.table("actor_organic", "u", organic.len());
    for row in &organic {
        tb.u(*row as u64);
    }
}

/// `scene_scripts`' tables for the scripts' GetLevel, GetEffect and GetSpellEffects (cs-ghidra/archive/r43_script.md 3, cs-ghidra/archive/r10.md 2):
/// - `actor_level` `ui`: an NPC's or creature's row and its level (NPDT; an auto-calculated NPC's too);
/// - `actor_cspells` `us`: an actor's row and each spell in force on it from the start: the abilities, blights, diseases
///   and curses (SPEL types 1-4; cs-ghidra/archive/r40_combat.md 1.2) of an NPC and its race, or of a creature;
/// - `spell_fx` `siiii`: every spell, each effect: id, type, effect, range (0 Self, 1 Touch, 2 Target), duration in seconds.
fn actor_effect_tables(w: &World, actors: &[SceneActor], tb: &mut Tables) {
    let mut levels: Vec<(usize, i32)> = Vec::new();
    let mut cspells: Vec<(usize, String)> = Vec::new();
    for (row, (k, tag, stats, _)) in actors.iter().enumerate() {
        let own: Vec<&String> = match tag.as_str() {
            "NPC_" => match w.npc.npcs.get(k) {
                Some(n) => {
                    levels.push((row, n.level));
                    let race = w.npc.races.get(&n.race.to_ascii_lowercase());
                    n.spells.iter().chain(race.iter().flat_map(|r| r.spells.iter())).collect()
                }
                None => Vec::new(),
            },
            "CREA" => {
                if let Some(s) = stats {
                    levels.push((row, s[3]));
                }
                w.npc.creature_spells.get(k).map(|v| v.iter().collect()).unwrap_or_default()
            }
            _ => Vec::new(),
        };
        let mut seen = std::collections::HashSet::new();
        for sp in own {
            let id = sp.to_ascii_lowercase();
            if w.npc.spells.get(&id).is_some_and(|d| (1..=4).contains(&d.kind)) && seen.insert(id.clone()) {
                cspells.push((row, id));
            }
        }
    }
    tb.table("actor_level", "ui", levels.len());
    for (row, lv) in &levels {
        tb.u(*row as u64).i(*lv as i64);
    }
    tb.table("actor_cspells", "us", cspells.len());
    for (row, k) in &cspells {
        tb.u(*row as u64).s(k);
    }
    let mut all: Vec<(&String, &viewcore::npc::SpellDef)> = w.npc.spells.iter().collect();
    all.sort_by(|a, b| a.0.cmp(b.0));
    tb.table("spell_fx", "siiii", all.iter().map(|(_, d)| d.effects.len()).sum());
    for (k, d) in &all {
        for e in &d.effects {
            tb.s(k).i(d.kind as i64).i(e[0] as i64).i(e[3] as i64).i(e[5] as i64);
        }
    }
}

/// Wraithguard: scripts' source by id (a script another starts, `StartScript`):
/// `{lowercased id: {id, text}}`, the ones the load order has.
/* Wraithguard: as bytes (`WGTB`, Static 2026-11-17: JSON only where it is needed; whole
   script sources): `scripts` `sss` (the name asked, lower case; the record's id; its text),
   for those the load order has. Read by 73_wg_scripts.js. */
#[tauri::command(async)]
fn script_texts(names: Vec<String>, state: State) -> Result<tauri::ipc::Response, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let mut seen = std::collections::HashSet::new();
    let rows: Vec<(String, &String, &String)> = names
        .iter()
        .filter_map(|n| {
            let k = n.to_ascii_lowercase();
            let (id, text) = w.script_texts.get(&k)?;
            seen.insert(k.clone()).then_some((k, id, text))
        })
        .collect();
    let mut tb = Tables::new();
    tb.table("scripts", "sss", rows.len());
    for (k, id, text) in &rows {
        tb.s(k).s(id).s(text);
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// Wraithguard: the animation groups each model's `.kf` marks (`viewcore::anim::groups`),
/// for the scripts' PlayGroup, LoopGroup and `openmw.animation`: `{model: [[group, start,
/// stop, velocity], ...]}`, the window in seconds and how fast the group carries the actor
/// across the ground (`viewcore::anim::velocity`, units a second; 0 for one that does not), and
/// fifth the group's `Sound:` and `SoundGen:` text keys (`viewcore::anim::sound_keys_over`), each
/// `[seconds from the group's start, "sound", id, volume, pitch]` or `[seconds, "gen", type]`, then its Loop Start and Loop
/// Stop (seconds from its start, or null). An NPC (`__npc/<id>`) answers the shared
/// skeleton's, `xbase_anim`; a model with no `.kf` answers an empty list.
#[tauri::command(async)]
fn anim_groups(models: Vec<String>, state: State) -> Result<String, String> {
    let v = vfs_of(&state)?;
    let world = { state.app().world.clone() };
    let mut out = serde_json::Map::new();
    for m in models {
        // The model's animation sources (a Biped creature's: `xbase_anim` under its own `.kf`; an NPC's: the base for
        // its race's kind and its sex, as its mesh is built and `anim_pool` sends them).
        let kfs = if viewcore::npc::npc_id_of(&m).is_some() && world.is_none() {
            viewcore::models::Models::default().xbase_kf(&v, false, false).into_iter().collect()
        } else {
            model_kfs(&v, world.as_deref(), &m)
        };
        let refs: Vec<&viewcore::nif::KfSequence> = kfs.iter().collect();
        // Each group's window and, fourth, how fast it carries the actor across the ground
        // (units a second: the walk is played at the actor's pace against it).
        let list: Vec<serde_json::Value> = viewcore::anim::groups_over(&refs)
            .into_iter()
            .map(|(g, a, b, v)| {
                let keys: Vec<serde_json::Value> = viewcore::anim::sound_keys_over(&refs, &g)
                    .into_iter()
                    .map(|(t, k)| match k {
                        viewcore::anim::SoundKey::Sound { id, volume, pitch } => serde_json::json!([t, "sound", id, volume, pitch]),
                        viewcore::anim::SoundKey::Gen(ty) => serde_json::json!([t, "gen", ty]),
                    })
                    .collect();
                // Sixth and seventh, its Loop Start and Loop Stop (seconds from its start; the last line of each, as the
                // game's parser keeps it), null when it has none: MWScript's PlayGroup flag 2 starts there
                // (cs-ghidra/archive/r74_todo_guesses.md 2.3).
                let tk = viewcore::anim::group_keys(&refs, &g);
                let at = |n: &str| tk.iter().rev().find(|(_, k)| k == n).map(|(t, _)| *t);
                serde_json::json!([g, a, b, (v * 100.0).round() / 100.0, keys, at("loop start"), at("loop stop")])
            })
            .collect();
        out.insert(m, serde_json::Value::Array(list));
    }
    Ok(serde_json::Value::Object(out).to_string())
}

/// A model's animation sources, base first: an NPC's shared files by its race and sex (`Models::person_files`; a `look`
/// name's own race and sex), with the `.kf` beside its own model when it has one; anything else
/// `anim_sources`' (a Biped creature's `xbase_anim` under its own `.kf`).
fn model_kfs(v: &Vfs, w: Option<&World>, m: &str) -> Vec<viewcore::nif::KfSequence> {
    if viewcore::npc::npc_id_of(m).is_none() {
        return anim_sources(v, w, viewcore::anim::model_of(m));
    }
    let Some((w, (who, model))) = w.and_then(|w| Some((w, viewcore::npc::person_of(&w.npc, m)?))) else { return Vec::new() };
    let own = Some(model).filter(|m| !m.is_empty()).and_then(|m| viewcore::world::x_twin(v, &m));
    w.npc.models.person_kfs(v, who, own.as_deref())
}

/// Wraithguard: which animation files each model plays by, as a name (`viewcore::models::sources_key`): models with one
/// name have one pool, so the page asks `anim_pool` for one of them and shares it. A pool is the whole of `xbase_anim`'s
/// groups, megabytes of text to send and read, and a town's NPCs - every id its own model - stand on two or three such
/// files. `""`: it has none.
#[tauri::command(async)]
fn anim_pool_keys(models: Vec<String>, state: State) -> Result<String, String> {
    let v = vfs_of(&state)?;
    let world = { state.app().world.clone() };
    let w = world.as_deref();
    let plain = viewcore::models::Models::default();
    let table = w.map_or(&plain, |w| &w.npc.models);
    let mut out = serde_json::Map::new();
    for m in models {
        // As `model_kfs` picks them.
        let key = if viewcore::npc::npc_id_of(&m).is_some() {
            let found = w.and_then(|w| viewcore::npc::person_of(&w.npc, &m));
            found
                .map(|(who, model)| {
                    let own = Some(model).filter(|m| !m.is_empty()).and_then(|m| viewcore::world::x_twin(&v, &m));
                    viewcore::models::sources_key(table, &v, Some(who), own.as_deref())
                })
                .unwrap_or_default()
        } else {
            let mesh = viewcore::anim::model_of(&m);
            let base = w.is_some_and(|w| w.is_biped_mesh(mesh)).then_some(viewcore::models::Person::default());
            viewcore::models::sources_key(table, &v, base, Some(mesh))
        };
        out.insert(m, serde_json::Value::String(key));
    }
    Ok(serde_json::Value::Object(out).to_string())
}

/// Wraithguard: the groups an actor switches between in place (`ui/src/18_cellpreview.js` `WgAnimPool`), for each model
/// asked about: `{model: {group: [length, {node (lower case): {rot, xyz, xyzOrder, trans, scale}}, [[time, key]...]]}}`,
/// the third its own text keys (`"chop start"`, `"equip attach"`... lower case, the group's name taken off) from 0, as
/// the attacks inside a weapon group are played by them (cs-ghidra/archive/r38.md 2); each group's keys
/// from 0, laid out as a whole-body play of it is (`viewcore::anim::group_tracks`: the windows, the fills, the root's
/// travel taken off). A group no source has is left out. One copy per model in the page, however many actors use it:
/// a mesh carries every bone's keys once per body part, so a mesh with every group would be many times the size.
#[tauri::command(async)]
fn anim_pool(models: Vec<String>, groups: Vec<String>, state: State) -> Result<String, String> {
    let v = vfs_of(&state)?;
    let world = { state.app().world.clone() };
    let mut out = String::from("{");
    for (i, m) in models.iter().enumerate() {
        let kfs = model_kfs(&v, world.as_deref(), m);
        let refs: Vec<&viewcore::nif::KfSequence> = kfs.iter().collect();
        if i > 0 {
            out.push(',');
        }
        out.push_str(&serde_json::to_string(m).unwrap_or_default());
        out.push_str(":{");
        let mut first = true;
        for g in &groups {
            let Some((len, tracks)) = viewcore::anim::group_tracks(&refs, g) else { continue };
            if !first {
                out.push(',');
            }
            first = false;
            let nodes: Vec<String> = tracks
                .iter()
                .map(|t| format!("{}:{{{}}}", serde_json::to_string(&t.node.to_ascii_lowercase()).unwrap_or_default(), viewcore::preview::kf_data_members(&t.data)))
                .collect();
            let keys = serde_json::to_string(&viewcore::anim::group_keys(&refs, g)).unwrap_or_else(|_| "[]".into());
            out.push_str(&format!("{}:[{},{{{}}},{}]", serde_json::to_string(&g.to_ascii_lowercase()).unwrap_or_default(), viewcore::toml::num(len), nodes.join(","), keys));
        }
        out.push('}');
    }
    out.push('}');
    Ok(out)
}

/// Wraithguard: OpenMW's animation blending rules (the Preview's transitions between an actor's
/// groups, `ui/src/79_wg_animblend.js`), as text for the page to read: `global`, the load
/// order's `animations/animation-config.yaml` (or `.json`) - a mod's, else OpenMW's own in its
/// resources folder - and `files`, per model asked about, the `.yaml` or `.json` beside the
/// `.kf` it animates with, which OpenMW reads for that file's animations
/// (docs/source/reference/modding/animation-blending.rst). Null where there is none.
#[tauri::command(async)]
fn anim_blend_config(models: Vec<String>, state: State) -> Result<String, String> {
    let v = vfs_of(&state)?;
    let base_model = { state.app().world.as_deref().map(|w| w.npc.models.xbaseanim.clone()) }.unwrap_or_else(|| viewcore::models::Models::default().xbaseanim);
    let text = |b: Vec<u8>| String::from_utf8_lossy(&b).into_owned();
    let read = |p: &str| v.resolve(p).and_then(|l| v.load(&l)).map(text);
    let global = read("animations/animation-config.yaml")
        .or_else(|| read("animations/animation-config.json"))
        .or_else(|| {
            let r = LUA_RESOURCES.lock().ok()?.clone()?;
            let d = r.join("vfs").join("animations");
            std::fs::read(d.join("animation-config.yaml")).or_else(|_| std::fs::read(d.join("animation-config.json"))).ok().map(text)
        });
    let mut files = serde_json::Map::new();
    for m in models {
        let file = if viewcore::npc::npc_id_of(&m).is_some() { base_model.clone() } else { viewcore::anim::model_of(&m).to_string() };
        let Some(dot) = file.rfind('.') else { continue };
        let stem = &file[..dot];
        let beside = |ext: &str| {
            let p = format!("{stem}.{ext}");
            v.resolve_mesh(&p).or_else(|| v.resolve(&p)).and_then(|l| v.load(&l)).map(text)
        };
        let t = beside("yaml").or_else(|| beside("json"));
        files.insert(m, t.map(serde_json::Value::String).unwrap_or(serde_json::Value::Null));
    }
    Ok(serde_json::json!({"global": global, "files": files}).to_string())
}

/// Wraithguard: what the scene's OpenMW Lua (`ui/src/74_wg_lua.js`) starts from: the load
/// order's registered scripts, `scripts: [{path, flags}]` in load order (none, and a `note`,
/// for a Morrowind.ini setup), and the record type of each object id asked about,
/// `types: {id: tag}`, which decides the scripts an object gets (`NPC`, `LIGHT`, ...).
/* Wraithguard: as bytes (`WGTB`, Static 2026-11-17: JSON only where it is needed; a type per
   object of the scene): `head` `s` (a note: why there are no scripts), `scripts` `s` (each
   registered script's path), `script_flags` `us` (its row, a flag), `script_files` `us` (its
   row, a content file that registers it), `types` `ss` (an id asked,
   lower case; its record type). Read by 74_wg_lua.js. */
#[tauri::command(async)]
fn lua_scene(ids: Vec<String>, state: State) -> Result<tauri::ipc::Response, String> {
    let (vfs, order, w) = {
        let app = state.app();
        (app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?, app.order_file.clone(), app.world.clone())
    };
    let reg = viewcore::luascan::registered_by_file(&vfs, order.as_deref())?;
    let note = if reg.is_none() { "Not an OpenMW setup: Morrowind.ini load orders have no Lua scripts." } else { "" };
    let scripts = reg.unwrap_or_default();
    let mut types: Vec<(String, String)> = Vec::new();
    if let Some(w) = &w {
        let mut seen = std::collections::HashSet::new();
        for id in ids {
            let k = id.to_ascii_lowercase();
            if let Some(t) = w.records.placed_type(&k) {
                if seen.insert(k.clone()) {
                    types.push((k, String::from_utf8_lossy(&t).into_owned()));
                }
            }
        }
    }
    let mut tb = Tables::new();
    tb.table("head", "s", 1);
    tb.s(note);
    tb.table("scripts", "s", scripts.len());
    for (path, _, _) in &scripts {
        tb.s(path);
    }
    tb.table("script_flags", "us", scripts.iter().map(|(_, f, _)| f.len()).sum());
    for (row, (_, flags, _)) in scripts.iter().enumerate() {
        for f in flags {
            tb.u(row as u64).s(f);
        }
    }
    // The content files that register each script (`.omwscripts`, `.omwaddon`): the panel's by-file mode.
    tb.table("script_files", "us", scripts.iter().map(|(_, _, n)| n.len()).sum());
    for (row, (_, _, names)) in scripts.iter().enumerate() {
        for n in names {
            tb.u(row as u64).s(n);
        }
    }
    tb.table("types", "ss", types.len());
    for (k, t) in &types {
        tb.s(k).s(t);
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// Wraithguard: the Preview's OpenMW Lua (`viewcore::luarun`), one at a time - in a worker
/// process (`viewcore::luaproc`, this program started again with `--lua-worker`) that is
/// ended when a call runs past its time, wherever in the Lua it is (security, 2026-11-23:
/// the Lua's own count hook does not reach into a native call).
static LUA_RUN: std::sync::Mutex<Option<viewcore::luaproc::Proc>> = std::sync::Mutex::new(None);

/// How long the Lua may take to start (every script read and run once), and each frame.
const LUA_START_LIMIT: std::time::Duration = std::time::Duration::from_secs(90);
const LUA_STEP_LIMIT: std::time::Duration = std::time::Duration::from_secs(15);

/// A worker with the Lua started in it.
fn lua_worker(jit: Option<&std::path::Path>) -> Result<viewcore::luaproc::Proc, String> {
    // The program's own file, not the AppImage around it (that would be unpacked again).
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    viewcore::luaproc::Proc::start(&exe, &["--lua-worker"], &[], jit, false, LUA_START_LIMIT)
}

/// Wraithguard: starts the Preview's OpenMW Lua on the install's own LuaJIT (Lua 5.4 where
/// none is found): OpenMW's built-ins and the load order's scripts read, the global and
/// player scripts started. `weathers` are the Preview's weather names, in order.
/// `{backend, resources, note, answer: {effects, log, status}}`; a Morrowind.ini setup has
/// no Lua and gets only a `note`.
/// `off`: the scripts turned off in the Scripts panel (paths, and `@builtins` for all of
/// OpenMW's own), which are not started (`luarun::start_json`).
#[tauri::command(async)]
fn lua_run_start(weathers: Vec<String>, openmw: Option<String>, off: Option<Vec<String>>, extra: Option<serde_json::Value>, state: State) -> Result<String, String> {
    let (vfs, order) = {
        let app = state.app();
        (app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?, app.order_file.clone())
    };
    *LUA_RUN.lock().map_err(|e| e.to_string())? = None;
    let Some(reg) = viewcore::luascan::registered(&vfs, order.as_deref())? else {
        return Ok(serde_json::json!({"note": "Not an OpenMW setup: Morrowind.ini load orders have no Lua scripts."}).to_string());
    };
    let cfg = order.as_deref().filter(|p| viewcore::luascan::is_openmw_cfg(p));
    let resources = lua_resources(openmw, cfg);
    let jit = resources.as_deref().and_then(viewcore::luarun::find_luajit);
    let mut run = lua_worker(jit.as_deref())?;
    /* Any record of the load order the scripts ask for by id (`luarec`, Static 2026-11-23: "look
       up any record from the load order on demand, not just placed ones"). */
    /* And the files a script reads (`luafiles`, Static 2026-11-23): a text file of the data
       folders, YAML and TOML as data (kinds that begin with `@`). */
    {
        let mut recs = state.app().world.clone().map(viewcore::luarec::Records::of_world);
        let files = vfs.clone();
        run.records = Some(Box::new(move |kinds: &str, id: &str| {
            if kinds.starts_with('@') {
                return viewcore::luafiles::answer(&files, kinds, id);
            }
            let kinds: Vec<&str> = kinds.split(',').map(str::trim).filter(|k| !k.is_empty()).collect();
            recs.as_mut()?.lookup(&kinds, id)
        }));
    }
    let content = viewcore::luascan::content(order.as_deref());
    // The load order's numeric game settings, for `core.getGMST`.
    let gmst: Vec<(String, f32)> = state.app().world.as_ref().map(|w| w.gmst.iter().map(|(k, v)| (k.clone(), *v)).collect()).unwrap_or_default();
    let gmst_text: Vec<(String, String)> = state.app().world.as_ref().map(|w| w.gmst_text.iter().map(|(k, v)| (k.clone(), v.clone())).collect()).unwrap_or_default();
    let start = viewcore::luarun::start_json(&vfs, resources.as_deref(), &reg, &weathers, &content, &off.unwrap_or_default(), &gmst, &gmst_text);
    /* A mod the page made, run with the load order's (Tools → HTN AI's run on FluadHTN, Static
       2026-11-23): `{files: [[path, text]...], scripts: [[path, [flags]]...], tableExt}`. */
    let start = match extra.as_ref().filter(|e| e.is_object()) {
        Some(e) => {
            let mut files: Vec<(String, String)> = e["files"].as_array().map(|a| a.iter().filter_map(|f| Some((f.get(0)?.as_str()?.to_string(), f.get(1)?.as_str()?.to_string()))).collect()).unwrap_or_default();
            /* FluadHTN from a folder chosen on the HTN page that is not a data folder of the load
               order (Static 2026-11-24): its Lua, before the mod's own files. */
            if let Some(d) = e["fluadDir"].as_str().filter(|d| !d.trim().is_empty()) {
                if let Some(root) = viewcore::htn::chosen_omw(std::path::Path::new(d.trim())) {
                    let mut all = viewcore::htn::omw_sources(&root);
                    all.append(&mut files);
                    files = all;
                }
            }
            let scripts: Vec<(String, Vec<String>)> = e["scripts"]
                .as_array()
                .map(|a| a.iter().filter_map(|f| Some((f.get(0)?.as_str()?.to_string(), f.get(1)?.as_array()?.iter().filter_map(|x| x.as_str().map(str::to_string)).collect()))).collect())
                .unwrap_or_default();
            viewcore::luarun::start_with_extra(&start, &vfs, &files, &scripts, e["tableExt"].as_bool().unwrap_or(false))
        }
        None => start,
    };
    // A Play session's player and what the scripts saved in it (95_wg_play_lua.js).
    let start = viewcore::luarun::with_state(&start, extra.as_ref().map(|e| &e["state"]));
    /* The settings the player saved in OpenMW (`player_storage.bin`, `global_storage.bin` beside
       openmw.cfg): in the storage sections before any script runs (`luafiles::storage_json`). */
    let start = {
        let dir = cfg.and_then(|c| c.parent());
        let read = |n: &str| dir.and_then(|d| std::fs::read(d.join(n)).ok()).and_then(|b| viewcore::luafiles::storage_json(&b));
        match (read("player_storage.bin"), read("global_storage.bin")) {
            (None, None) => start,
            (p, g) => format!("{{\"storage\":{},{}", serde_json::json!({"player": p, "global": g}), &start[1..]),
        }
    };
    // settings.cfg's `[Game] difficulty`, for core.getGameDifficulty.
    let start = viewcore::luarun::with_difficulty(&start, cfg.and_then(viewcore::luarun::game_difficulty));
    let answer = run.call("__wg_start", &start, LUA_START_LIMIT)?;
    let backend = run.backend.clone();
    *LUA_RUN.lock().map_err(|e| e.to_string())? = Some(run);
    *LUA_RESOURCES.lock().map_err(|e| e.to_string())? = resources.clone();
    // nearby.castRay's world: the land now, the objects' shapes as the frames bring them.
    let world = { state.app().world.clone() };
    *viewcore::luarun::COLLIDER.lock().map_err(|e| e.to_string())? = Some(viewcore::luarun::Collider { world, ..Default::default() });
    *LUA_SHAPES.lock().map_err(|e| e.to_string())? = None;
    // A new worker has none of the collision yet.
    *LUA_SENT.lock().map_err(|e| e.to_string())? = LuaSent::default();
    let note = if resources.is_none() { "OpenMW's resources folder was not found: its built-in scripts (I.AI, activation, music, combat) are not running. Choose the OpenMW folder (the one with openmw.exe) to run them." } else { "" };
    let answer: serde_json::Value = serde_json::from_str(&answer).map_err(|e| e.to_string())?;
    Ok(serde_json::json!({"backend": backend, "resources": resources.map(|p| p.display().to_string()), "note": note, "answer": answer}).to_string())
}

/// Wraithguard: OpenMW's resources folder for the Preview's Lua: the OpenMW folder the person
/// chose (or its resources), before the cfg and the usual places; else Setup's OpenMW folder
/// (the settings file's `openmw_install`).
fn lua_resources(openmw: Option<String>, cfg: Option<&std::path::Path>) -> Option<std::path::PathBuf> {
    let chosen = openmw
        .filter(|p| !p.trim().is_empty())
        .or_else(|| {
            let s = toolscore::settings::read(&settings_path("").ok()?);
            s.get("openmw_install").and_then(|v| v.as_str()).map(str::to_string).filter(|p| !p.trim().is_empty())
        })
        .map(|p| std::path::PathBuf::from(p.trim().trim_matches('"')));
    viewcore::luacore::findings::find_resources(cfg, chosen.as_deref())
}

/// Wraithguard: "Check my Lua mods" (Tools; Static 2026-11-23). Each Lua mod of the load order
/// run on its own - OpenMW's built-ins, the mod's scripts, a small scene (the player and an NPC,
/// a container), records and files answered as in the Preview - for a start and three frames,
/// and what its scripts said sorted (`viewcore::luacheck::report`): a dependency missing, a
/// plugin not loaded, the mod's own fault, other errors, and what the Preview does not run yet,
/// ranked. MWSE mods each `main.lua` on its own. With the load-order lint (`luacheck::lint`).
/// Three workers at a time, one record index between them.
/// Wraithguard: the load order's Lua, read once for the Tools page and the Scripts panel
/// (`lua_check`, `lua_deps`): the registered scripts and their files, every source with OpenMW's
/// own (the start message `start_json` makes, everything on), and OpenMW's own registered scripts.
struct LuaAll {
    vfs: std::sync::Arc<viewcore::vfs::Vfs>,
    world: Option<std::sync::Arc<viewcore::world::World>>,
    reg_files: Vec<(String, Vec<String>, Vec<String>)>,
    reg: Vec<(String, Vec<String>)>,
    content: Vec<String>,
    all: serde_json::Value,
    sources: std::collections::HashMap<String, String>,
    builtins: Vec<serde_json::Value>,
    resources: Option<std::path::PathBuf>,
}
fn lua_all(openmw: Option<String>, state: &State) -> Result<LuaAll, String> {
    let (vfs, order, world) = {
        let app = state.app();
        (app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?, app.order_file.clone(), app.world.clone())
    };
    let Some(reg_files) = viewcore::luascan::registered_by_file(&vfs, order.as_deref())? else {
        return Err("Not an OpenMW setup: Morrowind.ini load orders have no Lua scripts.".into());
    };
    let cfg = order.as_deref().filter(|p| viewcore::luascan::is_openmw_cfg(p));
    let resources = lua_resources(openmw, cfg);
    let content = viewcore::luascan::content(order.as_deref());
    let gmst: Vec<(String, f32)> = world.as_ref().map(|w| w.gmst.iter().map(|(k, v)| (k.clone(), *v)).collect()).unwrap_or_default();
    let gmst_text: Vec<(String, String)> = world.as_ref().map(|w| w.gmst_text.iter().map(|(k, v)| (k.clone(), v.clone())).collect()).unwrap_or_default();
    let reg: Vec<(String, Vec<String>)> = reg_files.iter().map(|(p, f, _)| (p.clone(), f.clone())).collect();
    let all = viewcore::luarun::start_json(&vfs, resources.as_deref(), &reg, &["Clear".to_string()], &content, &[], &gmst, &gmst_text);
    let all: serde_json::Value = serde_json::from_str(&all).map_err(|e| e.to_string())?;
    let sources = all["sources"].as_object().map(|o| o.iter().filter_map(|(k, v)| Some((k.clone(), v.as_str()?.to_string()))).collect()).unwrap_or_default();
    let builtins: Vec<serde_json::Value> = all["scripts"].as_array().cloned().unwrap_or_default().into_iter()
        .filter(|s| s["path"].as_str().is_some_and(|p| !reg.iter().any(|(q, _)| q.eq_ignore_ascii_case(p)))).collect();
    Ok(LuaAll { vfs, world, reg_files, reg, content, all, sources, builtins, resources })
}

/// Wraithguard: what each registered Lua script needs on with it (`luacheck::deps`): the scripts
/// that provide the interfaces its mod uses, `@builtins` for OpenMW's own - the Scripts panel turns
/// them on with it (Static 2026-11-23).
#[tauri::command(async)]
fn lua_deps(openmw: Option<String>, state: State) -> Result<String, String> {
    let a = lua_all(openmw, &state)?;
    let reg: Vec<String> = a.reg.iter().map(|(p, _)| p.clone()).collect();
    let builtins: Vec<String> = a.builtins.iter().filter_map(|s| s["path"].as_str().map(str::to_string)).collect();
    Ok(viewcore::luacheck::deps(&a.sources, &reg, &builtins).to_string())
}

/// Wraithguard: where the Lua checker's missing dependencies are, if installed and not turned on
/// (Static 2026-11-24; `viewcore::luafind`). `needs`: `[[kind, name]...]` (kind `interface`,
/// `module` or `global`); `extra`: folders not in `data=` yet (the Load order page's mods folder,
/// scanned). Answers `[{kind, name, found: [{content, path, data, via}]}]`.
#[tauri::command(async)]
fn lua_find(needs: serde_json::Value, extra: Vec<String>, state: State) -> Result<String, String> {
    let (vfs, order) = {
        let app = state.app();
        (app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?, app.order_file.clone())
    };
    let needs: Vec<(String, String)> = needs
        .as_array()
        .ok_or("no needs were given")?
        .iter()
        .filter_map(|n| Some((n.get(0)?.as_str()?.to_string(), n.get(1)?.as_str()?.to_string())))
        .collect();
    let content = viewcore::luascan::content(order.as_deref());
    let extra: Vec<std::path::PathBuf> = extra.iter().map(|d| d.trim()).filter(|d| !d.is_empty()).map(std::path::PathBuf::from).filter(|p| p.is_dir()).collect();
    Ok(viewcore::luafind::find(&needs, &vfs, &content, &extra).to_string())
}

/// Wraithguard: a mod's page, or a search for one, in the person's browser (Static 2026-11-24:
/// "links for missing mods"). Only Nexus Mods' Morrowind pages and modding-openmw.com, https,
/// and only the characters a URL is made of: the page cannot open anything else through this.
#[tauri::command(async)]
fn open_web(url: String) -> Result<(), String> {
    let ok_host = ["https://www.nexusmods.com/morrowind/", "https://www.nexusmods.com/games/morrowind/", "https://modding-openmw.com/"]
        .iter()
        .any(|p| url.starts_with(p));
    let ok_chars = url.chars().all(|c| c.is_ascii_alphanumeric() || "-._~:/?#@!$&()*+,;=%".contains(c));
    if !ok_host || !ok_chars || url.len() > 400 {
        return Err("only a Nexus Mods Morrowind page or modding-openmw.com opens from here".into());
    }
    if std::env::var_os("GARDENFELL_NO_OPEN").is_some() {
        return Ok(());
    }
    viewcore::profiles::show_web(&url)
}

/// Wraithguard: Tools → HTN AI (Static 2026-11-23): what an exported mod needs and whether the
/// setup has it - FluadHTN's OpenMW and MWSE builds in the data folders, and Rubic0n's LuaJIT in
/// the OpenMW install (`viewcore::htn::deps`).
#[tauri::command(async)]
fn htn_deps(openmw: Option<String>, fluad_omw: Option<String>, fluad_mwse: Option<String>, state: State) -> Result<String, String> {
    let (vfs, order) = {
        let app = state.app();
        (app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?, app.order_file.clone())
    };
    let cfg = order.as_deref().filter(|p| viewcore::luascan::is_openmw_cfg(p));
    let jit = lua_resources(openmw, cfg).as_deref().and_then(viewcore::luarun::find_luajit);
    // Static 2026-11-24: the folders chosen on the page (clicking a FluadHTN chip), if any.
    let pick = |s: &Option<String>| s.as_deref().map(str::trim).filter(|s| !s.is_empty()).map(std::path::PathBuf::from);
    let (po, pm) = (pick(&fluad_omw), pick(&fluad_mwse));
    let mut v = viewcore::htn::deps_chosen(&vfs, jit.as_deref(), po.as_deref(), pm.as_deref());
    v["openmw_setup"] = serde_json::Value::Bool(cfg.is_some());
    /* Static 2026-11-23: "its in the customizations toml not the cfg". The data folders the
       customizations TOML (the Load order page's, from Wraithguard's settings) adds, which the
       MOMW configurator writes into openmw.cfg: FluadHTN found there is said to be on its way. */
    let toml = settings_path("")
        .ok()
        .map(|p| toolscore::settings::read(&p))
        .and_then(|s| s.get("customizations").and_then(|x| x.as_str()).map(str::to_string))
        .filter(|p| !p.trim().is_empty());
    if let Some(path) = toml {
        let data: Vec<String> = std::fs::read_to_string(&path)
            .ok()
            .and_then(|t| viewcore::ordercore::inputs::customizations(&t).ok())
            .map(|c| c.data.iter().map(|d| d.value.clone()).collect())
            .unwrap_or_default();
        let mut t = viewcore::htn::in_toml(&data);
        t["path"] = serde_json::Value::String(path);
        let omw = v["omw"].as_bool().unwrap_or(false);
        if !omw && t["omw"].is_string() {
            v["hint"] = serde_json::Value::String(format!(
                "FluadHTN is in your customizations TOML ({}) but not in openmw.cfg yet: run the MOMW configurator (or Export on the Load order page) so openmw.cfg gets its data= line, then reload.",
                t["omw"].as_str().unwrap_or("")
            ));
        }
        v["toml"] = t;
    }
    Ok(v.to_string())
}

/// Wraithguard: an HTN domain the person picked (`*.wghtn.json`), read back.
#[tauri::command(async)]
fn htn_read(path: String) -> Result<String, String> {
    let p = granted::check(&path)?;
    Ok(viewcore::htn::read_domain(&p)?.to_string())
}

/// Wraithguard: the mod Tools → HTN AI made, written into the folder the person picked:
/// `files` is `[[relative path, text]...]`, each below that folder (`viewcore::htn::write_mod`).
#[tauri::command(async)]
fn htn_export(folder: String, files: serde_json::Value) -> Result<String, String> {
    let dir = granted::check(&folder)?;
    let list: Vec<(String, String)> = files
        .as_array()
        .ok_or("no files were given")?
        .iter()
        .filter_map(|f| Some((f.get(0)?.as_str()?.to_string(), f.get(1)?.as_str()?.to_string())))
        .collect();
    let out = viewcore::htn::write_mod(&dir, &list)?;
    Ok(serde_json::json!(out.iter().map(|p| p.display().to_string()).collect::<Vec<_>>()).to_string())
}

#[tauri::command(async)]
fn lua_check(openmw: Option<String>, state: State) -> Result<String, String> {
    use std::collections::BTreeMap;
    let LuaAll { vfs, world, reg_files, reg: _, content, all, sources, builtins, resources } = lua_all(openmw, &state)?;
    let jit = resources.as_deref().and_then(viewcore::luarun::find_luajit);
    // The mods: a content file's scripts together (its first content file), as the by-file mode.
    let mut mods: BTreeMap<String, Vec<(String, Vec<String>)>> = BTreeMap::new();
    for (p, f, files) in &reg_files {
        let k = files.first().cloned().unwrap_or_else(|| p.clone());
        mods.entry(k).or_default().push((p.clone(), f.clone()));
    }
    let scene = viewcore::luacheck::scene();
    // (name, kind, scripts, the start message)
    let mut jobs: Vec<(String, String, Vec<String>, String)> = Vec::new();
    for (name, scripts) in &mods {
        let mut start = all.clone();
        let mut list = builtins.clone();
        list.extend(scripts.iter().map(|(p, f)| serde_json::json!({"path": p, "flags": f.iter().filter(|x| *x != "LOAD").collect::<Vec<_>>()})));
        start["scripts"] = serde_json::Value::Array(list);
        start["mwse"] = serde_json::json!([]);
        start["state"] = scene.clone();
        jobs.push((name.clone(), "openmw".into(), scripts.iter().map(|(p, _)| p.clone()).collect(), start.to_string()));
    }
    for main in all["mwse"].as_array().cloned().unwrap_or_default() {
        let Some(main) = main.as_str() else { continue };
        let mut start = all.clone();
        start["scripts"] = serde_json::json!([]);
        start["mwse"] = serde_json::json!([main]);
        start["state"] = scene.clone();
        let name = main.trim_end_matches("/main.lua").to_string();
        jobs.push((name, "mwse".into(), vec![main.to_string()], start.to_string()));
    }
    let records = std::sync::Arc::new(std::sync::Mutex::new(world.clone().map(viewcore::luarec::Records::of_world)));
    let next = std::sync::atomic::AtomicUsize::new(0);
    LUA_CHECK_STOP.store(false, std::sync::atomic::Ordering::Relaxed);
    let runs: std::sync::Mutex<Vec<(usize, viewcore::luacheck::ModRun)>> = std::sync::Mutex::new(Vec::new());
    std::thread::scope(|sc| {
        for _ in 0..3 {
            sc.spawn(|| loop {
                let i = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                let Some((name, kind, scripts, start)) = jobs.get(i) else { break };
                let mut run = viewcore::luacheck::ModRun { name: name.clone(), kind: kind.clone(), scripts: scripts.clone(), ..Default::default() };
                if LUA_CHECK_STOP.load(std::sync::atomic::Ordering::Relaxed) {
                    run.failed = Some("cancelled".into());
                    if let Ok(mut g) = runs.lock() {
                        g.push((i, run));
                    }
                    continue;
                }
                let collect = |run: &mut viewcore::luacheck::ModRun, a: &str| {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(a) {
                        for l in v["log"].as_array().into_iter().flatten() {
                            let g = |k: &str| l[k].as_str().unwrap_or("").to_string();
                            if matches!(g("kind").as_str(), "error" | "skip") {
                                run.log.push((g("path"), g("kind"), g("text")));
                            }
                        }
                    }
                };
                match lua_worker(jit.as_deref()) {
                    Ok(mut p) => {
                        let recs = records.clone();
                        let files = vfs.clone();
                        p.records = Some(Box::new(move |kinds: &str, id: &str| {
                            if kinds.starts_with('@') {
                                return viewcore::luafiles::answer(&files, kinds, id);
                            }
                            let kinds: Vec<&str> = kinds.split(',').map(str::trim).filter(|k| !k.is_empty()).collect();
                            recs.lock().ok()?.as_mut()?.lookup(&kinds, id)
                        }));
                        match p.call("__wg_start", start, std::time::Duration::from_secs(30)) {
                            Ok(a) => {
                                collect(&mut run, &a);
                                for _ in 0..3 {
                                    match p.call("__wg_step", r#"{"dt":0.2}"#, std::time::Duration::from_secs(15)) {
                                        Ok(a) => collect(&mut run, &a),
                                        Err(e) => {
                                            run.log.push((String::new(), "error".into(), e.trim_start_matches(viewcore::luaproc::STOPPED).trim().to_string()));
                                            break;
                                        }
                                    }
                                }
                            }
                            Err(e) => run.failed = Some(e.trim_start_matches(viewcore::luaproc::STOPPED).trim().to_string()),
                        }
                    }
                    Err(e) => run.failed = Some(e),
                }
                if let Ok(mut g) = runs.lock() {
                    g.push((i, run));
                }
            });
        }
    });
    let mut runs = runs.into_inner().map_err(|e| e.to_string())?;
    runs.sort_by_key(|(i, _)| *i);
    let runs: Vec<viewcore::luacheck::ModRun> = runs.into_iter().map(|(_, r)| r).collect();
    let line = |p: &str, n: usize| sources.get(&p.to_ascii_lowercase()).and_then(|t| t.lines().nth(n.saturating_sub(1))).map(str::to_string);
    let mut report = viewcore::luacheck::report(&runs, &line);
    // The content files each data folder holds a copy of.
    let copies: Vec<(String, Vec<String>)> = content
        .iter()
        .filter(|c| c.to_ascii_lowercase().ends_with(".omwscripts"))
        .map(|c| (c.clone(), vfs.providers(c, &[]).into_iter().map(|(label, _)| label).collect::<Vec<_>>()))
        .collect();
    report["lint"] = viewcore::luacheck::lint(&sources, &copies);
    report["resources"] = serde_json::json!(resources.map(|p| p.display().to_string()));
    Ok(report.to_string())
}

/// The Lua check's stop switch (the jobs panel's Cancel, Static 2026-11-24): the mods not yet
/// started are said as cancelled.
static LUA_CHECK_STOP: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Wraithguard: stops the running Lua check after the mods already running; `true`.
#[tauri::command(async)]
fn lua_check_cancel() -> bool {
    LUA_CHECK_STOP.store(true, std::sync::atomic::Ordering::Relaxed);
    true
}

/// Wraithguard: stops the running mesh write (Mesh optimizer, Check meshes) after the meshes
/// already being written; the rest are said as cancelled. `true`.
#[tauri::command(async)]
fn meshes_cancel() -> bool {
    conflictcore::nif_batch::STOP.store(true, std::sync::atomic::Ordering::Relaxed);
    true
}

/// Wraithguard: a job's output folder in the system's file browser (the jobs panel, Static
/// 2026-11-24). Only a folder (or a file's folder) the person chose this run, as the writes are
/// held to (`granted`): the page cannot open anything else through this.
#[tauri::command(async)]
fn open_path(path: String) -> Result<String, String> {
    let p = std::path::PathBuf::from(path.trim());
    if path.trim().is_empty() || !granted::may_write(&p) {
        return Err("only a folder you chose for a tool's output opens from here".into());
    }
    let dir = if p.is_dir() { p } else { p.parent().map(std::path::Path::to_path_buf).ok_or("that path has no folder")? };
    if !dir.is_dir() {
        return Err(format!("{} is not there", dir.display()));
    }
    if std::env::var_os("GARDENFELL_NO_OPEN").is_none() {
        viewcore::profiles::show_folder(&dir)?;
    }
    Ok(serde_json::json!({"dir": dir.display().to_string()}).to_string())
}

/// Wraithguard: OpenMW's Lua storage file `which` (`player` / `global`): beside openmw.cfg.
fn lua_storage_path(which: &str, state: &State) -> Result<std::path::PathBuf, String> {
    let order = state.app().order_file.clone();
    let cfg = order.as_deref().filter(|p| viewcore::luascan::is_openmw_cfg(p)).ok_or("Not an OpenMW setup: there is no Lua storage to read.")?;
    let name = match which {
        "player" => "player_storage.bin",
        "global" => "global_storage.bin",
        _ => return Err(format!("no such storage: {which}")),
    };
    Ok(cfg.parent().ok_or("openmw.cfg has no folder")?.join(name))
}

/// Wraithguard: the settings OpenMW keeps for Lua mods (Tools → Lua settings; Static
/// 2026-11-23): `{player: {path, sections}, global: {path, sections}}`, each file's sections as
/// `luafiles::storage_json` reads them (null where there is no file).
#[tauri::command(async)]
fn lua_settings_read(state: State) -> Result<String, String> {
    let mut out = serde_json::Map::new();
    for which in ["player", "global"] {
        let p = lua_storage_path(which, &state)?;
        let sections = std::fs::read(&p).ok().and_then(|b| viewcore::luafiles::storage_json(&b));
        out.insert(which.into(), serde_json::json!({"path": p.display().to_string(), "sections": sections, "backup": p.with_extension("bin.wg-backup").exists()}));
    }
    Ok(serde_json::Value::Object(out).to_string())
}

/// Wraithguard: one Lua setting changed in OpenMW's storage file (`value` null: taken out). The
/// file written only when it reads back as exactly the settings meant (`luafiles::storage_set`);
/// the original kept once as `<file>.wg-backup` before the first change; written to a new file
/// and moved over the old, so a failure leaves the old one whole.
#[tauri::command(async)]
fn lua_settings_write(which: String, section: String, key: String, value: serde_json::Value, state: State) -> Result<String, String> {
    let p = lua_storage_path(&which, &state)?;
    let old = std::fs::read(&p).map_err(|e| format!("{}: {e}", p.display()))?;
    let new = viewcore::luafiles::storage_set(&old, &section, &key, value)?;
    let backup = p.with_extension("bin.wg-backup");
    if !backup.exists() {
        std::fs::write(&backup, &old).map_err(|e| format!("the backup {}: {e}", backup.display()))?;
    }
    let tmp = p.with_extension("bin.wg-new");
    std::fs::write(&tmp, &new).map_err(|e| format!("{}: {e}", tmp.display()))?;
    std::fs::rename(&tmp, &p).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        format!("{}: {e}", p.display())
    })?;
    Ok(serde_json::json!({"path": p.display().to_string(), "backup": backup.display().to_string()}).to_string())
}

/// Wraithguard: the record index `lua_record` keeps for the world it was made for.
type LuaRecordIndex = Option<(usize, viewcore::luarec::Records)>;
static LUA_RECORDS: std::sync::Mutex<LuaRecordIndex> = std::sync::Mutex::new(None);

/// Wraithguard: a record as OpenMW's Lua gives it to a script (`types.X.records[id]`,
/// `viewcore::luarec`) - the record dialog's "As Lua sees it" (Static 2026-11-23). Null for a
/// kind the scripts have no records of. The index is kept while the same world is loaded.
#[tauri::command(async)]
fn lua_record(tag: String, id: String, state: State) -> Result<String, String> {
    let w = state.app().world.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let key = std::sync::Arc::as_ptr(&w) as usize;
    let mut g = LUA_RECORDS.lock().map_err(|e| e.to_string())?;
    if g.as_ref().map(|(k, _)| *k) != Some(key) {
        *g = Some((key, viewcore::luarec::Records::of_world(w)));
    }
    let r = g.as_mut().and_then(|(_, r)| r.lookup(&[tag.as_str()], &id));
    Ok(r.unwrap_or_else(|| "null".into()))
}

/// Wraithguard: the OpenMW resources folder the Preview's Lua runs on (its built-ins and fonts).
static LUA_RESOURCES: std::sync::Mutex<Option<std::path::PathBuf>> = std::sync::Mutex::new(None);

/// Wraithguard: OpenMW's own font for the windows Lua scripts make (`ui.create`): its
/// resources' MysticCards, as the game draws them. Empty when no resources are known.
#[tauri::command(async)]
fn lua_ui_font() -> Result<tauri::ipc::Response, String> {
    let r = LUA_RESOURCES.lock().map_err(|e| e.to_string())?.clone();
    let bytes = r.and_then(|r| std::fs::read(r.join("vfs").join("fonts").join("MysticCards.ttf")).ok()).unwrap_or_default();
    Ok(tauri::ipc::Response::new(bytes))
}

/// Wraithguard: where a spell's bolt first meets the scene (`73_wg_scripts.js` `wallAhead`). The page sends the
/// segment (world units) and the few objects whose box it crosses - each key, model and the renderer's 3x4
/// matrix - and the scene's `origin`; this places their collision (`collision_tris`) and casts against it and,
/// outside, the land, the way `nearby.castRay` does but on a collider of its own: the Lua's (`COLLIDER`) exists
/// only while OpenMW Lua runs. Actors are the page's (a cylinder each), the water is not hit. Answers
/// `{"hit": false}` or `{"hit": true, "dist": units from the start, "key": the object's, null for the land}`.
#[tauri::command(async)]
fn scene_bolt_ray(args: String, state: State) -> Result<String, String> {
    use serde_json::Value;
    let v: Value = serde_json::from_str(&args).map_err(|e| format!("the bolt's ray did not read: {e}"))?;
    let vec3 = |k: &str| -> Option<[f64; 3]> {
        let a = v.get(k)?.as_array()?;
        Some([a.first()?.as_f64()?, a.get(1)?.as_f64()?, a.get(2)?.as_f64()?])
    };
    let (a, b) = (vec3("a").ok_or("no start")?, vec3("b").ok_or("no end")?);
    let origin = v.get("origin").and_then(Value::as_array).map_or([0.0, 0.0], |o| {
        [o.first().and_then(Value::as_f64).unwrap_or(0.0) as f32, o.get(1).and_then(Value::as_f64).unwrap_or(0.0) as f32]
    });
    let exterior = v.get("exterior").and_then(Value::as_bool).unwrap_or(false);
    let (vfs, world) = {
        let app = state.app();
        (app.vfs.clone(), app.world.clone())
    };
    let mut shapes = Vec::new();
    if let Some(vfs) = vfs {
        for o in v.get("objects").and_then(Value::as_array).into_iter().flatten() {
            let (Some(key), Some(model), Some(m)) =
                (o.get("key").and_then(Value::as_str), o.get("model").and_then(Value::as_str), o.get("m").and_then(Value::as_array))
            else {
                continue;
            };
            let mut mm = [0f32; 12];
            for (i, x) in m.iter().take(12).enumerate() {
                mm[i] = x.as_f64().unwrap_or(0.0) as f32;
            }
            if let Some(t) = collision_tris(&vfs, world.as_deref(), model) {
                shapes.push((key.to_string(), viewcore::luarun::Shape::placed(&t, &mm, origin, true)));
            }
        }
    }
    Ok(bolt_cast(shapes, world, exterior, a, b))
}

/// The first thing the segment `a` to `b` meets among `shapes` (the World and Door types) and, `exterior`, the land of
/// `world`: `scene_bolt_ray`'s answer.
fn bolt_cast(shapes: Vec<(String, viewcore::luarun::Shape)>, world: Option<std::sync::Arc<World>>, exterior: bool, a: [f64; 3], b: [f64; 3]) -> String {
    use viewcore::luarun::{collision_type as ct, Collider};
    let col = Collider { shapes: shapes.into_iter().collect(), world, exterior, ..Default::default() };
    match col.cast(a, b, None, ct::WORLD | ct::DOOR | ct::HEIGHT_MAP) {
        Some((p, _, key)) => {
            let dist = ((p[0] - a[0]).powi(2) + (p[1] - a[1]).powi(2) + (p[2] - a[2]).powi(2)).sqrt();
            serde_json::json!({ "hit": true, "dist": dist, "key": key }).to_string()
        }
        None => serde_json::json!({ "hit": false }).to_string(),
    }
}

/// Wraithguard: one frame of the Preview's OpenMW Lua: what changed in the scene in (JSON,
/// `luarun.lua`'s `__wg_step`), `{effects, log, status}` out.
#[tauri::command(async)]
fn lua_run_step(frame: String, state: State) -> Result<String, String> {
    let t0 = std::time::Instant::now();
    let delta = lua_collision(&frame, &state);
    let mut g = LUA_RUN.lock().map_err(|e| e.to_string())?;
    let run = g.as_mut().ok_or("OpenMW Lua is not running")?;
    // The worker's copy of the collision, brought up to date before the frame (its rays are its own).
    if let Some(d) = delta {
        run.send_col(&d);
    }
    let col = t0.elapsed().as_secs_f64() * 1000.0;
    let t1 = std::time::Instant::now();
    let got = run.call("__wg_step", &frame, LUA_STEP_LIMIT);
    let call = t1.elapsed().as_secs_f64() * 1000.0;
    // A worker that was stopped is let go: the next start makes a new one.
    if !run.alive() {
        *g = None;
    }
    got.map(|a| lua_host_times(a, col, call, g.as_ref().map_or(0.0, |r| r.last_ms)))
        .map_err(|e| e.replacen(viewcore::luaproc::STOPPED, "", 1).trim().to_string())
}

/// The step's answer with the program's part of its time in front (Static 2026-11-24, "cut the
/// OpenMW Lua round-trip latency"): `host: {col, call, worker}` in ms - the collision brought up
/// to date, the call to the worker, and the call's time inside the worker - for the performance
/// report's split of the round trip. Put in as text: the answer is not read again here.
fn lua_host_times(a: String, col: f64, call: f64, worker: f64) -> String {
    let Some(rest) = a.strip_prefix('{') else { return a };
    let sep = if rest.trim_start().starts_with('}') { "" } else { "," };
    format!("{{\"host\":{{\"col\":{col:.3},\"call\":{call:.3},\"worker\":{worker:.3}}}{sep}{rest}")
}

/// Wraithguard: each mesh's collision triangles, read once while the Lua runs (`None`: the
/// mesh has no collision, or could not be read).
static LUA_SHAPES: std::sync::Mutex<Option<std::collections::HashMap<String, Option<std::sync::Arc<Vec<[f32; 3]>>>>>> = std::sync::Mutex::new(None);

/// Wraithguard: a mesh's collision triangles in its own units (three vertices each), read
/// once: `None` for a mesh with no collision (or one that cannot be read). The collision
/// the first-person body walks on, `nearby.castRay` casts against and the Physics drop
/// falls onto.
fn collision_tris(vfs: &Vfs, w: Option<&World>, model: &str) -> Option<std::sync::Arc<Vec<[f32; 3]>>> {
    let mut cache = LUA_SHAPES.lock().ok()?;
    let cache = cache.get_or_insert_with(Default::default);
    cache
        .entry(model.to_ascii_lowercase())
        .or_insert_with(|| {
            let b = collision_payload(vfs, w, model).ok()?;
            // GDCL, the shape (0 hull, 1 the visible mesh, 2 none), the count, the floats.
            if b.len() < 9 || b[4] == 2 {
                return None;
            }
            let n = u32::from_le_bytes([b[5], b[6], b[7], b[8]]) as usize;
            let f: Vec<f32> = b[9..].as_chunks::<4>().0.iter().map(|c| f32::from_le_bytes(*c)).collect();
            Some(std::sync::Arc::new(f.as_chunks::<3>().0.iter().take(n * 3).copied().collect()))
        })
        .clone()
}

/// Wraithguard: the collision `nearby.castRay` casts against, kept to the frame the page
/// sent: each object with a `model` and the renderer's matrix `m` placed (plus the scene's
/// `origin`), one sent as `false` taken out, `enabled` followed; the land counted while
/// the player is outside.
/// Static 2026-11-23: also what changed, for the Lua worker's own copy (`luarun::Collider::apply`'s
/// form): the models' triangles once each (`LUA_SENT`), the objects' placings, the land of the
/// squares around the player. None when nothing did.
fn lua_collision(frame: &str, state: &State) -> Option<serde_json::Value> {
    use serde_json::{json, Map, Value};
    let v = serde_json::from_str::<Value>(frame).ok()?;
    let mut col = viewcore::luarun::COLLIDER.lock().ok()?;
    let col = col.as_mut()?;
    let mut sent = LUA_SENT.lock().ok()?;
    let mut out = Map::new();
    if let Some(ext) = v.pointer("/player/cell/ext").and_then(Value::as_bool) {
        col.exterior = ext;
        // The sea outside; an interior's water when the page says it has some.
        col.water = if ext { Some(0.0) } else { v.pointer("/player/cell/water").and_then(Value::as_f64) };
        out.insert("exterior".into(), json!(ext));
        out.insert("water".into(), json!(col.water));
        // The land around the player, each square once.
        if let (true, Some(gx), Some(gy), Some(w)) = (ext, v.pointer("/player/cell/gx").and_then(Value::as_i64), v.pointer("/player/cell/gy").and_then(Value::as_i64), col.world.clone()) {
            let mut lands = Vec::new();
            for dx in -2..=2 {
                for dy in -2..=2 {
                    let g = (gx as i32 + dx, gy as i32 + dy);
                    if sent.lands.insert(g) {
                        if let Some(l) = w.lands.get(&g) {
                            lands.push(json!([g.0, g.1, viewcore::luarun::f32s_b64(&l.heights[..])]));
                        }
                    }
                }
            }
            if !lands.is_empty() {
                out.insert("lands".into(), Value::Array(lands));
            }
        }
    }
    let mut models = Map::new();
    let mut placed = Map::new();
    let finish = |out: &mut Map<String, Value>, models: Map<String, Value>, placed: Map<String, Value>| {
        if !models.is_empty() {
            out.insert("models".into(), Value::Object(models));
        }
        if !placed.is_empty() {
            out.insert("objects".into(), Value::Object(placed));
        }
    };
    let Some(objs) = v.get("objects").and_then(Value::as_object) else {
        finish(&mut out, models, placed);
        return (!out.is_empty()).then_some(Value::Object(out));
    };
    let origin = v.get("origin").and_then(serde_json::Value::as_array).map(|o| [o.first().and_then(serde_json::Value::as_f64).unwrap_or(0.0) as f32, o.get(1).and_then(serde_json::Value::as_f64).unwrap_or(0.0) as f32]).unwrap_or([0.0, 0.0]);
    let (vfs, world) = { let app = state.app(); (app.vfs.clone(), app.world.clone()) };
    let Some(vfs) = vfs else {
        finish(&mut out, models, placed);
        return (!out.is_empty()).then_some(Value::Object(out));
    };
    for (k, o) in objs {
        if o.is_boolean() {
            col.shapes.remove(k);
            placed.insert(k.clone(), json!(false));
            continue;
        }
        let enabled = o.get("enabled").and_then(Value::as_bool).unwrap_or(true);
        let (Some(model), Some(m)) = (o.get("model").and_then(Value::as_str), o.get("m").and_then(Value::as_array)) else {
            if let Some(sh) = col.shapes.get_mut(k) {
                sh.enabled = enabled;
            }
            placed.insert(k.clone(), json!({"enabled": enabled}));
            continue;
        };
        let mut mm = [0f32; 12];
        for (i, x) in m.iter().take(12).enumerate() {
            mm[i] = x.as_f64().unwrap_or(0.0) as f32;
        }
        match collision_tris(&vfs, world.as_deref(), model) {
            Some(t) => {
                let mut sh = viewcore::luarun::Shape::placed(&t, &mm, origin, enabled);
                sh.kind = viewcore::luarun::collision_type::of_tag(o.get("tag").and_then(Value::as_str).unwrap_or(""));
                if sent.models.insert(model.to_ascii_lowercase()) {
                    let flat: Vec<f32> = t.iter().flatten().copied().collect();
                    models.insert(model.to_ascii_lowercase(), json!(viewcore::luarun::f32s_b64(&flat)));
                }
                placed.insert(k.clone(), json!({"model": model.to_ascii_lowercase(), "m": mm, "origin": origin, "enabled": enabled, "kind": sh.kind}));
                col.shapes.insert(k.clone(), sh);
            }
            None => {
                col.shapes.remove(k);
                placed.insert(k.clone(), json!(false));
            }
        }
    }
    finish(&mut out, models, placed);
    (!out.is_empty()).then_some(Value::Object(out))
}

/// What the current Lua worker has been sent of the collision (`lua_collision`): each model's
/// triangles and each land square once. Emptied when a worker starts.
#[derive(Default)]
struct LuaSent {
    models: std::collections::HashSet<String>,
    lands: std::collections::HashSet<(i32, i32)>,
}
static LUA_SENT: std::sync::LazyLock<std::sync::Mutex<LuaSent>> = std::sync::LazyLock::new(Default::default);

/// Wraithguard: `phys_drop`'s request, read from bytes (`WGTB`, `WgPhysics.pack` in
/// 76_wg_physics.js; Static 2026-11-17: JSON only where it is needed - a body's triangles and
/// the ground's 65 x 65 heights per square were JSON text):
///
/// - `settings` `dddduuudd`: gravity, friction, bounce, seconds, drop only, hollow, exterior,
///   the scene's origin x y
/// - `bodies` `ssFF`: key, model, its matrix (12), its drawn triangles (nine numbers each)
/// - `statics` `sF`: model, matrix
/// - `land` `iiuF`: gx, gy, the page has its ground 0/1 (0: none, the square is bare), the
///   65 x 65 heights
struct PhysRequest {
    gravity: f32,
    friction: f32,
    bounce: f32,
    seconds: f32,
    drop_only: bool,
    hollow: bool,
    exterior: bool,
    origin: [f32; 2],
    bodies: Vec<(String, String, [f32; 12], Vec<f32>)>,
    statics: Vec<(String, [f32; 12])>,
    land: Vec<(i32, i32, Option<Vec<f32>>)>,
    /// The kinetic event (none: a plain drop): a blast at a point, the bodies' starting speed
    /// (a throw), and whether the objects around move too.
    blast: Option<([f32; 3], f32, f32)>,
    throw: [f32; 3],
    /// The objects around that move when struck (`key`, `id`, `model`, matrix), unless the
    /// blacklist holds them; those it holds are fixed, as statics are.
    near: Vec<(String, String, String, [f32; 12])>,
    blacklist: viewcore::physcore::Blacklist,
}

impl PhysRequest {
    fn read(b: &[u8]) -> Result<PhysRequest, String> {
        use viewcore::wgtb::{read, rows};
        let t = read(b).map_err(|e| format!("the drop's request: {e}"))?;
        // Each table with the columns this reads, or none: a different layout is an error,
        // not a guess.
        for (name, cols) in [("settings", "dddduuudd"), ("bodies", "ssFF"), ("statics", "sF"), ("land", "iiuF"), ("kinetic", "udddddddd"), ("near", "sssF"), ("blacklist", "ss")] {
            if let Some(x) = t.iter().find(|x| x.name == name).filter(|x| x.cols != cols) {
                return Err(format!("the drop's request: {name} has columns {}, not {cols}", x.cols));
            }
        }
        let mat = |v: &viewcore::wgtb::Val| {
            let mut m = [0f32; 12];
            for (i, x) in v.floats().iter().take(12).enumerate() {
                m[i] = *x;
            }
            m
        };
        let s = rows(&t, "settings").first().ok_or("the drop's request has no settings")?;
        let n = |i: usize| s.get(i).map_or(0.0, |v| v.num());
        Ok(PhysRequest {
            gravity: n(0) as f32,
            friction: n(1) as f32,
            bounce: n(2) as f32,
            seconds: n(3) as f32,
            drop_only: n(4) != 0.0,
            hollow: n(5) != 0.0,
            exterior: n(6) != 0.0,
            origin: [n(7) as f32, n(8) as f32],
            bodies: rows(&t, "bodies").iter().map(|r| (r[0].str().to_string(), r[1].str().to_string(), mat(&r[2]), r[3].floats().to_vec())).collect(),
            statics: rows(&t, "statics").iter().map(|r| (r[0].str().to_string(), mat(&r[1]))).collect(),
            land: rows(&t, "land")
                .iter()
                .map(|r| (r[0].num() as i32, r[1].num() as i32, (r[2].num() != 0.0).then(|| r[3].floats().to_vec())))
                .collect(),
            blast: rows(&t, "kinetic").first().filter(|k| k[0].num() != 0.0).map(|k| {
                ([k[1].num() as f32, k[2].num() as f32, k[3].num() as f32], k[4].num() as f32, k[5].num() as f32)
            }),
            throw: rows(&t, "kinetic").first().map_or([0.0; 3], |k| [k[6].num() as f32, k[7].num() as f32, k[8].num() as f32]),
            near: rows(&t, "near").iter().map(|r| (r[0].str().to_string(), r[1].str().to_string(), r[2].str().to_string(), mat(&r[3]))).collect(),
            blacklist: {
                let mut b = viewcore::physcore::Blacklist::default();
                for r in rows(&t, "blacklist") {
                    let v = r[1].str().trim().to_string();
                    match r[0].str() {
                        "pattern" if !v.is_empty() => b.patterns.push(v),
                        "tag" if !v.is_empty() => b.tags.push(v.to_uppercase()),
                        "size" => b.max_size = v.parse().unwrap_or(0.0),
                        _ => {}
                    }
                }
                b
            },
        })
    }
}

/// Wraithguard: the Editor's Physics drop (`physcore`): the `bodies` fall onto the
/// `statics` and, outside, the land, until they rest or `seconds` runs out. The request
/// is bytes (`PhysRequest`, read from `WgPhysics.pack`): the bodies, statics, origin,
/// exterior, land and settings, each `m` the renderer's matrix (3x4, rows) in the scene's frame. A body's
/// `tris` (its drawn triangles, nine numbers each) stand in for a mesh with no collision;
/// `land` is the ground as the page has it (the Land view's strokes not yet kept), a
/// square's 65 x 65 heights, `null` for none - the load order's for squares not given. Answers `{frames: [[[x, y, z, rx,
/// ry, rz]]], seconds, settled, skipped}`, positions in the world's units - as bytes (`WGTB`,
/// Static 2026-11-17: JSON only where it is needed; every frame of every body): `head` `duu`
/// (seconds, settled 0/1, frame count), `poses` `udddddd` (its frame, x y z, rx ry
/// rz; a frame's bodies in order) and `skipped` `s`. Read by `WgPhysics.readDrop`.
///
/// Kinetic events (2026-11-18): `kinetic` `udddddddd` (a blast 0/1, its point x y z in the
/// world, its reach and strength; the bodies' starting velocity x y z, a throw), `near` `sssF`
/// (key, id, model, matrix: the objects around that move when struck) and `blacklist` `ss`
/// (`pattern`, `tag` or `size`, and its value; `physcore::Blacklist`). A near object the
/// blacklist holds, by its mesh, its record's type (`record_where`) or its collision's widest
/// side, or one with no collision, is ground; the rest are bodies after the ones asked for.
/// The answer adds `keys` `s` (every body's key, in the poses' order) and `fixed` `ss` (a near
/// object held, and why).
#[tauri::command(async)]
fn phys_drop(request: tauri::ipc::Request<'_>, state: State) -> Result<tauri::ipc::Response, String> {
    use viewcore::physcore::{self as pc, glam_mat3_from_rows};
    let req = PhysRequest::read(raw_body(&request)?)?;
    let (vfs, world) = {
        let app = state.app();
        (app.vfs.clone().ok_or_else(|| viewcore::msg!("eng.no_install"))?, app.world.clone())
    };
    let origin = req.origin;
    let settings = pc::Settings {
        gravity: req.gravity,
        friction: req.friction.clamp(0.0, 2.0),
        restitution: req.bounce.clamp(0.0, 1.0),
        max_seconds: req.seconds.clamp(0.1, 30.0),
        drop_only: req.drop_only,
        fps: 30.0,
        hollow: req.hollow,
        blast: req.blast.map(|(at, radius, strength)| pc::Blast { at, radius, strength: strength.clamp(0.0, 20000.0) }),
    };
    // The bodies: their collision's points, where they stand in the world, turned and scaled.
    let mut bodies = Vec::new();
    let (mut lo, mut hi) = ([f32::MAX; 2], [f32::MIN; 2]);
    for (key, model, m, tris) in &req.bodies {
        let (key, model, m) = (key.as_str(), model.as_str(), *m);
        let scale = (m[0] * m[0] + m[4] * m[4] + m[8] * m[8]).sqrt().max(1e-6);
        let rot = pc::angles(glam_mat3_from_rows([[m[0] / scale, m[1] / scale, m[2] / scale], [m[4] / scale, m[5] / scale, m[6] / scale], [m[8] / scale, m[9] / scale, m[10] / scale]]));
        let pos = [m[3] + origin[0], m[7] + origin[1], m[11]];
        // Its collision; for a mesh with none (marked so, or nothing in it collides), what is drawn.
        let points = collision_tris(&vfs, world.as_deref(), model).map(|t| t.to_vec()).unwrap_or_else(|| tris.as_chunks::<3>().0.to_vec());
        for k in 0..2 {
            lo[k] = lo[k].min(pos[k]);
            hi[k] = hi[k].max(pos[k]);
        }
        bodies.push(pc::Body { key: key.to_string(), points, pos, rot, scale, vel: req.throw });
    }
    // The objects around that join in, unless the blacklist holds them (`fixed`: why); held,
    // or with no collision to move by, they stay as ground.
    let mut fixed: Vec<(String, String)> = Vec::new();
    let mut held: Vec<(String, [f32; 12])> = Vec::new();
    for (key, id, model, m) in &req.near {
        let Some(t) = collision_tris(&vfs, world.as_deref(), model) else {
            held.push((model.clone(), *m));
            fixed.push((key.clone(), "it has no collision to move by".into()));
            continue;
        };
        let scale = (m[0] * m[0] + m[4] * m[4] + m[8] * m[8]).sqrt().max(1e-6);
        let (lo3, hi3) = t.iter().fold(([f32::MAX; 3], [f32::MIN; 3]), |(mut l, mut h), p| {
            for k in 0..3 {
                l[k] = l[k].min(p[k]);
                h[k] = h[k].max(p[k]);
            }
            (l, h)
        });
        let size = (0..3).map(|k| hi3[k] - lo3[k]).fold(0.0f32, f32::max) * scale;
        let tag = world
            .as_ref()
            .and_then(|w| w.record_where.get(&id.to_ascii_lowercase()).and_then(|d| d.last().map(|(_, t)| tag_text(t))))
            .unwrap_or_default();
        if let Some(why) = req.blacklist.holds(model, &tag, size) {
            held.push((model.clone(), *m));
            fixed.push((key.clone(), why));
            continue;
        }
        let rot = pc::angles(glam_mat3_from_rows([[m[0] / scale, m[1] / scale, m[2] / scale], [m[4] / scale, m[5] / scale, m[6] / scale], [m[8] / scale, m[9] / scale, m[10] / scale]]));
        let pos = [m[3] + origin[0], m[7] + origin[1], m[11]];
        for k in 0..2 {
            lo[k] = lo[k].min(pos[k]);
            hi[k] = hi[k].max(pos[k]);
        }
        bodies.push(pc::Body { key: key.clone(), points: t.to_vec(), pos, rot, scale, vel: [0.0; 3] });
    }
    if bodies.is_empty() {
        return Err(if req.near.is_empty() {
            "Nothing to drop: select objects in the render window".into()
        } else {
            format!("Nothing can move: the {} object(s) in reach are all held by the blacklist or have no collision", req.near.len())
        });
    }
    // What they fall onto: the other objects' collision, placed, and the land around them.
    let mut statics = Vec::new();
    for (model, m) in req.statics.iter().chain(&held) {
        if let Some(t) = collision_tris(&vfs, world.as_deref(), model) {
            statics.push(pc::Static { tris: viewcore::luarun::Shape::placed(&t, m, origin, true).tris });
        }
    }
    if req.exterior {
        // The page's ground first: the Land view's strokes are in it before they are kept.
        let given: std::collections::HashMap<(i32, i32), Option<Vec<f32>>> =
            req.land.iter().map(|(gx, gy, h)| ((*gx, *gy), h.clone().filter(|h| h.len() == 65 * 65))).collect();
        let reach = 8192.0;
        let cell = |v: f32| (v / 8192.0).floor() as i32;
        for gx in cell(lo[0] - reach)..=cell(hi[0] + reach) {
            for gy in cell(lo[1] - reach)..=cell(hi[1] + reach) {
                let tris = match given.get(&(gx, gy)) {
                    Some(Some(h)) => pc::land_tris((gx, gy), h),
                    Some(None) => pc::flat_square((gx, gy)),
                    None => match world.as_ref().and_then(|w| w.lands.get(&(gx, gy))) {
                        Some(l) => pc::land_tris((gx, gy), &l.heights[..]),
                        None => pc::flat_square((gx, gy)),
                    },
                };
                statics.push(pc::Static { tris });
            }
        }
    }
    let out = pc::drop(&statics, &bodies, &settings);
    let mut tb = Tables::new();
    tb.table("head", "duu", 1);
    tb.d(out.seconds as f64).u(out.settled as u64).u(out.frames.len() as u64);
    tb.table("poses", "udddddd", out.frames.iter().map(|fr| fr.len()).sum());
    for (i, fr) in out.frames.iter().enumerate() {
        for (p, r) in fr {
            // Each f32 widened, as serde_json wrote it.
            tb.u(i as u64);
            for v in p.iter().chain(r.iter()) {
                tb.d(*v as f64);
            }
        }
    }
    tb.table("skipped", "s", out.skipped.len());
    for k in &out.skipped {
        tb.s(k);
    }
    // The bodies in the order of each frame's poses (the ones asked for, then the objects
    // around that joined in), and the objects around the blacklist held, with why.
    tb.table("keys", "s", bodies.len());
    for b in &bodies {
        tb.s(&b.key);
    }
    tb.table("fixed", "ss", fixed.len());
    for (k, why) in &fixed {
        tb.s(k).s(why);
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// Wraithguard: the Preview's OpenMW Lua stopped and its state dropped.
#[tauri::command(async)]
fn lua_run_stop() -> Result<String, String> {
    *LUA_RUN.lock().map_err(|e| e.to_string())? = None;
    if let Ok(mut c) = viewcore::luarun::COLLIDER.lock() {
        *c = None;
    }
    if let Ok(mut c) = LUA_SHAPES.lock() {
        *c = None;
    }
    Ok("{}".into())
}

/// Wraithguard: the game state an OpenMW save (or a Morrowind `.ess`) holds, for the Dialogue window's In game tab
/// (`toolscore::save::game_state`): `{name, sex, race, class, level, factions: [[id, rank]],
/// globals: [{name, kind, value}], journal: [[quest, index]]}`.
/* Wraithguard: as bytes (`WGTB`, Static 2026-11-17: JSON only where it is needed): `save` `ssssi`
   (name, sex, race, class, level), `factions` `si`, `globals` `ssd` (name, kind, value),
   `journal` `si`, `inventory` `si` and `bounty` `i` and, from a Morrowind save, `pcflags` `i` (the player's flag word), `equipped`
   `s` (the ids of what the player has equipped), `known_spells` `s` (the spells, powers, abilities and afflictions it has),
   `charges` `sd` (an item's id and the charge its enchantment has left), `stolen` `sus` (an item, 1 for a faction, the
   owner it was stolen from) and `place` `sddddddi` (the cell's name, x y z, the rotation's x y z in radians,
   and 1 interior, 0 exterior, -1 when the save does not say). Read by `WgScripts.readSave` (73_wg_scripts.js). */
#[tauri::command(async)]
fn dialogue_state_from_save(path: String) -> Result<tauri::ipc::Response, String> {
    let data = std::fs::read(&path).map_err(|e| format!("{path}: {e}"))?;
    let g = toolscore::save::game_state(&data)?;
    let mut tb = Tables::new();
    tb.table("save", "ssssi", 1);
    tb.s(&g.name).s(&g.sex).s(&g.race).s(&g.class).i(g.level as i64);
    for (name, list) in [("factions", &g.factions), ("journal", &g.journal), ("inventory", &g.inventory)] {
        tb.table(name, "si", list.len());
        for (k, v) in list {
            tb.s(k).i(*v as i64);
        }
    }
    tb.table("globals", "ssd", g.globals.len());
    for (n, k, v) in &g.globals {
        tb.s(n).s(&k.to_string()).d(*v as f64);
    }
    // Wraithguard: the player's bounty (GetPCCrimeLevel; the Preview's guards and arrest read it).
    tb.table("bounty", "i", 1);
    tb.i(g.bounty as i64);
    // The player's flag word, from a Morrowind save only (an OpenMW save has none): the Preview reads bit 0x400, the guards' bounty-suspended byte.
    if let Some(flags) = g.pc_flags {
        tb.table("pcflags", "i", 1);
        tb.i(i64::from(flags));
    }
    // What the player has equipped and where the player stands (a Morrowind save; Play's "From a save" starts there).
    if !g.equipped.is_empty() {
        tb.table("equipped", "s", g.equipped.len());
        for id in &g.equipped {
            tb.s(id);
        }
    }
    // What the player knows, the charge its enchanted things have left, and what it stole from whom (Play).
    if !g.spells.is_empty() {
        tb.table("known_spells", "s", g.spells.len());
        for id in &g.spells {
            tb.s(id);
        }
    }
    if !g.charges.is_empty() {
        tb.table("charges", "sd", g.charges.len());
        for (id, left) in &g.charges {
            tb.s(id).d(f64::from(*left));
        }
    }
    if !g.stolen.is_empty() {
        tb.table("stolen", "sus", g.stolen.len());
        for (id, faction, owner) in &g.stolen {
            tb.s(id).u(u64::from(*faction)).s(owner);
        }
    }
    if let Some(p) = &g.place {
        tb.table("place", "sddddddi", 1);
        tb.s(&p.cell);
        for v in p.pos.iter().chain(&p.rot) {
            tb.d(f64::from(*v));
        }
        tb.i(p.interior.map_or(-1, i64::from));
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// Wraithguard: the player's stats from an OpenMW save or a Morrowind `.ess`, for the first-person body
/// (`toolscore::save::player_stats`): `{name, skills: [27], attributes: [8], fatigue: [cur, max]}`, and from a Morrowind save
/// `health`, `magicka` (`[cur, max]`), `level`, `race`, `class` and `female` (null otherwise).
#[tauri::command(async)]
fn walk_player_from_save(path: String) -> Result<String, String> {
    let data = std::fs::read(&path).map_err(|e| format!("{path}: {e}"))?;
    let p = toolscore::save::player_stats(&data)?;
    let pair = |v: Option<(f32, f32)>| v.map(|(a, b)| [a, b]);
    Ok(serde_json::json!({"name": p.name, "skills": p.skills, "attributes": p.attributes, "fatigue": [p.fatigue.0, p.fatigue.1],
        "health": pair(p.health), "magicka": pair(p.magicka), "level": p.level, "race": p.race, "class": p.class, "female": p.female})
    .to_string())
}

/* Wraithguard: requests whose body is raw bytes (the page's `Engine.send`, Static 2026-11-17:
   JSON only where it is needed), and the headers that say what the bytes are for -
   percent-encoded by the page, so a path in any script survives a header. */

/// A raw request's bytes; a JSON one is an error naming the way to call it.
fn raw_body<'r>(request: &'r tauri::ipc::Request<'_>) -> Result<&'r [u8], String> {
    match request.body() {
        tauri::ipc::InvokeBody::Raw(b) => Ok(b),
        _ => Err("this command takes bytes (Engine.send), not JSON".into()),
    }
}

/// A raw request's header, percent-decoded (`encodeURIComponent` on the page).
fn header(request: &tauri::ipc::Request<'_>, name: &str) -> Option<String> {
    let v = request.headers().get(name)?.to_str().ok()?;
    let b = v.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        let hex = |c: u8| (c as char).to_digit(16);
        match (b[i], b.get(i + 1).copied().and_then(hex), b.get(i + 2).copied().and_then(hex)) {
            (b'%', Some(h), Some(l)) => {
                out.push((h * 16 + l) as u8);
                i += 3;
            }
            (c, _, _) => {
                out.push(c);
                i += 1;
            }
        }
    }
    String::from_utf8(out).ok()
}

/// Wraithguard: writes the request's bytes (a screenshot for the report bundle) to the path
/// in its `x-path` header. It was `write_b64`, the bytes as base64 inside JSON.
#[tauri::command(async)]
fn write_bytes(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let path = header(&request, "x-path").filter(|p| !p.is_empty()).ok_or("no path to write to (x-path)")?;
    write_path_whole(&path, raw_body(&request)?)
}

/* ---- the viewer profile (Wraithguard) ---------------------------------------------

   The cell viewer has one profile: Wraithguard's. The setup itself (data paths, load
   order) always comes from Wraithguard as the openmw.cfg it writes for each launch;
   this file keeps only the viewer's own preferences (lighting, sky, effects, camera),
   in the profile TOML the preview settings already speak. Wraithguard names the file
   with `--prefs`; without it, it sits beside the program. */

fn viewer_prefs_path() -> Result<PathBuf, String> {
    if let Some(p) = std::env::var_os("WRAITHGUARD_VIEWER_PREFS") {
        return Ok(PathBuf::from(p));
    }
    Ok(app_dir()?.join("wraithguard_cellviewer.profile.json"))
}

/// The viewer profile's text; a fresh one when there is no file yet.
#[tauri::command(async)]
fn viewer_profile_read() -> Result<String, String> {
    let p = viewer_prefs_path()?;
    match std::fs::read_to_string(&p) {
        Ok(t) => Ok(t),
        // A new profile: the defaults, with ambient occlusion off (as Gardenfell's starter
        // profile had it - a missing `ssao` would hand the switch to the install's chain).
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            Ok(r#"{"viewport":[{"key":"ssao","value":false}]}"#.to_string())
        }
        Err(e) => Err(format!("{}: {}", p.display(), e)),
    }
}

/// Writes the viewer profile (through a temporary file, so a crash never leaves half of one).
/// Answers `{"path": ...}`: the page reads every answer but `TEXT`'s as JSON, and a bare
/// Windows path ("C:\\Users\\...") is not JSON, so every save said "profile not saved"
/// although the file was written (Static's report, 2026-10-19).
#[tauri::command(async)]
fn viewer_profile_write(text: String) -> Result<String, String> {
    let p = viewer_prefs_path()?;
    if let Some(d) = p.parent() {
        std::fs::create_dir_all(d).map_err(|e| format!("{}: {}", d.display(), e))?;
    }
    let tmp = p.with_extension("json.tmp");
    std::fs::write(&tmp, text).map_err(|e| format!("{}: {}", tmp.display(), e))?;
    std::fs::rename(&tmp, &p).map_err(|e| format!("{}: {}", p.display(), e))?;
    Ok(J::obj().str("path", &p.display().to_string()).done())
}

/// Where the viewer's window was when it last settled (Gardenfell 18el/18fi, brought in
/// 2026-10-12): the outer rectangle in physical pixels, and whether it was maximised.
pub struct WindowBox {
    pub x: i32,
    pub y: i32,
    pub w: u32,
    pub h: u32,
    pub max: bool,
}

/// Beside the viewer profile: the window is a fact about this machine, not a setting.
fn window_box_path() -> Result<PathBuf, String> {
    Ok(viewer_prefs_path()?.with_file_name("wraithguard_cellviewer.window.json"))
}

/// The remembered window, when there is one and it is a window at all. Read by the shell
/// before the window is shown (`cellviewer::restore_window`); check-commands, which has no
/// window, never asks.
#[allow(dead_code)]
pub(crate) fn window_box() -> Option<WindowBox> {
    window_box_of(&std::fs::read_to_string(window_box_path().ok()?).ok()?)
}

/// [`window_box`] from the file's text: `None` for anything that is not a window.
fn window_box_of(text: &str) -> Option<WindowBox> {
    let v = viewcore::json::parse(text).ok()?;
    let i = |k: &str| v.get(k).and_then(|x| x.as_i64());
    let b = WindowBox {
        x: i32::try_from(i("x")?).ok()?,
        y: i32::try_from(i("y")?).ok()?,
        w: u32::try_from(i("w")?).ok()?,
        h: u32::try_from(i("h")?).ok()?,
        max: v.get("max").and_then(|x| x.as_bool()).unwrap_or(false),
    };
    (b.w >= 200 && b.h >= 150).then_some(b)
}

/// The file's text for a window.
fn window_box_text(b: &WindowBox) -> String {
    format!("{{\"x\":{},\"y\":{},\"w\":{},\"h\":{},\"max\":{}}}", b.x, b.y, b.w, b.h, b.max)
}

#[cfg(test)]
#[allow(clippy::items_after_test_module)]
mod play_journal_tests {
    use viewcore::playdata::JournalInfo;

    fn e(plugin: usize, key: &str, prev: &str, index: i32, text: &str, deleted: bool) -> JournalInfo {
        JournalInfo { plugin, key: key.into(), prev: prev.into(), deleted, index, text: text.into(), name: key == "n", finished: false, restart: false }
    }

    #[test]
    fn entries_come_in_chain_order_and_the_first_duplicate_wins() {
        // A later plugin puts a second index 10 before the first (its PNAM names the quest's name): the game takes the
        // first in the chain (r14 4), so it is first here.
        let defs = [e(0, "n", "", 0, "The Quest", false), e(0, "a", "n", 10, "First.", false), e(0, "b", "a", 20, "Gone.", false), e(1, "c", "n", 10, "Second.", false), e(1, "b", "", 0, "", true)];
        let v = super::play_journal_json("q", &defs);
        assert_eq!(v["name"], "The Quest");
        let keys: Vec<&str> = v["entries"].as_array().unwrap().iter().map(|x| x["info"].as_str().unwrap()).collect();
        assert_eq!(keys, ["n", "c", "a"]);
        assert_eq!(v["entries"][1]["text"], "Second.");
    }
}

#[cfg(test)]
#[allow(clippy::items_after_test_module)]
mod game_keys_tests {
    #[test]
    fn the_mouse_settings_come_beside_the_keys() {
        assert_eq!(super::game_keys_json(None, None), serde_json::Value::Null);
        let m = viewcore::winkeys::Mouse { vertical: 0.004, horizontal: 0.002, flip_y: true };
        let v = super::game_keys_json(None, Some(m));
        assert!((v["Mouse Sensitivity"].as_f64().unwrap() - 0.004).abs() < 1e-6 && v["Mouse Flip Y"] == true && v.get("Forward").is_none());
        let v = super::game_keys_json(Some(vec![("Forward", 0x0112_0000)]), None);
        assert_eq!(v["Forward"], 0x0112_0000);
        assert!(v.get("Mouse Sensitivity").is_none());
    }
}

#[cfg(test)]
#[allow(clippy::items_after_test_module)]
mod actor_body_tests {
    use super::*;
    use viewcore::npc::{NpcDef, RaceDef};
    use viewcore::wgtb::{read, Val};

    fn table<'a>(t: &'a [viewcore::wgtb::Table], name: &str) -> &'a viewcore::wgtb::Table {
        t.iter().find(|x| x.name == name).unwrap_or_else(|| panic!("no table {name}"))
    }

    /* What the Preview's walk is fed (cs-ghidra/archive/r16.md 2 and 4): one race table (each race once,
       its RADT weight male and female), each NPC's race row and sex, and the weights of what
       the actors carry - nothing per actor that the page can look up. */
    #[test]
    fn an_actor_s_race_sex_and_what_its_items_weigh_are_sent_once_each() {
        let mut w = World::default();
        w.npc.races.insert("nord".into(), RaceDef { weight: [1.25, 1.0], ..Default::default() });
        w.npc.races.insert("khajiit".into(), RaceDef { weight: [0.9, 0.8], spells: vec!["Eye of Night".into()], ..Default::default() });
        let npc = |race: &str, female: bool| NpcDef { race: race.into(), female, ..Default::default() };
        w.npc.npcs.insert("ulf".into(), npc("Nord", false));
        w.npc.npcs.insert("sigrid".into(), npc("Nord", true));
        w.npc.npcs.insert("ri'sa".into(), npc("Khajiit", true));
        w.npc.npcs.insert("ghost".into(), npc("Spirit", false)); // a race the load order lacks
        for (id, x) in [("iron_cuirass", 30.0f32), ("gold_001", 0.0), ("dagger", 3.0), ("crate_item", 9.0)] {
            w.item_weights.insert(id.into(), x);
        }
        let stats = [100, 0, 0, 5, 40, 0, 0, 0, 50, 30];
        let cuirass = vec![("iron_cuirass".to_string(), 1), ("gold_001".to_string(), 500), ("dagger".to_string(), -2)];
        let spare = vec![("iron_cuirass".to_string(), 2)];
        let crate_items = vec![("crate_item".to_string(), 4)];
        let none: Vec<(String, i32)> = Vec::new();
        let row = |id: &str, tag: &str, st: Option<&'static [i32; 10]>, items: &'static [(String, i32)]| (id.to_string(), tag.to_string(), st, items);
        // Leak the fixtures so the rows can borrow them for 'static in this test.
        let stats: &'static [i32; 10] = Box::leak(Box::new(stats));
        let cuirass: &'static [(String, i32)] = Box::leak(cuirass.into_boxed_slice());
        let spare: &'static [(String, i32)] = Box::leak(spare.into_boxed_slice());
        let crate_items: &'static [(String, i32)] = Box::leak(crate_items.into_boxed_slice());
        let none: &'static [(String, i32)] = Box::leak(none.into_boxed_slice());
        let actors = vec![
            row("ulf", "NPC_", Some(stats), cuirass),
            row("sigrid", "NPC_", Some(stats), spare),
            row("ri'sa", "NPC_", None, none),
            row("ghost", "NPC_", None, none),
            row("rat", "CREA", Some(stats), spare),
            row("crate", "CONT", None, crate_items),
        ];
        let mut tb = Tables::new();
        actor_body_tables(&w, &actors, &mut tb);
        let t = read(&tb.done()).unwrap();

        // Each race once, in the order first met: (id, male, female).
        let races = &table(&t, "races").rows;
        assert_eq!(races.len(), 2);
        assert_eq!((races[0][0].str(), races[0][1].num(), races[0][2].num()), ("nord", 1.25, 1.0));
        assert_eq!((races[1][0].str(), races[1][1].num(), races[1][2].num()), ("khajiit", 0.8999999761581421, 0.800000011920929));
        // Each NPC with a known race: (row, race row, woman). A creature, a container and an unknown race have none.
        let ar: Vec<(f64, f64, f64)> = table(&t, "actor_race").rows.iter().map(|r| (r[0].num(), r[1].num(), r[2].num())).collect();
        assert_eq!(ar, vec![(0.0, 0.0, 0.0), (1.0, 0.0, 1.0), (2.0, 1.0, 1.0)]);
        // A race's own spells by its row, lower case, for AddSpell (r105 §1).
        let rs: Vec<(f64, &str)> = table(&t, "race_spells").rows.iter().map(|r| (r[0].num(), r[1].str())).collect();
        assert_eq!(rs, vec![(1.0, "eye of night")]);
        // The weights of what NPCs and creatures carry, each once; no weightless gold, nothing from a container.
        let iw: Vec<(&str, f64)> = table(&t, "item_weights").rows.iter().map(|r| (r[0].str(), r[1].num())).collect();
        assert_eq!(iw, vec![("iron_cuirass", 30.0), ("dagger", 3.0)]);
        assert!(matches!(table(&t, "item_weights").rows[0][1], Val::D(_)));
    }

    #[test]
    fn the_items_asked_about_send_their_weights_and_armor_numbers() {
        let w = equip_world(skills(30, 30, 30, 10), false);
        let asked: Vec<String> = ["heavy_boots", "no_such_thing"].iter().map(|x| x.to_string()).collect();
        let mut tb = Tables::new();
        item_tables(&w, &asked, &mut tb);
        let t = read(&tb.done()).unwrap();
        let rows = &table(&t, "item_defs").rows;
        assert_eq!(rows.len(), 1);
        // The id, its weight, the boots' slot, Heavy Armor (skill 3) rating it.
        assert_eq!((rows[0][0].str(), rows[0][1].num(), rows[0][2].num(), rows[0][3].num()), ("heavy_boots", 30.0, 5.0, 3.0));
        assert_eq!(table(&t, "item_rules").rows[0][0].num(), 30.0);
    }

    #[test]
    fn enchantments_that_cast_are_sent_with_their_items() {
        use viewcore::npc::{Bolt, CastDef, WearDef};
        let mut w = equip_world(skills(30, 30, 30, 10), false);
        let cast = |kind, range| Some(CastDef { kind, cost: 5, charge: 60, effects: vec![[14, -1, -1, range, 0, 3, 2, 8]] });
        w.npc.castable.insert("spark_en".into(), cast(2, 2));
        w.npc.castable.insert("scroll_en".into(), cast(0, 0));
        w.npc.castable.insert("always_en".into(), None);
        for (id, e) in [("ring", "Spark_en"), ("charm", "always_en")] {
            w.npc.wear.insert(id.into(), WearDef { clothing: true, enchant: e.into(), ..Default::default() });
        }
        w.npc.scrolls.insert("scroll".into(), "scroll_en".into());
        w.npc.mgef.insert(14, Bolt { speed: 2.0, rgb: [9, 8, 7], model: "bolt".into(), ..Default::default() });
        let asked: Vec<String> = ["charm", "heavy_boots", "ring", "scroll"].iter().map(|x| x.to_string()).collect();
        let mut tb = Tables::new();
        actor_fight_tables(&w, &[], &asked, &mut tb);
        let t = read(&tb.done()).unwrap();
        // A constant-effect one does not cast; a scroll's does.
        let rows: Vec<(&str, &str)> = table(&t, "item_ench").rows.iter().map(|r| (r[0].str(), r[1].str())).collect();
        assert_eq!(rows, vec![("ring", "spark_en"), ("scroll", "scroll_en")]);
        let defs: Vec<(&str, f64, f64, f64)> = table(&t, "ench_defs").rows.iter().map(|r| (r[0].str(), r[1].num(), r[2].num(), r[3].num())).collect();
        assert_eq!(defs, vec![("scroll_en", 0.0, 5.0, 60.0), ("spark_en", 2.0, 5.0, 60.0)]);
        assert_eq!(table(&t, "ench_all").rows.len(), 2);
        // Only the one with a Target effect flies.
        let b = &table(&t, "ench_bolts").rows;
        assert_eq!((b.len(), b[0][0].str(), b[0][2].num(), b[0][6].str()), (1, "spark_en", 2000.0, "bolt"));
        assert_eq!(table(&t, "mgef_info").rows[0][0].num(), 14.0);
    }

    #[test]
    fn a_worn_piece_says_which_skill_its_weight_class_takes() {
        let w = equip_world(skills(30, 30, 30, 10), false);
        let carried = vec![("medium_boots".to_string(), 1), ("bracer".to_string(), 1)];
        let actors = vec![("ulf".to_string(), "NPC_".to_string(), None, carried.as_slice())];
        let mut tb = Tables::new();
        actor_fight_tables(&w, &actors, &[], &mut tb);
        let t = read(&tb.done()).unwrap();
        // Slot, best condition, skill: the boots Medium, the left bracer (in its gauntlet's slot) Light.
        let rows: Vec<(f64, f64)> = table(&t, "actor_armor").rows.iter().map(|r| (r[1].num(), r[4].num())).collect();
        assert_eq!(rows, vec![(5.0, 2.0), (6.0, 21.0)]);
    }

    #[test]
    fn the_spells_asked_about_are_sent_with_their_effects() {
        let mut w = equip_world(skills(30, 30, 30, 10), false);
        w.npc.spells.insert("mend".into(), viewcore::npc::SpellDef { kind: 0, cost: 10, ..Default::default() });
        w.npc.spells.insert("vigor".into(), viewcore::npc::SpellDef { kind: 1, ..Default::default() });
        let asked: Vec<String> = ["mend", "vigor"].iter().map(|x| x.to_string()).collect();
        let mut tb = Tables::new();
        actor_fight_tables(&w, &[], &asked, &mut tb);
        let t = read(&tb.done()).unwrap();
        // The spell, not the ability.
        let rows = &table(&t, "spells").rows;
        assert_eq!(rows.len(), 1);
        assert_eq!((rows[0][0].str(), rows[0][2].num()), ("mend", 10.0));
    }

    /* The boots an NPC wears sound its steps (cs-ghidra/archive/r16.md): the class by the Boots slot's limits
       (iBootsWeight 20: Light to 12, Medium to 18), nothing for other armor or an NPC with none;
       a creature's Flies flag rides along by row. An NPC with no skills (see
       `auto_equip`) has no pass, so the stand-in is the first Boots armor they carry. */
    #[test]
    fn an_npc_s_boots_class_and_a_creature_s_flies_flag_are_sent() {
        let mut w = World::default();
        for (id, ty, x) in [("cuirass", 1u32, 5.0f32), ("slippers", 5, 4.0), ("chain_boots", 5, 15.0), ("iron_boots", 5, 30.0), ("light_boots", 5, 12.0)] {
            w.npc.wear.insert(id.into(), viewcore::npc::WearDef { armor: true, kind: ty, rank: 10, ..Default::default() });
            w.item_weights.insert(id.into(), x);
        }
        w.flyers.insert("bat".into());
        w.flyers.insert("fish".into());
        w.bipeds.insert("rat".into());
        w.bipeds.insert("fish".into());
        w.organic.insert("plant".into());
        w.organic.insert("rat".into());
        let it = |v: &[(&str, i32)]| -> &'static [(String, i32)] { Box::leak(v.iter().map(|(a, n)| (a.to_string(), *n)).collect::<Vec<_>>().into_boxed_slice()) };
        let row = |id: &str, tag: &str, items: &'static [(String, i32)]| (id.to_string(), tag.to_string(), None, items);
        let actors = vec![
            row("a", "NPC_", it(&[("cuirass", 1), ("slippers", 1), ("iron_boots", 1)])), // first boots: Light
            row("b", "NPC_", it(&[("iron_boots", 1)])),                                  // Heavy
            row("c", "NPC_", it(&[("chain_boots", 1)])),                                 // Medium
            row("d", "NPC_", it(&[("cuirass", 1), ("slippers", 0)])),                    // none (count 0)
            row("bat", "CREA", it(&[("light_boots", 1)])),                                // a creature: no boots
            row("rat", "CREA", it(&[])),
            row("fish", "NPC_", it(&[])),                                                // not a creature
            row("bat", "CREA", it(&[("light_boots", 1)])),
            row("plant", "CONT", it(&[])),
        ];
        let mut tb = Tables::new();
        actor_body_tables(&w, &actors, &mut tb);
        let t = read(&tb.done()).unwrap();
        let boots: Vec<(f64, f64)> = table(&t, "actor_boots").rows.iter().map(|r| (r[0].num(), r[1].num())).collect();
        assert_eq!(boots, vec![(0.0, 1.0), (1.0, 3.0), (2.0, 2.0)]);
        let flies: Vec<f64> = table(&t, "actor_flies").rows.iter().map(|r| r[0].num()).collect();
        assert_eq!(flies, vec![4.0, 7.0]);
        // The Biped flag: only a creature's row (the NPC named "fish" is none).
        let bipeds: Vec<f64> = table(&t, "actor_bipeds").rows.iter().map(|r| r[0].num()).collect();
        assert_eq!(bipeds, vec![5.0]);
        // The Organic flag (cs-ghidra/archive/r69_open_rows.md): only a container's row (the creature named "rat" is none).
        let organic: Vec<f64> = table(&t, "actor_organic").rows.iter().map(|r| r[0].num()).collect();
        assert_eq!(organic, vec![8.0]);
        // The load order's own GMSTs move the limits: a Boots base of 40 makes the iron boots Medium.
        w.gmst.insert("ibootsweight".into(), 40.0);
        let mut tb = Tables::new();
        actor_body_tables(&w, &actors, &mut tb);
        let t = read(&tb.done()).unwrap();
        assert_eq!(table(&t, "actor_boots").rows[1][1].num(), 2.0);
    }

    fn wear(armor: bool, kind: u32, rank: i32, parts: &[u8]) -> viewcore::npc::WearDef {
        viewcore::npc::WearDef {
            armor,
            clothing: !armor,
            kind,
            rank,
            parts: parts.iter().map(|p| (*p, "x".to_string(), String::new())).collect(),
            ..Default::default()
        }
    }

    /* The magic effects' data (93_wg_magic.js, cs-ghidra/archive/r45_magic.md 2, 3): the records the Summon and Bound GMSTs
       name (an empty or missing GMST left out, Bound Gloves both gauntlets), the beast-race NPCs, and the blights,
       diseases and curses in an actor's own spell list (a Corprus blight marked; spells and abilities left out). */
    #[test]
    fn magic_tables_send_the_gmst_ids_the_beasts_and_the_afflictions() {
        use viewcore::npc::SpellDef;
        let mut w = World::default();
        for (k, v) in [("smagicscampid", "Scamp_Summon"), ("smagicbounddaggerid", "bound_dagger"), ("smagicboundleftgauntletid", "bound_gauntlet_left"), ("smagicboundrightgauntletid", "bound_gauntlet_right"), ("smagichungerid", " ")] {
            w.gmst_text.insert(k.into(), v.into());
        }
        w.npc.races.insert("khajiit".into(), RaceDef { beast: true, ..Default::default() });
        w.npc.races.insert("nord".into(), RaceDef::default());
        let spell = |kind: i32, effect: i32| SpellDef { kind, effects: vec![[effect, -1, -1, 0, 0, 0, 1, 1]], ..Default::default() };
        w.npc.spells.insert("rust rot".into(), spell(3, 17));
        w.npc.spells.insert("corprus".into(), spell(2, 132));
        w.npc.spells.insert("ash woe".into(), spell(2, 17));
        w.npc.spells.insert("hex".into(), spell(4, 46));
        w.npc.spells.insert("fireball".into(), spell(0, 14));
        w.npc.spells.insert("thick skin".into(), spell(1, 80));
        let own = |s: &[&str]| s.iter().map(|x| x.to_string()).collect::<Vec<_>>();
        w.npc.npcs.insert("ri'sa".into(), NpcDef { race: "Khajiit".into(), spells: own(&["Rust Rot", "Corprus", "Fireball", "Thick Skin", "rust rot"]), ..Default::default() });
        w.npc.npcs.insert("ulf".into(), NpcDef { race: "Nord".into(), spells: own(&["Hex"]), ..Default::default() });
        w.npc.creature_spells.insert("rat".into(), own(&["Ash Woe"]));
        let none: &'static [(String, i32)] = &[];
        let actors = vec![("ri'sa".to_string(), "NPC_".to_string(), None, none), ("ulf".to_string(), "NPC_".to_string(), None, none), ("rat".to_string(), "CREA".to_string(), None, none)];
        let mut tb = Tables::new();
        actor_magic_tables(&w, &actors, &mut tb);
        let t = read(&tb.done()).unwrap();
        let ids: Vec<(f64, &str)> = table(&t, "magic_ids").rows.iter().map(|r| (r[0].num(), r[1].str())).collect();
        assert_eq!(ids, vec![(102.0, "scamp_summon"), (120.0, "bound_dagger"), (131.0, "bound_gauntlet_left"), (131.0, "bound_gauntlet_right")]);
        let beast: Vec<f64> = table(&t, "actor_beast").rows.iter().map(|r| r[0].num()).collect();
        assert_eq!(beast, vec![0.0]);
        let ill: Vec<(f64, &str, f64, f64)> = table(&t, "actor_afflictions").rows.iter().map(|r| (r[0].num(), r[1].str(), r[2].num(), r[3].num())).collect();
        assert_eq!(ill, vec![(0.0, "rust rot", 3.0, 0.0), (0.0, "corprus", 2.0, 1.0), (1.0, "hex", 4.0, 0.0), (2.0, "ash woe", 2.0, 0.0)]);
    }

    /* The potions the scene's actors carry (cs-ghidra/archive/r40_combat.md 2.6): each once, its value and every effect; an item
       that is no potion, and a container's potion, left out. */
    #[test]
    fn potions_the_actors_carry_are_sent() {
        use viewcore::npc::PotionDef;
        let mut w = World::default();
        w.npc.potions.insert("p_heal".into(), PotionDef { value: 35, effects: vec![[75, -1, -1, 0, 0, 0, 10, 20], [89, 8, -1, 0, 0, 5, 2, 2]] });
        w.npc.potions.insert("p_fire".into(), PotionDef { value: 60, effects: vec![[90, -1, -1, 0, 0, 30, 20, 20]] });
        w.npc.potions.insert("p_shelf".into(), PotionDef { value: 5, effects: vec![[8, -1, -1, 0, 0, 10, 5, 5]] });
        let a: &'static [(String, i32)] = Box::leak(Box::new([("P_Heal".to_string(), 2), ("iron dagger".to_string(), 1)]));
        let b: &'static [(String, i32)] = Box::leak(Box::new([("p_heal".to_string(), 1), ("p_fire".to_string(), -1)]));
        let c: &'static [(String, i32)] = Box::leak(Box::new([("p_shelf".to_string(), 3)]));
        let actors = vec![("ulf".to_string(), "NPC_".to_string(), None, a), ("rat".to_string(), "CREA".to_string(), None, b), ("chest".to_string(), "CONT".to_string(), None, c)];
        let mut tb = Tables::new();
        actor_magic_tables(&w, &actors, &mut tb);
        let t = read(&tb.done()).unwrap();
        let p: Vec<(&str, f64)> = table(&t, "potions").rows.iter().map(|r| (r[0].str(), r[1].num())).collect();
        assert_eq!(p, vec![("p_fire", 60.0), ("p_heal", 35.0)]);
        let fx: Vec<(&str, f64, f64, f64, f64, f64)> = table(&t, "potion_all").rows.iter().map(|r| (r[0].str(), r[1].num(), r[5].num(), r[6].num(), r[7].num(), r[8].num())).collect();
        assert_eq!(fx, vec![("p_fire", 90.0, 30.0, 20.0, 20.0, -1.0), ("p_heal", 75.0, 0.0, 10.0, 20.0, -1.0), ("p_heal", 89.0, 5.0, 2.0, 2.0, 8.0)], "the skill last (Absorb Skill's)");
    }

    /// A world with the NPC "ulf", a Nord with these skills (Light 21, Medium 2, Heavy 3,
    /// Unarmored 17), and some pieces: each (id, record, weight; 0 for none). Boots limits: Light
    /// to 12, Medium to 18.
    fn equip_world(skills: Option<[u8; 27]>, beast: bool) -> World {
        let mut w = World::default();
        w.npc.races.insert("nord".into(), RaceDef { beast, ..Default::default() });
        w.npc.npcs.insert("ulf".into(), NpcDef { race: "Nord".into(), skills, ..Default::default() });
        let feet = [15u8, 16];
        let pieces = [
            ("light_boots", wear(true, 5, 40, &feet), 10.0),
            ("medium_boots", wear(true, 5, 40, &feet), 15.0),
            ("heavy_boots", wear(true, 5, 40, &feet), 30.0),
            ("plain_boots", wear(true, 5, 40, &[]), 30.0),
            ("weak_boots", wear(true, 5, 5, &feet), 30.0),
            ("ghost_boots", wear(true, 5, 50, &feet), 0.0),
            ("shoes", wear(false, 1, 10, &feet), 1.0),
            ("fine_shoes", wear(false, 1, 50, &feet), 1.0),
            ("gauntlet", wear(true, 6, 40, &[]), 5.0),
            ("bracer", wear(true, 9, 100, &[]), 1.0),
            ("glove", wear(false, 6, 10, &[]), 1.0),
        ];
        for (id, d, x) in pieces {
            w.npc.wear.insert(id.into(), d);
            if x > 0.0 {
                w.item_weights.insert(id.into(), x);
            }
        }
        w
    }

    fn skills(light: u8, medium: u8, heavy: u8, unarmored: u8) -> Option<[u8; 27]> {
        let mut s = [0u8; 27];
        s[21] = light;
        s[2] = medium;
        s[3] = heavy;
        s[17] = unarmored;
        Some(s)
    }

    /// The boots class `ulf` ends up in with these items (id, count), in order.
    fn boots_of(w: &World, items: &[(&str, i32)]) -> Option<u8> {
        let items: Vec<(String, i32)> = items.iter().map(|(a, n)| (a.to_string(), *n)).collect();
        equip_boots_class(w, &EquipRules::new(w), &w.npc.npcs["ulf"], &items)
    }

    /* The game's sequential pass (cs-ghidra/archive/r27.md 2): each piece's rating is its armor rating times the NPC's
       skill for its weight class over iBaseArmorSkill (30), and replaces the worn one only when
       strictly greater and above the Unarmored floor; a tie keeps the first. */
    #[test]
    fn the_auto_equip_pass_picks_boots_by_rating_in_inventory_order() {
        // Heavy 60 (rating 80), Light 30 (40), Medium 30 (40): the heavy ones win in either order.
        let w = equip_world(skills(30, 30, 60, 10), false);
        assert_eq!(boots_of(&w, &[("light_boots", 1), ("heavy_boots", 1)]), Some(3), "a later, better piece replaces");
        assert_eq!(boots_of(&w, &[("heavy_boots", 1), ("light_boots", 1)]), Some(3), "a later, worse one does not");
        assert_eq!(boots_of(&w, &[("heavy_boots", 1), ("weak_boots", 1)]), Some(3));
        assert_eq!(boots_of(&w, &[("light_boots", 1), ("medium_boots", 1)]), Some(1), "a tie (both 40) keeps the first");
        assert_eq!(boots_of(&w, &[("medium_boots", 1), ("light_boots", 1)]), Some(2));
        assert_eq!(boots_of(&w, &[("heavy_boots", 0), ("light_boots", -1)]), Some(1), "a count of 0 is not carried; a restock count is");
        assert_eq!(boots_of(&w, &[]), Some(0), "nothing carried: bare");
        // A piece without weight keeps its raw rating (50 here): it beats the heavy boots at Heavy 5 (40 x 5 / 30).
        let w2 = equip_world(skills(30, 30, 5, 10), false);
        assert_eq!(boots_of(&w2, &[("heavy_boots", 1)]), Some(3));
        assert_eq!(boots_of(&w2, &[("ghost_boots", 1), ("heavy_boots", 1)]), Some(0), "the weightless one stays: 50 is more than 6.7");
        // The Unarmored floor: 100 x 100 x 0.1 x 0.065 = 65, above 40 x 30 / 30.
        let w3 = equip_world(skills(30, 30, 30, 100), false);
        assert_eq!(boots_of(&w3, &[("light_boots", 1)]), Some(0), "not above the Unarmored floor: not worn");
        assert_eq!(boots_of(&w3, &[("ghost_boots", 1)]), Some(0));
    }

    #[test]
    fn the_game_settings_move_the_auto_equip_numbers() {
        let mut w = equip_world(skills(30, 30, 30, 10), false);
        assert_eq!(boots_of(&w, &[("light_boots", 1)]), Some(1), "40 x 30 / 30 is over the floor 0.65");
        // iBaseArmorSkill 3000: the rating falls to 0.4, under the floor 0.65.
        w.gmst.insert("ibasearmorskill".into(), 3000.0);
        assert_eq!(boots_of(&w, &[("light_boots", 1)]), Some(0));
        // A bigger fUnarmoredBase1 lifts the floor (10 x 10 x 1 x 0.065 = 6.5) over a rating of 5 x 30 / 30.
        let mut w = equip_world(skills(30, 30, 30, 10), false);
        assert_eq!(boots_of(&w, &[("weak_boots", 1)]), Some(3));
        w.gmst.insert("funarmoredbase1".into(), 10.0);
        assert_eq!(boots_of(&w, &[("weak_boots", 1)]), Some(0));
        // The weight limits: iBootsWeight 40 makes the 30-weight boots Medium (limit 36).
        let mut w = equip_world(skills(30, 30, 30, 10), false);
        w.gmst.insert("ibootsweight".into(), 40.0);
        assert_eq!(boots_of(&w, &[("heavy_boots", 1)]), Some(2));
    }

    #[test]
    fn boots_and_shoes_and_gauntlets_and_gloves_take_each_other_off() {
        let w = equip_world(skills(30, 30, 30, 10), false);
        assert_eq!(boots_of(&w, &[("shoes", 1), ("heavy_boots", 1)]), Some(3), "boots over shoes");
        assert_eq!(boots_of(&w, &[("heavy_boots", 1), ("shoes", 1)]), Some(0), "shoes after boots take them off");
        assert_eq!(boots_of(&w, &[("heavy_boots", 1), ("shoes", 1), ("light_boots", 1)]), Some(1), "and a later boots, with nothing worn, go on");
        // Clothing competes by value within its slot: the finer shoes stay.
        assert_eq!(boots_of(&w, &[("fine_shoes", 1), ("shoes", 1), ("heavy_boots", 1)]), Some(3));
        let items: Vec<(String, i32)> = [("glove", 1), ("gauntlet", 1)].iter().map(|(a, n)| (a.to_string(), *n)).collect();
        let rules = EquipRules::new(&w);
        let worn = auto_equip(&w, &rules, &w.npc.npcs["ulf"], &items).unwrap();
        assert!(worn.cloth[6].is_none() && worn.armor[6].is_some(), "the gauntlet takes off the left glove");
        let items: Vec<(String, i32)> = [("gauntlet", 1), ("glove", 1)].iter().map(|(a, n)| (a.to_string(), *n)).collect();
        let worn = auto_equip(&w, &rules, &w.npc.npcs["ulf"], &items).unwrap();
        assert!(worn.cloth[6].is_some() && worn.armor[6].is_none(), "and the glove, the gauntlet");
        // A bracer is in its gauntlet's slot: the better rating (100 x 30 / 30, weight 1: Light) wins.
        let items: Vec<(String, i32)> = [("gauntlet", 1), ("bracer", 1)].iter().map(|(a, n)| (a.to_string(), *n)).collect();
        let worn = auto_equip(&w, &rules, &w.npc.npcs["ulf"], &items).unwrap();
        assert_eq!(worn.armor[6].map(|a| a.1), Some("bracer"));
    }

    #[test]
    fn a_beast_race_skips_head_and_foot_pieces() {
        let w = equip_world(skills(30, 30, 30, 10), true);
        assert_eq!(boots_of(&w, &[("heavy_boots", 1)]), Some(0), "boots with foot parts");
        assert_eq!(boots_of(&w, &[("plain_boots", 1)]), Some(3), "boots that list no parts pass: the game has no fallback by type (cs-ghidra/archive/r37.md 3)");
        let w = equip_world(skills(30, 30, 30, 10), false);
        assert_eq!(boots_of(&w, &[("plain_boots", 1)]), Some(3));
        // A beast keeps the gauntlet (no head or foot parts).
        let w = equip_world(skills(30, 30, 30, 10), true);
        let items = vec![("gauntlet".to_string(), 1)];
        let worn = auto_equip(&w, &EquipRules::new(&w), &w.npc.npcs["ulf"], &items).unwrap();
        assert!(worn.armor[6].is_some());
        // Foot clothing is skipped too: the shoes do not take off a gauntlet-free, boot-free foot, and
        // the beast's shoes slot stays empty.
        let items = vec![("shoes".to_string(), 1)];
        let worn = auto_equip(&w, &EquipRules::new(&w), &w.npc.npcs["ulf"], &items).unwrap();
        assert!(worn.cloth[1].is_none());
    }

    /// The weapon (cs-ghidra/archive/r37.md 3): the highest weapon skill's weapons, by their best attack (a tie to the later); a weapon in
    /// both hands takes the shield off; two rings.
    #[test]
    fn the_auto_equip_pass_picks_a_weapon_by_skill_and_attack() {
        let mut w = equip_world(skills(30, 30, 30, 10), false);
        let weapon = |kind: u32, att: [u8; 6]| viewcore::npc::WearDef { weapon: true, kind, attack: att, ..Default::default() };
        w.npc.wear.insert("dagger".into(), weapon(0, [1, 5, 1, 5, 1, 9]));
        w.npc.wear.insert("longsword".into(), weapon(1, [1, 12, 1, 10, 1, 8]));
        w.npc.wear.insert("broadsword".into(), weapon(1, [1, 12, 1, 6, 1, 2]));
        w.npc.wear.insert("claymore".into(), weapon(2, [1, 30, 1, 20, 1, 5]));
        w.npc.wear.insert("spear".into(), weapon(6, [1, 2, 1, 2, 1, 20]));
        w.npc.wear.insert("arrow".into(), weapon(12, [1, 50, 1, 50, 1, 50]));
        w.npc.wear.insert("shield".into(), wear(true, 8, 40, &[]));
        w.item_weights.insert("shield".into(), 10.0);
        w.npc.wear.insert("ring_a".into(), wear(false, 8, 10, &[]));
        w.npc.wear.insert("ring_b".into(), wear(false, 8, 20, &[]));
        w.npc.wear.insert("ring_c".into(), wear(false, 8, 30, &[]));
        let set = |w: &mut World, k: &[(usize, u8)]| {
            let n = w.npc.npcs.get_mut("ulf").unwrap();
            let mut sk = n.skills.unwrap();
            for (i, v) in k {
                sk[*i] = *v;
            }
            n.skills = Some(sk);
        };
        let pass = |w: &World, items: &[&str]| -> (Option<String>, bool, Vec<String>) {
            let items: Vec<(String, i32)> = items.iter().map(|a| (a.to_string(), 1)).collect();
            let x = auto_equip(w, &EquipRules::new(w), &w.npc.npcs["ulf"], &items).unwrap();
            let rings = x.cloth[8].iter().chain(x.ring2.iter()).map(|r| r.1.to_string()).collect();
            (x.weapon.map(str::to_string), x.armor[8].is_some(), rings)
        };
        // Long Blade 50 over Short Blade 40: the long blades, the best attack (12 against 12: the later, the broadsword).
        set(&mut w, &[(5, 50), (22, 40)]);
        assert_eq!(pass(&w, &["dagger", "longsword", "broadsword", "shield"]).0.as_deref(), Some("broadsword"));
        assert!(pass(&w, &["dagger", "longsword", "shield"]).1, "a one-handed sword keeps the shield");
        // The claymore (30) is the best long blade: two-handed, so no shield.
        assert_eq!(pass(&w, &["shield", "longsword", "claymore"]), (Some("claymore".into()), false, vec![]));
        // No long blade carried: the next skill, Short Blade.
        assert_eq!(pass(&w, &["dagger", "spear"]).0.as_deref(), Some("dagger"));
        // A tie between skills: Long Blade before Spear in the exe's order.
        set(&mut w, &[(5, 40), (7, 40), (22, 0)]);
        assert_eq!(pass(&w, &["spear", "longsword"]).0.as_deref(), Some("longsword"));
        // No weapon skill above 0, or only arrows: no weapon.
        set(&mut w, &[(5, 0), (7, 0)]);
        assert_eq!(pass(&w, &["longsword"]).0, None);
        set(&mut w, &[(23, 50)]);
        assert_eq!(pass(&w, &["arrow"]).0, None, "arrows are not a weapon to hold");
        // A bow: its arrows, the highest chop maximum; a bolt is not a bow's (r39.md 2).
        w.npc.wear.insert("bow".into(), weapon(9, [1, 10, 0, 0, 0, 0]));
        w.npc.wear.insert("steel_arrow".into(), weapon(12, [2, 8, 0, 0, 0, 0]));
        w.npc.wear.insert("bolt".into(), weapon(13, [9, 30, 0, 0, 0, 0]));
        w.npc.wear.insert("star".into(), weapon(11, [1, 6, 0, 0, 0, 0]));
        let ammo = |w: &World, items: &[&str]| {
            let items: Vec<(String, i32)> = items.iter().map(|a| (a.to_string(), 5)).collect();
            auto_equip(w, &EquipRules::new(w), &w.npc.npcs["ulf"], &items).unwrap().ammo.map(str::to_string)
        };
        assert_eq!(ammo(&w, &["arrow", "bow", "steel_arrow", "bolt"]).as_deref(), Some("arrow"), "arrow's chop most 50 beats 8; the bolt is a crossbow's");
        assert_eq!(ammo(&w, &["bow", "bolt"]), None, "a bow and only bolts: none");
        assert_eq!(ammo(&w, &["star"]).as_deref(), Some("star"), "a thrown weapon is its own");
        // Rings: two worn; a third worth more replaces the first.
        assert_eq!(pass(&w, &["ring_a", "ring_b"]).2, vec!["ring_a", "ring_b"]);
        assert_eq!(pass(&w, &["ring_a", "ring_b", "ring_c"]).2, vec!["ring_c", "ring_b"]);
    }

    #[test]
    fn an_npc_with_no_skills_takes_the_first_boots_and_the_scene_sends_it() {
        // The record is auto-calculated (no skills): the first Boots armor, as before.
        let w = equip_world(None, false);
        assert_eq!(boots_of(&w, &[("heavy_boots", 1)]), None, "the pass is not run");
        let items: &'static [(String, i32)] = Box::leak(vec![("shoes".to_string(), 1), ("medium_boots".to_string(), 1), ("heavy_boots".to_string(), 1)].into_boxed_slice());
        let actors = vec![("ulf".to_string(), "NPC_".to_string(), None, items)];
        let mut tb = Tables::new();
        actor_body_tables(&w, &actors, &mut tb);
        let t = read(&tb.done()).unwrap();
        assert_eq!(table(&t, "actor_boots").rows[0][1].num(), 2.0);
        // With skills the pass runs: Heavy 90 makes the heavy boots the better (120 against 40).
        let w = equip_world(skills(30, 30, 90, 10), false);
        let mut tb = Tables::new();
        actor_body_tables(&w, &actors, &mut tb);
        let t = read(&tb.done()).unwrap();
        assert_eq!(table(&t, "actor_boots").rows[0][1].num(), 3.0);
    }

    /* The guard rule's class (cs-ghidra/archive/r27.md 4) and the constant effects (cs-ghidra/archive/r27.md 5) are sent by row. */
    #[test]
    fn guards_and_constant_effects_are_sent() {
        let mut w = World::default();
        w.npc.races.insert("nord".into(), RaceDef { spells: vec!["Race_Light".into()], ..Default::default() });
        let npc = |class: &str, spells: &[&str]| NpcDef { race: "Nord".into(), class: class.into(), spells: spells.iter().map(|s| s.to_string()).collect(), ..Default::default() };
        w.npc.npcs.insert("g1".into(), npc("Guard", &[]));
        w.npc.npcs.insert("g2".into(), npc("GUARD", &["Feather_a", "feather_A", "Weight_a"]));
        w.npc.npcs.insert("bard".into(), npc("Bard", &["Str_ab"]));
        w.npc.npcs.insert("plain".into(), npc("Guardsman", &[]));
        w.npc.npcs.get_mut("bard").unwrap().faction = "Mages Guild".into();
        // [effect, attribute, low, high]
        w.npc.abilities.insert("feather_a".into(), vec![[8, 0, 30, 30]]);
        w.npc.abilities.insert("weight_a".into(), vec![[7, 0, 12, 12], [79, 0, 20, 20]]);
        w.npc.abilities.insert("str_ab".into(), vec![[79, 0, 25, 25], [17, 0, 5, 5], [79, 3, 99, 99]]);
        w.npc.abilities.insert("race_light".into(), vec![[8, 0, 10, 10], [93, -1, 50, 50], [31, -1, 20, 20]]);
        let none: &'static [(String, i32)] = &[];
        let row = |id: &str, tag: &str| (id.to_string(), tag.to_string(), None, none);
        let actors = vec![row("g1", "NPC_"), row("g2", "NPC_"), row("bard", "NPC_"), row("plain", "NPC_"), row("g1", "CREA")];
        let mut tb = Tables::new();
        actor_body_tables(&w, &actors, &mut tb);
        let t = read(&tb.done()).unwrap();
        let guards: Vec<f64> = table(&t, "actor_guard").rows.iter().map(|r| r[0].num()).collect();
        assert_eq!(guards, vec![0.0, 1.0], "class id guard in any case; not Guardsman, not a creature");
        let facs: Vec<(f64, &str)> = table(&t, "actor_faction").rows.iter().map(|r| (r[0].num(), r[1].str())).collect();
        assert_eq!(facs, vec![(2.0, "Mages Guild")], "an NPC's own faction; none for one with none (r85 1)");
        let c: Vec<(f64, f64, f64, f64)> = table(&t, "actor_consts").rows.iter().map(|r| (r[0].num(), r[1].num(), r[2].num(), r[3].num())).collect();
        // g1: the race's Feather 10; g2: Feather 30 once (listed twice) and the race's 10, Burden 12, Fortify Strength 20;
        // bard: +25 - 5 on Strength (not the other attribute) and the race's Feather; "plain" has only the race's.
        assert_eq!(c, vec![(0.0, 0.0, 10.0, 0.0), (1.0, 12.0, 40.0, 20.0), (2.0, 0.0, 10.0, 20.0), (3.0, 0.0, 10.0, 0.0)]);
        // Resist Magicka less Weakness to Magicka, last: the race's 50 - 20 for every NPC (cs-ghidra/archive/r31.md).
        let rm: Vec<f64> = table(&t, "actor_consts").rows.iter().map(|r| r[4].num()).collect();
        assert_eq!(rm, vec![30.0; 4]);
        let k: Vec<(&str, f64)> = table(&t, "ability_consts").rows.iter().filter(|r| r[0].str() == "race_light").map(|r| (r[0].str(), r[4].num())).collect();
        assert_eq!(k, vec![("race_light", 30.0)], "and an ability's own row carries it");
        // Resistances by slot (cs-ghidra/archive/r40_combat.md 1): the race's Resist Magicka 50 less Weakness 20 in slot 2, the abilities' part.
        let r: Vec<(f64, f64, f64, f64)> = table(&t, "actor_resists").rows.iter().map(|r| (r[0].num(), r[1].num(), r[2].num(), r[3].num())).collect();
        assert_eq!(r, (0..4).map(|row| (row as f64, 2.0, 30.0, 0.0)).collect::<Vec<_>>());
    }

    /* The scripts' GetLevel, GetEffect and GetSpellEffects (cs-ghidra/archive/r43_script.md 3, cs-ghidra/archive/r10.md 2) and the effect slots beyond the
       resistances: every actor's level, the spells in force on it from the start (types 1-4, its race's too), every
       spell's effects; a disease's Chameleon and a race's Resist Fire in their slots from the whole spell record. */
    #[test]
    fn levels_spells_in_force_and_every_effect_slot_are_sent() {
        use viewcore::npc::SpellDef;
        let mut w = World::default();
        w.npc.races.insert("dark elf".into(), RaceDef { spells: vec!["Ancestor_Guardian".into(), "Resist_Fire_75".into()], ..Default::default() });
        w.npc.npcs.insert("auto".into(), NpcDef { race: "Dark Elf".into(), level: 12, spells: vec!["fireball".into(), "Swamp_Fever".into()], ..Default::default() });
        // [id, skill, attribute, range, area, duration, least, most]
        let sp = |kind: i32, fx: &[[i32; 8]]| SpellDef { kind, effects: fx.to_vec(), ..Default::default() };
        w.npc.spells.insert("resist_fire_75".into(), sp(1, &[[90, -1, -1, 0, 0, 0, 75, 75]]));
        w.npc.spells.insert("ancestor_guardian".into(), sp(5, &[[42, -1, -1, 0, 0, 60, 50, 50]]));
        w.npc.spells.insert("swamp_fever".into(), sp(3, &[[40, -1, -1, 0, 0, 0, 10, 10], [17, -1, 3, 0, 0, 0, 5, 5]]));
        w.npc.spells.insert("fireball".into(), sp(0, &[[14, -1, -1, 2, 5, 3, 10, 20]]));
        w.npc.creature_spells.insert("rat".into(), vec!["Swamp_Fever".into()]);
        let none: &'static [(String, i32)] = &[];
        let stats: &'static [i32; 10] = Box::leak(Box::new([30, 0, 0, 4, 0, 0, 0, 0, 0, -1]));
        let actors = vec![("auto".to_string(), "NPC_".to_string(), None, none), ("rat".to_string(), "CREA".to_string(), Some(stats), none)];
        let mut tb = Tables::new();
        actor_body_tables(&w, &actors, &mut tb);
        let t = read(&tb.done()).unwrap();
        let lv: Vec<(f64, f64)> = table(&t, "actor_level").rows.iter().map(|r| (r[0].num(), r[1].num())).collect();
        assert_eq!(lv, vec![(0.0, 12.0), (1.0, 4.0)], "an auto-calculated NPC's level, a creature's from its NPDT");
        let mut cs: Vec<(f64, &str)> = table(&t, "actor_cspells").rows.iter().map(|r| (r[0].num(), r[1].str())).collect();
        cs.sort_by(|a, b| a.partial_cmp(b).unwrap());
        assert_eq!(cs, vec![(0.0, "resist_fire_75"), (0.0, "swamp_fever"), (1.0, "swamp_fever")], "types 1-4, the race's too; not a spell or a power");
        let fx: Vec<(&str, f64, f64, f64, f64)> = table(&t, "spell_fx").rows.iter().map(|r| (r[0].str(), r[1].num(), r[2].num(), r[3].num(), r[4].num())).collect();
        assert!(fx.contains(&("fireball", 0.0, 14.0, 2.0, 3.0)) && fx.contains(&("swamp_fever", 3.0, 17.0, 0.0, 0.0)) && fx.len() == 5, "{fx:?}");
        let mut r: Vec<(f64, f64, f64)> = table(&t, "actor_resists").rows.iter().map(|r| (r[0].num(), r[1].num(), r[2].num())).collect();
        r.sort_by(|a, b| a.partial_cmp(b).unwrap());
        assert_eq!(r, vec![(0.0, 3.0, 75.0), (0.0, 11.0, 10.0), (1.0, 11.0, 10.0)], "Resist Fire 75 (slot 3), the disease's Chameleon 10 (slot 11); the power's Sanctuary is not in force");
    }

    /* A constant-effect enchantment on a worn item counts; one on an item the pass leaves in the
       pack, or of another type, does not. A creature's own abilities count, and every ability's
       sums are sent for AddSpell / RemoveSpell (cs-ghidra/archive/r27.md 5). */
    #[test]
    fn worn_enchantments_and_creature_abilities_are_summed() {
        let mut w = equip_world(skills(30, 30, 60, 10), false);
        let mut with = |id: &str, ench: &str| {
            let mut d = w.npc.wear[id].clone();
            d.enchant = ench.into();
            w.npc.wear.insert(id.into(), d);
        };
        with("heavy_boots", "Feather_Ench");
        with("weak_boots", "feather_ench"); // not worn: the heavy boots beat it
        with("shoes", "cast_ench"); // shoes the boots take off: not worn
        with("glove", "str_ench"); // a glove worn: Fortify Strength 20 by its enchantment
        w.npc.enchants.insert("feather_ench".into(), vec![[8, -1, 50, 60]]);
        w.npc.enchants.insert("cast_ench".into(), Vec::new());
        w.npc.enchants.insert("str_ench".into(), vec![[79, 0, 20, 20], [79, 3, 90, 90]]);
        w.npc.abilities.insert("weight_a".into(), vec![[7, -1, 12, 12]]);
        w.npc.creature_spells.insert("ox".into(), vec!["Weight_A".into(), "weight_a".into(), "fire_bolt".into()]);
        w.npc.abilities.insert("fire_bolt".into(), Vec::new());
        let items: &'static [(String, i32)] =
            Box::leak(["shoes", "weak_boots", "heavy_boots", "glove"].iter().map(|a| (a.to_string(), 1)).collect::<Vec<_>>().into_boxed_slice());
        let none: &'static [(String, i32)] = &[];
        let actors = vec![("ulf".to_string(), "NPC_".to_string(), None, items), ("ox".to_string(), "CREA".to_string(), None, none)];
        let mut tb = Tables::new();
        actor_body_tables(&w, &actors, &mut tb);
        let t = read(&tb.done()).unwrap();
        let c: Vec<(f64, f64, f64, f64)> = table(&t, "actor_consts").rows.iter().map(|r| (r[0].num(), r[1].num(), r[2].num(), r[3].num())).collect();
        assert_eq!(c, vec![(0.0, 0.0, 50.0, 20.0), (1.0, 12.0, 0.0, 0.0)], "the worn boots' Feather 50 (low end) and the glove's Strength; the ox's Burden 12 once");
        let a: Vec<(f64, &str)> = table(&t, "actor_abils").rows.iter().map(|r| (r[0].num(), r[1].str())).collect();
        assert_eq!(a, vec![(1.0, "weight_a")]);
        let k: Vec<(&str, f64)> = table(&t, "ability_consts").rows.iter().map(|r| (r[0].str(), r[1].num())).collect();
        assert_eq!(k, vec![("weight_a", 12.0)]);
        assert!(table(&t, "spell_effects").rows.is_empty(), "nothing timed in this world");
        // The glove's Fortify Agility 90 (not its Strength) is on while it fights; Feather is in `actor_consts`.
        let fx: Vec<Vec<f64>> = table(&t, "actor_ench_fx").rows.iter().map(|r| r.iter().map(|v| v.num()).collect()).collect();
        assert_eq!(fx, vec![vec![0.0, 79.0, 3.0, -1.0, 90.0]]);
        // A whole record (`enchant_fx`) over `enchants`' few: the boots' Resist Fire, Chameleon and Fortify Long Blade too.
        w.npc.enchant_fx.insert("feather_ench".into(), vec![[8, -1, -1, 0, 0, 0, 50, 60], [90, -1, -1, 0, 0, 0, 25, 25], [40, -1, -1, 0, 0, 0, 15, 15], [83, 5, -1, 0, 0, 0, 10, 10], [14, -1, -1, 0, 0, 0, 5, 5]]);
        let mut tb = Tables::new();
        actor_body_tables(&w, &actors, &mut tb);
        let t = read(&tb.done()).unwrap();
        let r: Vec<(f64, f64, f64, f64)> = table(&t, "actor_resists").rows.iter().map(|r| (r[0].num(), r[1].num(), r[2].num(), r[3].num())).collect();
        assert_eq!(r, vec![(0.0, 3.0, 0.0, 25.0), (0.0, 11.0, 0.0, 15.0)], "Resist Fire and Chameleon in their slots, the worn part");
        let mut fx: Vec<Vec<f64>> = table(&t, "actor_ench_fx").rows.iter().map(|r| r.iter().map(|v| v.num()).collect()).collect();
        fx.sort_by(|a, b| a.partial_cmp(b).unwrap());
        assert_eq!(fx, vec![vec![0.0, 40.0, -1.0, -1.0, 15.0], vec![0.0, 79.0, 3.0, -1.0, 90.0], vec![0.0, 83.0, -1.0, 5.0, 10.0]], "Chameleon and the skill; not Fire Damage");
        // No skills, no pass: nothing is known to be worn.
        let w2 = {
            let mut x = equip_world(None, false);
            x.npc.wear = w.npc.wear.clone();
            x.npc.enchants = w.npc.enchants.clone();
            x
        };
        let mut tb = Tables::new();
        actor_body_tables(&w2, &actors[..1], &mut tb);
        assert!(table(&read(&tb.done()).unwrap(), "actor_consts").rows.is_empty());
    }

    /* A Cast's and an ExplodeSpell's spells: one row per modeled effect (id, effect, low, high,
       duration, range, the spell's other effects, area in feet), only for spells that have one. */
    #[test]
    fn spell_effects_are_sent_with_duration_range_and_area() {
        let mut w = World::default();
        w.npc.spell_effects.insert("sap".into(), (2, vec![[7, -1, 40, 50, 60, 2, 10], [17, 0, 15, 20, 30, 1, 0]]));
        w.npc.spell_effects.insert("fire".into(), (1, Vec::new()));
        w.npc.spell_effects.insert("lift".into(), (0, vec![[8, -1, 25, 25, 10, 0, 0]]));
        let mut tb = Tables::new();
        actor_body_tables(&w, &[], &mut tb);
        let t = read(&tb.done()).unwrap();
        let rows: Vec<(String, Vec<f64>)> =
            table(&t, "spell_effects").rows.iter().map(|r| (r[0].str().to_string(), (1..8).map(|i| r[i].num()).collect())).collect();
        assert_eq!(
            rows,
            vec![
                ("lift".to_string(), vec![8.0, 25.0, 25.0, 10.0, 0.0, 0.0, 0.0]),
                ("sap".to_string(), vec![7.0, 40.0, 50.0, 60.0, 2.0, 2.0, 10.0]),
                ("sap".to_string(), vec![17.0, 15.0, 20.0, 30.0, 1.0, 2.0, 0.0]),
            ],
            "sorted by spell, the spell with no modeled effect left out"
        );
    }

    /* A Cast's bolt: a row for every spell with a Target effect, with its effect's speed (in thousandths), colour and
       bolt static; an MGEF the data lacks gives speed 1000 and white; an ability or a spell with none is left out. */
    #[test]
    fn a_cast_spells_bolt_is_sent_with_speed_colour_and_model() {
        use viewcore::npc::Bolt;
        let mut w = World::default();
        w.npc.spell_target.insert("fireball".into(), Some(14));
        w.npc.spell_target.insert("slow_bolt".into(), Some(77));
        w.npc.spell_target.insert("heal".into(), None);
        w.npc.mgef.insert(14, Bolt { speed: 1.5, rgb: [255, 100, 40], model: "VFX_FireBolt".into(), ..Default::default() });
        let mut tb = Tables::new();
        actor_body_tables(&w, &[], &mut tb);
        let t = read(&tb.done()).unwrap();
        let rows: Vec<(String, Vec<f64>, String)> =
            table(&t, "spell_bolts").rows.iter().map(|r| (r[0].str().to_string(), (1..6).map(|i| r[i].num()).collect(), r[6].str().to_string())).collect();
        assert_eq!(
            rows,
            vec![
                ("fireball".to_string(), vec![14.0, 1500.0, 255.0, 100.0, 40.0], "VFX_FireBolt".to_string()),
                ("slow_bolt".to_string(), vec![77.0, 1000.0, 255.0, 255.0, 255.0], String::new()),
            ],
            "sorted by spell; the spell with no Target effect left out"
        );
    }

    /* A bolt's ray (`bolt_cast`): the first wall of the shapes it crosses, by the distance from its start and the object's
       key; a shape it misses, the Actor type (the page's cylinders are the actors) and nothing at all give no hit. */
    #[test]
    fn a_bolts_ray_meets_the_first_wall_and_no_actor() {
        use viewcore::luarun::{collision_type, Shape};
        let id = [1.0f32, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0];
        // A wall in the plane y = y0, x from -50 to 50, z from 0 to 200.
        let wall = |y0: f32| {
            let t = [[-50.0, y0, 0.0], [50.0, y0, 0.0], [50.0, y0, 200.0], [-50.0, y0, 0.0], [50.0, y0, 200.0], [-50.0, y0, 200.0]];
            Shape::placed(&t, &id, [0.0, 0.0], true)
        };
        let ask = |shapes: Vec<(String, Shape)>, a: [f64; 3], b: [f64; 3]| -> serde_json::Value {
            serde_json::from_str(&bolt_cast(shapes, None, false, a, b)).unwrap()
        };
        let r = ask(vec![("far".into(), wall(300.0)), ("near".into(), wall(100.0))], [0.0, 0.0, 64.0], [0.0, 500.0, 64.0]);
        assert_eq!((r["hit"].as_bool(), r["key"].as_str()), (Some(true), Some("near")), "the nearer wall: {r}");
        assert!((r["dist"].as_f64().unwrap() - 100.0).abs() < 1e-6, "100 units from the start: {r}");
        let r = ask(vec![("w".into(), wall(100.0))], [80.0, 0.0, 64.0], [80.0, 500.0, 64.0]);
        assert_eq!(r["hit"].as_bool(), Some(false), "a ray beside the wall misses it: {r}");
        let r = ask(vec![("w".into(), wall(100.0))], [0.0, 0.0, 64.0], [0.0, 50.0, 64.0]);
        assert_eq!(r["hit"].as_bool(), Some(false), "a segment that ends short of it misses: {r}");
        let mut actor = wall(100.0);
        actor.kind = collision_type::ACTOR;
        let r = ask(vec![("npc".into(), actor)], [0.0, 0.0, 64.0], [0.0, 500.0, 64.0]);
        assert_eq!(r["hit"].as_bool(), Some(false), "an actor's shape is not a wall: {r}");
        assert_eq!(ask(vec![], [0.0, 0.0, 64.0], [0.0, 500.0, 64.0])["hit"].as_bool(), Some(false), "nothing in the way");
    }

    #[test]
    fn a_constant_elemental_shield_is_sent_and_resists_its_element() {
        let mut w = World::default();
        w.npc.creature_spells.insert("atronach".into(), vec!["Flame Skin".into(), "flame skin".into(), "firebite".into()]);
        w.npc.spells.insert("flame skin".into(), viewcore::npc::SpellDef { kind: 1, effects: vec![[4, -1, -1, 0, 0, 0, 20, 20]], ..Default::default() });
        w.npc.spells.insert("firebite".into(), viewcore::npc::SpellDef { kind: 0, effects: vec![[4, -1, -1, 0, 0, 30, 9, 9]], ..Default::default() });
        let actors = vec![("atronach".to_string(), "CREA".to_string(), None, &[][..])];
        let mut tb = Tables::new();
        actor_body_tables(&w, &actors, &mut tb);
        let t = read(&tb.done()).unwrap();
        // The ability once, a spell it can cast not at all; its magnitude in the Resist Fire slot (3).
        let rows: Vec<Vec<f64>> = table(&t, "actor_shields").rows.iter().map(|r| (0..4).map(|i| r[i].num()).collect()).collect();
        assert_eq!(rows, vec![vec![0.0, 4.0, 20.0, 0.0]]);
        let res: Vec<Vec<f64>> = table(&t, "actor_resists").rows.iter().map(|r| (0..4).map(|i| r[i].num()).collect()).collect();
        assert_eq!(res, vec![vec![0.0, 3.0, 20.0, 0.0]]);
    }

    #[test]
    fn nothing_known_sends_empty_tables() {
        let w = World::default();
        let mut tb = Tables::new();
        actor_body_tables(&w, &[], &mut tb);
        let t = read(&tb.done()).unwrap();
        assert!(["races", "actor_race", "item_weights", "actor_boots", "actor_flies", "actor_guard", "actor_consts", "actor_resists", "actor_abils", "ability_consts", "spell_effects", "spell_bolts"].iter().all(|n| table(&t, n).rows.is_empty()));
    }
}

#[cfg(test)]
#[allow(clippy::items_after_test_module)]
mod granted_tests {
    use super::*;

    /* One test, so the grants (which are the program's, not a test's) are not cleared
       under another test running beside it. */
    #[test]
    fn only_what_the_person_chose_is_written() {
        granted::clear();
        let root = std::env::temp_dir().join(format!("wg-granted-{}", std::process::id()));
        let out = root.join("out");
        std::fs::create_dir_all(&out).unwrap();
        let s = |p: &std::path::Path| p.to_string_lossy().into_owned();

        // Nothing chosen: refused, with the path for the page to ask about.
        let report = root.join("report.md");
        let e = write_text(s(&report), "x".into()).unwrap_err();
        assert_eq!(e, format!("{}{}", granted::REFUSED, s(&report)));
        assert!(!report.exists());

        // Chosen: written; its picture beside it too, but nothing else of that name.
        granted::file(&report);
        write_text(s(&report), "x".into()).unwrap();
        assert!(granted::may_write(&root.join("report.png")));
        assert!(!granted::may_write(&root.join("report.bat")));
        assert!(!granted::may_write(&root.join("other.md")));

        // A folder: what is in it, not what `..` climbs out to.
        granted::folder(&out);
        assert!(granted::may_write(&out.join("a").join("b.nif")));
        assert!(!granted::may_write(&out.join("..").join("escape.txt")));
        assert!(granted::check(" ").is_err());

        // A plugin written over in place is one that is there; any other name is asked about.
        let esp = root.join("Mod.esp");
        std::fs::write(&esp, b"TES3").unwrap();
        assert!(granted::plugin_in_place(&s(&esp)).is_ok());
        assert!(granted::plugin_in_place(&s(&root.join("New.esp"))).is_err());
        assert!(granted::plugin_in_place(&s(&root.join("run.cmd"))).is_err());

        // Backups: only what is named as one is deleted.
        let bak = root.join("Mod.esp.preclean.bak");
        std::fs::write(&bak, b"x").unwrap();
        assert!(tools_backups_delete(vec![s(&esp), s(&bak)]).is_err());
        assert!(esp.exists() && bak.exists());
        assert_eq!(tools_backups_delete(vec![s(&bak)]), Ok(1));

        // Play's .ess export (`play_write_ess`): only to a file chosen in the dialog, read back as a save.
        let ess = root.join("Quicksave.ess");
        let snap = r#"{"masters":[["Morrowind.esm",5]],"player":{"name":"Nerevar","level":3},"place":{"cell":"Balmora","pos":[1,2,3]},"globals":[["DaysPassed","s",4]]}"#;
        assert!(play_write_ess(s(&ess), String::new(), snap.into()).is_err() && !ess.exists());
        granted::file(&ess);
        assert!(play_write_ess(s(&ess), String::new(), snap.into()).unwrap().contains("\"bytes\""));
        let g = toolscore::save::game_state(&std::fs::read(&ess).unwrap()).unwrap();
        assert_eq!((g.name.as_str(), g.globals.len()), ("Nerevar", 1));
        assert!(play_write_ess(s(&ess), String::new(), "not json".into()).is_err());

        granted::clear();
        let _ = std::fs::remove_dir_all(&root);
    }
}

#[cfg(test)]
// Items follow (the command); the module sits beside what it tests.
#[allow(clippy::items_after_test_module)]
mod window_box_tests {
    use super::*;

    #[test]
    fn a_window_comes_back_as_written() {
        let b = window_box_of(&window_box_text(&WindowBox { x: -1920, y: 40, w: 1600, h: 1000, max: true })).unwrap();
        assert_eq!((b.x, b.y, b.w, b.h, b.max), (-1920, 40, 1600, 1000, true));
    }

    #[test]
    fn what_is_not_a_window_is_refused() {
        assert!(window_box_of("").is_none());
        assert!(window_box_of("not json").is_none());
        assert!(window_box_of(r#"{"x":0,"y":0,"w":10,"h":10}"#).is_none(), "too small to be a window");
        assert!(window_box_of(r#"{"x":0,"y":0,"w":-5,"h":800}"#).is_none());
        assert!(window_box_of(r#"{"x":0,"y":0,"w":800,"h":600}"#).is_some_and(|b| !b.max), "max defaults to off");
    }
}

/// Remembers the window's outer rectangle and whether it is maximised, for the next start
/// (the page sends it when the window settles; while maximised, the last loose size).
#[tauri::command(async)]
fn window_set(x: i32, y: i32, w: u32, h: u32, max: bool) -> Result<String, String> {
    let p = window_box_path()?;
    if let Some(d) = p.parent() {
        std::fs::create_dir_all(d).map_err(|e| format!("{}: {}", d.display(), e))?;
    }
    let tmp = p.with_extension("json.tmp");
    let text = window_box_text(&WindowBox { x, y, w, h, max });
    std::fs::write(&tmp, text).map_err(|e| format!("{}: {}", tmp.display(), e))?;
    std::fs::rename(&tmp, &p).map_err(|e| format!("{}: {}", p.display(), e))?;
    Ok("{\"saved\":true}".to_string())
}

#[cfg(test)]
#[allow(clippy::items_after_test_module)]
mod icon_override_tests {
    use super::icon_override;

    /// The Editor's folder of replacement icons (CSSE's icon overrides): what `Icons\` holds, without case, a
    /// `.tga` or `.bmp` looked for as `.dds` first (`cs-ghidra/archive/r19.md` 1), nothing outside the folder. Each file
    /// is known by what it holds, not by its name: Windows opens `Tx_Sword.TGA` as `tx_sword.tga` and answers with the
    /// name asked for, where Linux answers with the one on disk.
    #[test]
    fn an_icon_is_found_in_the_replacement_folder_as_the_game_looks() {
        let dir = std::env::temp_dir().join(format!("wg-icons-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("M")).unwrap();
        std::fs::write(dir.join("M").join("Tx_Sword.TGA"), b"sword tga").unwrap();
        std::fs::write(dir.join("M").join("tx_bow.dds"), b"bow dds").unwrap();
        std::fs::write(dir.join("M").join("tx_bow.tga"), b"bow tga").unwrap();
        std::fs::write(dir.join("ring.png"), b"ring png").unwrap();
        let held = |key: &str| icon_override(&dir, key).map(|p| std::fs::read_to_string(p).unwrap());
        assert_eq!(held("icons/m/tx_sword.tga"), Some("sword tga".into()), "without case");
        assert_eq!(held("icons/m/tx_bow.tga"), Some("bow dds".into()), "the .dds first");
        assert_eq!(held("icons/ring.png"), Some("ring png".into()), "a .png only as named");
        assert_eq!(icon_override(&dir, "icons/m/missing.tga"), None);
        assert_eq!(icon_override(&dir, "textures/m/tx_sword.tga"), None, "only what is under Icons");
        assert_eq!(icon_override(&dir, "icons/../wg-icons/m/tx_sword.tga"), None, "nothing outside the folder");
        assert_eq!(icon_override(&dir, "icons/m"), None, "a folder is no icon");
        let _ = std::fs::remove_dir_all(&dir);
    }
}

#[cfg(test)]
#[allow(clippy::items_after_test_module)]
mod wgor_tests {
    use super::{pack_rows, ObjRow};

    /// `pack_rows` makes the bytes the page's `unpackRows` is tested on: one fixture,
    /// `ui/tests/editor/wgor_rows.json`, for both sides (found from either crate).
    #[test]
    fn the_rows_pack_as_the_page_reads_them() {
        let mut dir = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let file = loop {
            let f = dir.join("ui/tests/editor/wgor_rows.json");
            if f.is_file() {
                break f;
            }
            assert!(dir.pop(), "wgor_rows.json not found above the crate");
        };
        let text = std::fs::read_to_string(file).unwrap();
        let at = text.find("\"hex\": \"").expect("no hex in the fixture") + 8;
        let want = &text[at..at + text[at..].find('"').unwrap()];
        let row = |id: &str, name: &str, model: &str, plugins: Vec<usize>, placed: u32| ObjRow {
            key: id.to_ascii_lowercase(),
            id: id.into(),
            name: name.into(),
            model: model.into(),
            plugins,
            placed,
        };
        let rows = [row("Furn_Ä", "Bench \"old\"", "f\\b.nif", vec![0, 1], 7), row("x", "", "", vec![], 0)];
        let got: String = pack_rows(&["Morrowind.esm".into(), "Grass – Ä.esp".into()], &[1, 2], &rows).iter().map(|b| format!("{b:02x}")).collect();
        assert_eq!(got, want);
    }
}

#[cfg(test)]
mod wgtb_tests {
    use super::{pack_cell_refs, pack_cells, pack_tags, CellRefs, CellRow, RefRow};

    /// The cases `ui/tests/editor/wgtb_tables.json` holds, packed: the page's
    /// `unpackTables` is tested on the same file's bytes (found from either crate).
    fn cases() -> [(&'static str, Vec<u8>); 3] {
        let tags = pack_tags(&[("ACTI".into(), 12), ("NPC_".into(), 0)]);
        let cell = |x, y, name: &str, region: &str, refs, pathgrid| CellRow {
            x,
            y,
            name: name.into(),
            region: region.into(),
            refs,
            pathgrid,
        };
        let cells = pack_cells(
            &[cell(-3, 7, "Ald-ruhn", "West Gash Region", 40, true), cell(0, -12, "", "", 0, false)],
            &[cell(0, 0, "Vivec, Ä \"Arena\"", "", 5, false)],
        );
        let refs = pack_cell_refs(&CellRefs {
            name: "Seyda Neen".into(),
            ref_cell: "(-2, -9)".into(),
            plugins: vec!["Morrowind.esm".into(), "Grass – Ä.esp".into()],
            rows: vec![RefRow {
                key: "1:00000a".into(),
                id: "furn_ä \\".into(),
                tag: "STAT".into(),
                pos: [-12345.67, 0.04, 3.25],
                plugin: "Morrowind.esm".into(),
                owner: "fargoth (rank 2)".into(),
                disabled: true,
            }],
        });
        [("tags", tags), ("cells", cells), ("cellRefs", refs)]
    }

    fn hex(b: &[u8]) -> String {
        b.iter().map(|b| format!("{b:02x}")).collect()
    }

    #[test]
    fn the_lists_pack_as_the_page_reads_them() {
        let mut dir = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let file = loop {
            let f = dir.join("ui/tests/editor/wgtb_tables.json");
            if f.is_file() {
                break f;
            }
            assert!(dir.pop(), "wgtb_tables.json not found above the crate");
        };
        let text = std::fs::read_to_string(file).unwrap();
        for (name, bytes) in cases() {
            let at = text.find(&format!("\"{name}Hex\": \"")).unwrap_or_else(|| panic!("no {name}Hex in the fixture"));
            let at = at + name.len() + 8;
            let want = &text[at..at + text[at..].find('"').unwrap()];
            assert_eq!(hex(&bytes), want, "{name}");
        }
    }

    #[test]
    #[ignore]
    fn print_the_fixture_hex() {
        for (name, bytes) in cases() {
            println!("{name}Hex {}", hex(&bytes));
        }
    }
}

pub fn builder() -> tauri::Builder<tauri::Wry> {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Mutex::new(App::default()))
        .invoke_handler(tauri::generate_handler![
            // Security F5: the file dialogs, opened from Rust (`pick.rs`).
            super::pick::path_pick,
            super::pick::path_allow,
            window_set,
            connect_stage,
            editor_tags_bytes,
            cells_bytes,
            editor_cell_refs_bytes,
            textures_bytes,
            scopes_bytes,
            texture_usage_bytes,
            assets_bytes,
            pathgrid,
            navmesh,
            collision_bundle,
            where_used,
            nearest_marker,
            asset_providers,
            game_settings,
            game_keys,
            play_data,
            play_book_text,
            play_journal,
            walk_player_from_save,
            scene_scripts,
            script_texts,
            lua_scene,
            anim_groups,
            anim_pool,
            anim_pool_keys,
            lua_run_start,
            lua_check,
            lua_deps,
            lua_find,
            lua_check_cancel,
            meshes_cancel,
            open_path,
            open_web,
            lua_settings_read,
            lua_settings_write,
            htn_deps,
            htn_read,
            htn_export,
            lua_record,
            lua_run_step,
            lua_run_stop,
            dialogue_state_from_save,
            phys_drop,
            lua_ui_font,
            anim_blend_config,
            write_bytes,
            editor_open,
            editor_link,
            editor_land_link,
            editor_setup,
            loadorder_compute,
            loadorder_export,
            loadorder_preview_cfg,
            scene_bolt_ray,
            loadorder_plain_sort,
            loadorder_why,
            loadorder_plain_write,
            loadorder_plain_restore_dates,
            setup_runs,
            loadorder_rule_ages,
            settings_seed,
            settings_write,
            setup_state,
            setup_check,
            setup_find_cfgs,
            setup_mark,
            app_restart,
            loadorder_scan,
            loadorder_update_rules,
            loadorder_update_yml,
            loadorder_fetch_data_paths,
            loadorder_author,
            conflicts_scan,
            conflicts_fields,
            conflicts_resources,
            loadorder_drop_probe,
            meshopt_analyse,
            meshopt_write,
            meshopt_progress,
            meshcheck_scan,
            meshcheck_write,
            conflicts_texture,
            conflicts_report,
            conflicts_csv,
            conflicts_patch,
            conflicts_land_surfaces,
            editor_preview_patch,
            conflicts_by_plugin,
            conflicts_plugin_group,
            conflicts_verdicts,
            scan_cache_warm,
            conflicts_plugin_bulk,
            conflicts_plugin_bulk_apply,
            help_docs,
            help_doc,
            help_open_link,
            land_meta_read,
            land_meta_preview,
            land_meta_write,
            land_merge_home,
            land_merge_fork_config,
            land_merge,
            land_merge_progress,
            land_merge_cancel,
            tools_lint,
            tools_backups,
            mcp_status,
            mcp_start,
            mcp_stop,
            mcp_new_token,
            mcp_gui_answer,
            tools_backups_restore,
            tools_backups_delete,
            tools_masters,
            tools_remove_master,
            tools_rename_master,
            tools_merge_master,
            tools_save_check,
            play_write_ess,
            tools_journal,
            tools_tes3cmd_find,
            tools_locate,
            tools_tes3cmd,
            tools_tes3cmd_undo,
            tools_merge_objects,
            find_record,
            record_search,
            script_writes,
            editor_records,
            editor_rows,
            editor_report,
            editor_ref_names,
            editor_actors,
            lua_scan,
            lua_chart,
            editor_script_flowchart,
            editor_record_tag,
            ori_dialogue,
            mesh_collision,
            mesh_inspect,
            mesh_save,
            open_install,
            cell_data,
            interior_data,
            startup_install,
            theme_set,
            picker_set,
            world_map,
            world_map_tiles,
            world_map_base,
            distant_land,
            distant_objects,
            atmosphere,
            favourites_list,
            favourite_set,
            lang_list,
            lang_get,
            lang_create,
            lang_update,
            open_folder,
            write_text,
            cursor_park,
            read_asset,
            video_list,
            video_open,
            video_frames,
            video_close,
            splash_list,
            sound_info,
            sound_emitters,
            sound_records,
            sound_gens,
            sound_fallbacks,
            regions_list,
            music_list,
            region_sounds,
            sound_pcm,
            mesh_data,
            assets_bundle,
            texture_data,
            cpu_threads,
            plugins_lenient,
            viewer_profile_read,
            cell_coverage,
            ori,
            viewer_profile_write,
        ])
}

#[cfg(test)]
mod ground_normal_tests {
    use super::*;

    /// r23 section 6: heights with no VNML are lit straight up, on a slope too.
    #[test]
    fn a_land_without_vnml_is_lit_straight_up_whatever_the_slope() {
        let mut heights = Box::new([0f32; VERTS * VERTS]);
        for (i, h) in heights.iter_mut().enumerate() {
            *h = (i % VERTS) as f32 * 40.0; // a steep ramp to the east
        }
        let mut land = viewcore::land::Land { grid: (0, 0), heights, normals: None, colours: None, vtex: Box::new([0u16; 256]), plugin: 0 };
        assert_eq!(ground_normal(&land, 10, 10), [0.0, 0.0, 1.0]);
        assert_eq!(ground_normal(&land, 0, 64), [0.0, 0.0, 1.0]);
        // With a VNML it is the record's own: here one leaning east.
        let mut n = Box::new([0i8; VERTS * VERTS * 3]);
        for v in 0..VERTS * VERTS {
            n[v * 3] = 90;
            n[v * 3 + 2] = 90;
        }
        land.normals = Some(n);
        let got = ground_normal(&land, 10, 10);
        assert!(got[0] > 0.5 && got[2] < 0.9, "{got:?}");
    }
}
