//! The Preview's read tools on the standalone server (PLAN, merge-back steps 5 and 6): the
//! sounds, music and regions of a load order and its OpenMW Lua scan, answered from `viewcore`
//! itself, the engine the program's Preview runs on. The program's commands and these call the
//! same functions (`viewcore::soundlist`, `viewcore::luascan`, `viewcore::openinstall`), so a
//! setup gives the same answer here as in the program; the server the program hosts still asks
//! its window.
//!
//! The install is opened when a tool first needs it and kept: the overlay (an index of the data
//! folders' files and the archives) for all of them, the world (every plugin parsed, the slow
//! part) only for the tools that read records. It is opened again when the setup's file or any
//! plugin it loads has changed, or ten minutes have passed (a loose sound or track added since
//! is then seen).

use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime};

use serde_json::Value;
use viewcore::vfs::Vfs;
use viewcore::world::World;

use crate::editor::Finding;
use crate::engine::Config;
use crate::program::{LuaFinding, LuaScan, LuaScript, WindowVerify};

/// How long an opened install is kept before the data folders are read again.
const KEPT: Duration = Duration::from_secs(600);

/// One opened install.
pub struct Install {
    l: viewcore::layout::Layout,
    vfs: Vfs,
    order_file: String,
    /// The plugins the load order names that were found, in order.
    paths: Vec<PathBuf>,
    /// The setup's file and the plugins as they were when this was opened.
    stamps: Vec<(PathBuf, Option<(SystemTime, u64)>)>,
    opened: Instant,
    world: OnceLock<Arc<World>>,
}

/// What a file looks like from outside: its time and size, `None` when it cannot be read.
fn stamp(p: &std::path::Path) -> Option<(SystemTime, u64)> {
    let m = std::fs::metadata(p).ok()?;
    Some((m.modified().ok()?, m.len()))
}

impl Install {
    fn open(config: &Config) -> Result<Install, String> {
        let spec = ordercore::install::spec(&config.setup);
        // The overlay's index is the program's own file, in its own folder; with `--no-cache`
        // nothing is kept between runs.
        let index = config.cache.as_ref().and_then(|_| ordercore::appdir::program_dir().ok()).map(|d| d.join(viewcore::vfsindex::FILE));
        let o = viewcore::openinstall::open_overlay(spec.kind.name(), &spec.path, spec.profile.as_deref(), index.as_deref(), &|_, _| {})?;
        let paths: Vec<PathBuf> = o.order.iter().filter_map(|n| o.vfs.resolve_disk(n).map(|p| p.to_path_buf())).collect();
        let mut stamps: Vec<(PathBuf, Option<(SystemTime, u64)>)> = paths.iter().map(|p| (p.clone(), stamp(p))).collect();
        let order = PathBuf::from(&o.order_file);
        stamps.push((order.clone(), stamp(&order)));
        Ok(Install { l: o.l, vfs: o.vfs, order_file: o.order_file, paths, stamps, opened: Instant::now(), world: OnceLock::new() })
    }

    /// Whether what this was opened from is as it was.
    fn current(&self) -> bool {
        self.opened.elapsed() < KEPT && self.stamps.iter().all(|(p, s)| stamp(p) == *s)
    }

    /// The world the plugins make, parsed the first time it is asked for.
    fn world(&self) -> &Arc<World> {
        self.world.get_or_init(|| Arc::new(viewcore::openinstall::load_world(&self.l, &self.vfs, &self.paths, &|_, _| {})))
    }
}

/// The kept install, opened (again) when it is missing or out of date.
pub fn install(slot: &Mutex<Option<Arc<Install>>>, config: &Config) -> Result<Arc<Install>, String> {
    let mut held = slot.lock().map_err(|_| "the opened install failed".to_string())?;
    if let Some(i) = held.as_ref().filter(|i| i.current()) {
        return Ok(i.clone());
    }
    let i = Arc::new(Install::open(config)?);
    *held = Some(i.clone());
    Ok(i)
}

fn text<'a>(args: &'a Value, key: &str) -> &'a str {
    args.get(key).and_then(Value::as_str).unwrap_or("")
}

