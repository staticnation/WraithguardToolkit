//! Opening an install: the layout, the overlay of its data folders and archives, the load order
//! and the world those plugins make. The Tauri shell's `open_install` and the standalone MCP
//! server's Preview tools (`regions`, `music`, `sound_file`, `sound_records`, `lua_scan`) read
//! an install through these two functions, so a setup gives one answer in both.

use std::path::{Path, PathBuf};

use crate::layout;
use crate::vfs::Vfs;
use crate::world::{read_load_order, World};

/* Round 18bi: everything a connect does *before* it parses a plugin, in one place.

   It used to be the first seventy lines of `open_install` and nothing else needed it.
   Now the plugin chooser does: to show the load order and say what needs what, it has to
   resolve the install and index the overlay, and that walk — every file of every enabled
   mod, and Robin has hundreds — is far too expensive to do twice per connect. So the
   probe does it, hands the result to `App.pending`, and the `open_install` that follows
   takes it rather than repeating it. */
pub struct Opened {
    pub l: layout::Layout,
    pub vfs: Vfs,
    /// What the install has switched **on**, in load order. This is what a run parses when
    /// nobody has chosen otherwise.
    pub order: Vec<String>,
    /// Round 18bl: every plugin file the overlay holds, with where each is on disk.
    ///
    /// Kept raw rather than arranged. Working out the display order means reading a header
    /// per plugin for OpenMW's dependency walk, and a connect that never opens the chooser
    /// — the command line, a scripted run, every browser suite — would be paying for a list
    /// nothing reads. `plugins::arrange` is called where the answer is wanted.
    pub on_disk: Vec<(String, PathBuf)>,
    pub order_file: String,
    pub dirs: Vec<(String, PathBuf)>,
    pub warnings: Vec<String>,
    /// Round 18cr: what the overlay cost, for the connect log - the layout, the index
    /// walk over every root, the archives, the plugin listing; milliseconds each.
    pub ms: [u64; 4],
    /// Wraithguard: how many roots came from the saved index and how many were walked.
    pub index_stats: crate::vfsindex::Stats,
}


/// Resolves the install `kind` (`vanilla`, `mo2` or `openmw`) names at `path` (and the MO2
/// `profile`) and indexes its overlay. `index_cache` is where the walk's index is kept between
/// runs (`vfsindex::FILE` in the program's folder; `None`: always walked). `step` hears the
/// stage the connect is on (`index`, `archives`) with a count where it has one.
pub fn open_overlay(kind: &str, path: &str, profile: Option<&str>, index_cache: Option<&Path>, step: &dyn Fn(&'static str, u64)) -> Result<Opened, String> {
    let p = PathBuf::from(path);
    let clock = std::time::Instant::now();
    let lap = |since: &mut u128| { let now = clock.elapsed().as_millis(); let d = now - *since; *since = now; d as u64 };
    let mut since = 0u128;
    let l = match kind {
        // Wraithguard: the plugin list from the Morrowind.ini MO2 itself reads (profile-specific INIs
        // on: the profile's, off: the game folder's), not whichever copy lists plugins.
        "mo2" => crate::ordercore::install::mo2_layout(&p, profile)?,
        "openmw" => layout::openmw(&p)?,
        _ => layout::vanilla(&p)?,
    };

    let dirs: Vec<(String, PathBuf)> = l
        .roots
        .iter()
        .map(|p| {
            let label = p.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
            (label, p.clone())
        })
        .collect();

    let order_file = l.order_file.to_string_lossy().to_string();
    let mut order = read_load_order(&l.order_file);
    /* Wraithguard: a plain Morrowind install loads its plugins by the dates of the files, masters
       first; its ini says which load, not in what order, and `read_load_order` gives the ini's
       `GameFileN` order. Every other page reads the setup through `ordercore::install`, which
       sorts it by date (`by_date`); the world has to be built in the same order or it draws
       what the game does not load. MO2's list and an OpenMW cfg are the order as written. */
    if l.mo2_base.is_none() && !crate::luascan::is_openmw_cfg(&l.order_file) {
        let data: Vec<PathBuf> = l.roots.iter().rev().filter(|d| d.is_dir()).cloned().collect();
        order = crate::ordercore::install::by_date(&order, &data);
    }
    /* Wraithguard: and the `groundcover=` plugins after them, as OpenMW loads them - their
       references are the grass the viewer draws (`World::groundcover`, addGroundcoverRuns).
       Gardenfell's `read_load_order` reads `content=` only (it makes its own grass), and
       since the 18hu rebase no grass was drawn at all (Static, 2026-10-13). */
    if crate::luascan::is_openmw_cfg(&l.order_file) {
        for g in crate::world::read_groundcover(&l.order_file) {
            if !order.iter().any(|o| o.eq_ignore_ascii_case(&g)) {
                order.push(g);
            }
        }
    }
    if order.is_empty() {
        /* Round 18ab. A config can name every directory in a setup and still not say what
           to load. Robin's does: 912 `data=` lines, the vanilla Data Files among them, and
           not one `content=` line naming a plugin — the shape a mod manager's OpenMW export
           leaves when it writes the directories but not the enabled plugin list, and the
           shape the launcher leaves before anything has been ticked in its Data Files tab.
           A data directory is only a place to look; a plugin is loaded because a `content=`
           line names it, and the order those lines are in *is* the load order. So the
           program had nothing to open and said so far too quietly. This says what is
           missing, proves the file was read by counting what it did find, and names the two
           ways the list gets written. */
        if kind == "openmw" {
            return Err(crate::msg!(
                if dirs.len() == 1 { "eng.openmw_no_content.one" } else { "eng.openmw_no_content.other" },
                file = order_file,
                n = dirs.len()
            ));
        }
        return Err(crate::msg!("eng.order_no_plugins", file = order_file));
    }

    let ms_layout = lap(&mut since);
    /* Wraithguard: the index from the last connect where its folders are unchanged
       (`vfsindex`): walking every file of every root was about 4 s on a large install. */
    step("index", dirs.len() as u64);
    let (mut vfs, index_stats) = crate::vfsindex::overlay(&dirs, index_cache);
    let ms_index = lap(&mut since);
    // The archives (round 11 item 10), opened by the overlay itself since round 18bo so
    // that `gdn_cli` cannot end up with a different one — see `Vfs::add_archives_named_by`.
    let mut warnings = l.warnings.clone();
    step("archives", 0);
    warnings.extend(vfs.add_archives_named_by(&l.order_file));
    let ms_archives = lap(&mut since);
    let on_disk = vfs.plugin_files();
    let ms_plugins = lap(&mut since);
    Ok(Opened { l, vfs, order, on_disk, order_file, dirs, warnings, ms: [ms_layout, ms_index, ms_archives, ms_plugins], index_stats })
}

/// The world the plugins at `paths` make, in order, as the program loads it for the Preview:
/// the base animation files, OpenMW's rules for the setup's `openmw.cfg` and the groundcover
/// plugins marked. `step` hears `load` and `finish`.
pub fn load_world(l: &layout::Layout, vfs: &Vfs, paths: &[PathBuf], step: &dyn Fn(&'static str, u64)) -> World {
    step("load", paths.len() as u64);
    /* Wraithguard (0026): the base animation files OpenMW's settings.cfg names (`[Models]`), read
       before the load: the hook that poses a mesh's collision hull needs them, so a Biped
       creature's hull is posed as its picture is (the base's idle, its own `.kf` over it). */
    let models = crate::models::Models::read(&l.order_file);
    let pose_models = models.clone();
    let world = World::load_with(
        paths,
        vfs,
        true,
        &crate::world::LoadOpts {
            script_plays: true,
            pose_kf: Some(crate::world::PoseKf(std::sync::Arc::new(move |v, mesh, biped| pose_models.pose_kf(v, mesh, biped)))),
            ..crate::world::LoadOpts::for_order_file(&l.order_file)
        },
    );
    let mut world = world;
    step("finish", 0);
    // Wraithguard: which plugins are grass (`groundcover=`), so their references go to
    // the grass renderer.
    let gc = if crate::luascan::is_openmw_cfg(&l.order_file) {
        crate::world::read_groundcover(&l.order_file)
    } else {
        Vec::new() // a Morrowind.ini has no groundcover
    };
    world.groundcover = world
        .plugins
        .iter()
        .enumerate()
        .filter(|(_, p)| gc.iter().any(|g| g.eq_ignore_ascii_case(p)))
        .map(|(i, _)| i)
        .collect();
    // The base animation files (`[Models]`), read above.
    world.npc.models = models;
    world
}