/// The answer to one of the program's world commands (what the window's `world` op runs), as
/// the JSON text that command sends the page: `regions_list`, `region_sounds`, `music_list`,
/// `sound_info`, `sound_records` and `sound_fallbacks`.
pub fn command(i: &Install, cmd: &str, args: &Value) -> Result<String, String> {
    let no_install = || viewcore::msg!("eng.no_install");
    match cmd {
        "regions_list" => Ok(viewcore::soundlist::regions(i.world())),
        "region_sounds" => Ok(viewcore::soundlist::region_sounds(i.world(), text(args, "region"))),
        "music_list" => Ok(viewcore::soundlist::music(&i.vfs, text(args, "kind"))),
        "sound_info" => {
            let n = args.get("n").and_then(Value::as_u64).unwrap_or(1) as usize;
            viewcore::soundlist::info(&i.vfs, text(args, "path"), n)
        }
        "sound_records" => {
            let ids: Vec<String> = args.get("ids").and_then(Value::as_array).map(|a| a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect()).unwrap_or_default();
            Ok(viewcore::soundlist::records(i.world(), &ids))
        }
        "sound_fallbacks" if i.order_file.is_empty() => Err(no_install()),
        "sound_fallbacks" => Ok(viewcore::soundlist::fallbacks(std::path::Path::new(&i.order_file))),
        _ => Err(format!("no world command {cmd:?}")),
    }
}

/// Verify's sound and archive-date findings over the queue, for a server with no program window:
/// the Editor's `editVerify` with the sound files opened and looked for in the overlay, as the
/// program's `editor_link` answers it (`viewcore::soundlist::sound_problem`,
/// `viewcore::vfs::older_loose_notes`), cut to what the window's `verify` op sends back (the
/// findings on `sound_path` and the `Archive` notes).
pub fn verify(i: &Install, links: &editcore::links::Links) -> Result<WindowVerify, String> {
    let exists = |p: &str| i.vfs.resolve(p).is_some();
    let sound = |name: &str| viewcore::soundlist::sound_problem(&i.vfs, name);
    let ctx = editcore::links::Ctx { file_exists: Some(&exists), sound_problem: Some(&sound) };
    let answer = links.call_with("editVerify", "{}", &ctx)?;
    let v: Value = serde_json::from_str(&answer).map_err(|e| format!("Verify answered what it should not ({e})"))?;
    let found = v["findings"].as_array().into_iter().flatten().filter(|f| f["path"] == "sound_path").map(crate::editor::finding).collect();
    // OpenMW lets a loose file win whatever its time: the notes are the original engine's.
    let dated = if viewcore::luascan::is_openmw_cfg(std::path::Path::new(&i.order_file)) { Vec::new() } else { viewcore::vfs::older_loose_notes(&i.vfs) };
    let archive = dated
        .into_iter()
        .map(|(archive, message)| Finding { level: "info".into(), check: "Archive".into(), id: archive, message, ..Finding::default() })
        .collect();
    Ok(WindowVerify { checked: v["checked"].as_u64().unwrap_or(0), sound: found, archive })
}

/// The Editor's Lua scan over the install (`lua_scan` of the program: the engine's reader over the
/// overlay, packed scripts included), in the shape the window's page gives it.
pub fn lua_scan(i: &Install) -> Result<LuaScan, String> {
    let s = viewcore::luascan::scan(&i.vfs, Some(std::path::Path::new(&i.order_file)))?;
    Ok(LuaScan {
        openmw: s.api.as_ref().map(|a| a.openmw.clone()),
        revision: s.api.as_ref().map(|a| a.revision),
        resources: s.api.as_ref().and_then(|a| a.resources.clone()),
        note: s.note,
        scripts: s
            .scripts
            .into_iter()
            .map(|c| LuaScript { path: c.path, flags: c.flags, file: c.file, providers: c.providers as u64, interface: c.interface, handlers: c.handlers })
            .collect(),
        findings: s.findings.into_iter().map(|(path, severity, code, line, message)| LuaFinding { path, severity, code, line, message }).collect(),
    })
}
