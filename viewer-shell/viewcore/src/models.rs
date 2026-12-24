//! The base animation models OpenMW's `settings.cfg` names, `[Models]`.
//!
//! OpenMW animates every humanoid from a shared animation file - `xbaseanim` and the `.kf`
//! `xbaseanimkf` - and a female NPC from `xbaseanimfemale`; a mod can point them at its own.
//! Wraithguard used to name `xbase_anim.nif` outright. [`Models`] carries the names: the
//! defaults are the ones that were written out, so a setup with no `settings.cfg`, or one that
//! sets nothing in `[Models]`, draws as it always did. The world keeps them
//! (`NpcTables::models`) and everything that wants a base reads them from there.
//!
//! Keys read (OpenMW's `settings-default.cfg`): `xbaseanim`, `xbaseanimkf`, `xbaseanimfemale`,
//! `xbaseanimfemalekf`, and the base skeletons `baseanim`, `baseanimfemale`, `baseanimkna`.
//! OpenMW has no `xbaseanimkna`; Wraithguard reads that name and `xbaseanimknakf` for the
//! beast races' own base (the file Morrowind ships), which OpenMW does not read.

use std::path::{Path, PathBuf};

use gardenfell_bytes::ini::{lookup, section};

use crate::nif::KfSequence;
use crate::vfs::Vfs;

/// The base animation and skeleton files, as mesh paths (no `meshes/`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Models {
    /// The shared animation model; its `.kf` is the one beside it unless `xbaseanim_kf` says.
    pub xbaseanim: String,
    pub xbaseanim_kf: Option<String>,
    /// A female NPC's own; `None` unless the settings name one (she animates by `xbaseanim`).
    pub xbaseanimfemale: Option<String>,
    pub xbaseanimfemale_kf: Option<String>,
    /// The beast races' shared animation model.
    pub xbaseanimkna: String,
    pub xbaseanimkna_kf: Option<String>,
    /// The NPC skeletons: male, female, beast.
    pub baseanim: String,
    pub baseanimfemale: String,
    pub baseanimkna: String,
}

impl Default for Models {
    fn default() -> Self {
        Models {
            xbaseanim: "xbase_anim.nif".into(),
            xbaseanim_kf: None,
            xbaseanimfemale: None,
            xbaseanimfemale_kf: None,
            xbaseanimkna: "xbase_animkna.nif".into(),
            xbaseanimkna_kf: None,
            baseanim: "base_anim.nif".into(),
            baseanimfemale: "base_anim_female.nif".into(),
            baseanimkna: "base_animkna.nif".into(),
        }
    }
}

/// A `settings.cfg` path as a mesh path: `meshes/` taken off, slashes as the VFS reads them.
fn mesh_path(v: &str) -> Option<String> {
    let v = v.trim().trim_matches('"').replace('\\', "/");
    let v = v.trim_start_matches('/');
    let low = v.to_ascii_lowercase();
    let v = if low.starts_with("meshes/") { &v[7..] } else { v };
    (!v.is_empty()).then(|| v.to_string())
}

/// Where OpenMW's `settings.cfg` is for this openmw.cfg: the user config folder of the cfg
/// chain, else beside the cfg.
pub fn settings_cfg_path(order_file: &Path) -> Option<PathBuf> {
    let user_dir = gardenfell_bytes::openmwcfg::read(order_file).user_config_dir();
    user_dir.map(|d| d.join("settings.cfg")).into_iter().chain(order_file.parent().map(|p| p.join("settings.cfg"))).find(|p| p.is_file())
}

impl Models {
    /// The `[Models]` block of a `settings.cfg`'s text; a key it does not set keeps its default.
    pub fn from_settings(text: &str) -> Models {
        let sec = section(text, "Models");
        let get = |k: &str| lookup(&sec, k).and_then(mesh_path);
        let mut m = Models::default();
        if let Some(v) = get("xbaseanim") {
            m.xbaseanim = v;
        }
        if let Some(v) = get("xbaseanimkna") {
            m.xbaseanimkna = v;
        }
        m.xbaseanim_kf = get("xbaseanimkf");
        m.xbaseanimfemale = get("xbaseanimfemale");
        m.xbaseanimfemale_kf = get("xbaseanimfemalekf");
        m.xbaseanimkna_kf = get("xbaseanimknakf");
        for (key, to) in [("baseanim", &mut m.baseanim), ("baseanimfemale", &mut m.baseanimfemale), ("baseanimkna", &mut m.baseanimkna)] {
            if let Some(v) = get(key) {
                *to = v;
            }
        }
        m
    }

    /// The models this setup's OpenMW is set to: its `settings.cfg`'s `[Models]`, or the
    /// defaults where it is not an OpenMW setup or there is no such file.
    pub fn read(order_file: &Path) -> Models {
        if !crate::luascan::is_openmw_cfg(order_file) {
            return Models::default();
        }
        settings_cfg_path(order_file)
            .and_then(|p| gardenfell_bytes::codepage::read_text(&p).ok())
            .map(|t| Models::from_settings(&t))
            .unwrap_or_default()
    }

    /// The base animation a humanoid plays by: model and the `.kf` it names, if it names one.
    /// A female takes her own when the settings name one, a beast the beast base.
    pub fn xbase(&self, beast: bool, female: bool) -> (&str, Option<&str>) {
        if beast {
            (&self.xbaseanimkna, self.xbaseanimkna_kf.as_deref())
        } else if let (true, Some(f)) = (female, self.xbaseanimfemale.as_deref()) {
            (f, self.xbaseanimfemale_kf.as_deref())
        } else {
            (&self.xbaseanim, self.xbaseanim_kf.as_deref())
        }
    }

    /// The NPC skeleton file for a body.
    pub fn skeleton(&self, beast: bool, female: bool) -> &str {
        if beast {
            &self.baseanimkna
        } else if female {
            &self.baseanimfemale
        } else {
            &self.baseanim
        }
    }

    /// The base animation's keys, read from the files.
    pub fn xbase_kf(&self, vfs: &Vfs, beast: bool, female: bool) -> Option<KfSequence> {
        let (nif, kf) = self.xbase(beast, female);
        match kf {
            Some(k) => kf_at(vfs, k),
            None => kf_beside(vfs, nif),
        }
    }

    /// The files a person plays by, lowest first: each a `.kf`, or the model it lies beside. As the game layers them
    /// (cs-ghidra/archive/r44_anim.md 3b): the man's, with a woman's over it (groups hers lacks come from his); a beast's own,
    /// with the swimming one over it for an Argonian; in the first person the `.1st` ones, a beast's over the man's
    /// or woman's.
    pub fn person_files(&self, who: Person) -> Vec<String> {
        let named = |(nif, kf): (&str, Option<&str>)| kf.unwrap_or(nif).to_string();
        let f = |s: &str| s.to_string();
        if who.first {
            let mut out = vec![f("xbase_anim.1st.nif")];
            if who.beast {
                out.push(f("xbase_animkna.1st.nif"));
            } else if who.female {
                out.push(f("xbase_anim_female.1st.nif"));
            }
            return out;
        }
        let mut out = vec![named(self.xbase(who.beast, false))];
        if who.beast && who.argonian {
            out.push(f("xargonian_swimkna.nif"));
        }
        if who.female && !who.beast {
            out.push(match &self.xbaseanimfemale {
                Some(_) => named(self.xbase(false, true)),
                None => f("xbase_anim_female.nif"),
            });
        }
        out
    }

    /// [`Self::person_files`] read, those the setup has, then the `.kf` beside the person's own model.
    pub fn person_kfs(&self, vfs: &Vfs, who: Person, own: Option<&str>) -> Vec<KfSequence> {
        let files = self.person_files(who);
        files.iter().map(String::as_str).chain(own).filter_map(|f| person_loc(vfs, f)).filter_map(|l| kf_read(vfs, &l)).map(|k| (*k).clone()).collect()
    }

    /// The creatures' (Biped) base: the male humanoid's.
    pub fn creature_base_kf(&self, vfs: &Vfs) -> Option<KfSequence> {
        self.xbase_kf(vfs, false, false)
    }

    /// The animation sources a model plays by, base first (OpenMW's `Animation::addAnimSource`): a
    /// Biped creature's is the base under its own `.kf`, any other model's its own alone.
    pub fn anim_sources(&self, vfs: &Vfs, mesh: &str, biped: bool) -> Vec<KfSequence> {
        let mut out = Vec::new();
        if biped {
            out.extend(self.creature_base_kf(vfs));
        }
        out.extend(kf_beside(vfs, mesh));
        out
    }

    /// The one `.kf` a mesh is posed from, for the picture and for its collision hull alike (the
    /// hull is built from the pose the viewport draws): [`idle_source`] of [`Self::anim_sources`]
    /// for a Biped creature's mesh, the mesh's own `.kf` beside it for any other.
    pub fn pose_kf(&self, vfs: &Vfs, mesh: &str, biped: bool) -> Option<KfSequence> {
        if biped {
            idle_source(self.anim_sources(vfs, mesh, true))
        } else {
            kf_beside(vfs, mesh)
        }
    }
}

/// The one source a still picture of a model is posed from: the last that has an idle (its own,
/// else the base's), else the last, else none.
pub fn idle_source(mut kfs: Vec<KfSequence>) -> Option<KfSequence> {
    match kfs.iter().rposition(|k| k.idle().is_some()) {
        Some(i) => Some(kfs.swap_remove(i)),
        None => kfs.pop(),
    }
}

/// A `.kf` at this exact path, looked up the way a mesh is.
fn kf_at(vfs: &Vfs, path: &str) -> Option<KfSequence> {
    let loc = vfs.resolve_mesh(path).or_else(|| vfs.resolve(path))?;
    kf_read(vfs, &loc).as_deref().cloned()
}

/// The `.kf` beside a mesh (`gardenfell_world::world::kf_beside`'s rule), read and parsed once a file.
///
/// Every mesh payload, group list and animation pool asked for its file again, and a humanoid's is the
/// whole of `xbase_anim.kf` (megabytes of keys): a town's actors changing their idle kept every core
/// parsing the same three files (Static's recording, 2026-12-22: 160 s of engine time for 7 meshes).
pub fn kf_beside(vfs: &Vfs, mesh: &str) -> Option<KfSequence> {
    let loc = kf_loc(vfs, mesh)?;
    kf_read(vfs, &loc).as_deref().cloned()
}

/// Where the `.kf` beside a mesh resolves, or `None` when it has none.
fn kf_loc(vfs: &Vfs, mesh: &str) -> Option<crate::vfs::Loc> {
    let dot = mesh.rfind('.')?;
    if mesh[dot..].contains(['\\', '/']) {
        return None;
    }
    let kf = format!("{}.kf", &mesh[..dot]);
    vfs.resolve_mesh(&kf).or_else(|| vfs.resolve(&kf))
}

/// A file's name for the cache: where it resolves and, for a loose one, its size and time, so one
/// written again is read again.
fn kf_key(vfs: &Vfs, loc: &crate::vfs::Loc) -> String {
    let id = loc.ident(vfs);
    let crate::vfs::Loc::Disk(p) = loc else { return id };
    match std::fs::metadata(p) {
        Ok(m) => {
            let at = m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_nanos());
            format!("{id}|{}|{at}", m.len())
        }
        Err(_) => id,
    }
}

type KfSlot = std::sync::Arc<std::sync::OnceLock<Option<std::sync::Arc<KfSequence>>>>;

/// A `.kf`, parsed once and shared: two asked for together wait on the one read.
fn kf_read(vfs: &Vfs, loc: &crate::vfs::Loc) -> Option<std::sync::Arc<KfSequence>> {
    static READ: std::sync::OnceLock<std::sync::Mutex<std::collections::HashMap<String, KfSlot>>> = std::sync::OnceLock::new();
    let slot = {
        let mut m = READ.get_or_init(Default::default).lock().unwrap_or_else(|p| p.into_inner());
        // A setup animates from a few hundred files; past that (other setups opened since) it starts over.
        if m.len() > 1024 {
            m.clear();
        }
        m.entry(kf_key(vfs, loc)).or_default().clone()
    };
    slot.get_or_init(|| vfs.load(loc).and_then(|b| crate::nif::parse_kf(&b)).map(std::sync::Arc::new)).clone()
}

/// Who plays by the shared files ([`Models::person_files`]): `first` is the player's body in the first person.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Person {
    pub beast: bool,
    pub female: bool,
    pub argonian: bool,
    pub first: bool,
}

/// Where one of a person's files is: the `.kf` itself, or the one beside the model it names.
fn person_loc(vfs: &Vfs, f: &str) -> Option<crate::vfs::Loc> {
    if f.to_ascii_lowercase().ends_with(".kf") {
        vfs.resolve_mesh(f).or_else(|| vfs.resolve(f))
    } else {
        kf_loc(vfs, f)
    }
}

/// What names a set of animation sources: the files, base first, as [`Models::anim_sources`] and
/// [`Models::person_kfs`] take them. Two models with one name have one animation pool, however many NPCs
/// stand on it. Empty for none.
pub fn sources_key(models: &Models, vfs: &Vfs, base: Option<Person>, own: Option<&str>) -> String {
    let files = base.map(|who| models.person_files(who)).unwrap_or_default();
    files.iter().map(String::as_str).chain(own).filter_map(|f| person_loc(vfs, f)).map(|l| kf_key(vfs, &l)).collect::<Vec<_>>().join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nothing_set_is_what_was_written_out() {
        let d = Models::default();
        assert_eq!(Models::from_settings(""), d);
        assert_eq!(Models::from_settings("[Models]\n[Shaders]\nlighting method = legacy\n"), d);
        assert_eq!(d.xbase(false, false), ("xbase_anim.nif", None));
        assert_eq!(d.xbase(false, true), ("xbase_anim.nif", None), "a female animates by the shared one unless named");
        assert_eq!(d.xbase(true, false), ("xbase_animkna.nif", None));
        assert_eq!((d.skeleton(false, false), d.skeleton(false, true), d.skeleton(true, true)), ("base_anim.nif", "base_anim_female.nif", "base_animkna.nif"));
    }

    #[test]
    fn the_models_block_names_the_bases() {
        let t = "[Shaders]\nxbaseanim = nope.nif\n[Models]\nxbaseanim = meshes/mod/my_anim.nif\nxbaseanimkf = Meshes\\mod\\my_anim2.kf\n\
                 xbaseanimfemale = meshes/mod/f.nif\nbaseanimkna = meshes/mod/kna.nif\n";
        let m = Models::from_settings(t);
        assert_eq!(m.xbase(false, false), ("mod/my_anim.nif", Some("mod/my_anim2.kf")));
        assert_eq!(m.xbase(false, true), ("mod/f.nif", None));
        assert_eq!(m.xbase(true, true).0, "xbase_animkna.nif");
        assert_eq!(m.skeleton(true, false), "mod/kna.nif");
        assert_eq!(m.skeleton(false, false), "base_anim.nif", "the key it leaves out keeps its default");
    }

    #[test]
    fn a_person_plays_by_the_files_the_game_layers() {
        let who = |beast, female, argonian, first| Person { beast, female, argonian, first };
        let m = Models::default();
        assert_eq!(m.person_files(who(false, false, false, false)), ["xbase_anim.nif"]);
        assert_eq!(m.person_files(who(false, true, false, false)), ["xbase_anim.nif", "xbase_anim_female.nif"]);
        assert_eq!(m.person_files(who(true, true, false, false)), ["xbase_animkna.nif"], "a beast's sex does not matter");
        assert_eq!(m.person_files(who(true, false, true, false)), ["xbase_animkna.nif", "xargonian_swimkna.nif"]);
        assert_eq!(m.person_files(who(false, true, false, true)), ["xbase_anim.1st.nif", "xbase_anim_female.1st.nif"]);
        assert_eq!(m.person_files(who(true, true, true, true)), ["xbase_anim.1st.nif", "xbase_animkna.1st.nif"]);
        let own = Models::from_settings("[Models]\nxbaseanimkf = a/b.kf\nxbaseanimfemale = meshes/f.nif\n");
        assert_eq!(own.person_files(who(false, true, false, false)), ["a/b.kf", "f.nif"]);
    }

    fn kf_with(idle_stop: Option<f32>, tag: &str) -> KfSequence {
        let text_keys = match idle_stop {
            Some(e) => vec![(0.0, "Idle: Start".to_string()), (e, "Idle: Stop".to_string())],
            None => vec![(0.0, format!("{tag}: Start"))],
        };
        KfSequence { text_keys, ..Default::default() }
    }

    #[test]
    fn the_pose_source_is_the_last_with_an_idle() {
        // Base under the creature's own: its own idle wins; with none of its own, the base's.
        let a = idle_source(vec![kf_with(Some(1.0), ""), kf_with(Some(2.0), "")]).unwrap();
        assert_eq!(a.idle(), Some((0.0, 2.0)));
        let b = idle_source(vec![kf_with(Some(1.0), ""), kf_with(None, "Attack")]).unwrap();
        assert_eq!(b.idle(), Some((0.0, 1.0)), "the base's idle, the creature's file having none");
        let c = idle_source(vec![kf_with(None, "A"), kf_with(None, "B")]).unwrap();
        assert!(c.idle().is_none() && c.text_keys[0].1 == "B: Start", "no idle anywhere: the last");
        assert!(idle_source(Vec::new()).is_none());
    }

    /// A Biped mesh's hull is posed from the base's idle (here the creature's own `.kf` is not a
    /// readable one, so only the base can answer); any other mesh from its own `.kf`, with no
    /// base needed at all.
    #[test]
    fn a_biped_hull_is_posed_by_the_base_idle_and_any_other_by_its_own_kf() {
        let kf = std::fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/../gardenfell/crates/gardenfell-nif/tests/fixtures/xtr_cr_bonelord_grt_01.kf"))
            .expect("the fixture .kf");
        let want = crate::nif::parse_kf(&kf).expect("it parses");
        assert!(want.idle().is_some());
        let root = std::env::temp_dir().join(format!("wg_models_pose_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("meshes/r")).unwrap();
        // The base's file; a Biped creature's own that is no `.kf`; a plain mesh's own that is one.
        std::fs::write(root.join("meshes/xbase_anim.kf"), &kf).unwrap();
        std::fs::write(root.join("meshes/r/dremora.kf"), b"not a kf").unwrap();
        std::fs::write(root.join("meshes/r/xplain.kf"), &kf).unwrap();
        let vfs = Vfs::with_roots(&[("t".to_string(), root.clone())]);
        let m = Models::default();
        let keys = |k: Option<KfSequence>| k.map(|k| k.text_keys);
        assert_eq!(keys(m.pose_kf(&vfs, "r\\dremora.nif", true)), Some(want.text_keys.clone()), "the base's idle");
        assert_eq!(keys(m.pose_kf(&vfs, "r\\dremora.nif", false)), None, "not Biped: its own, which is none");
        // Not Biped: its own `.kf`, with or without a base.
        assert_eq!(keys(m.pose_kf(&vfs, "r\\xplain.nif", false)), Some(want.text_keys.clone()));
        std::fs::remove_file(root.join("meshes/xbase_anim.kf")).unwrap();
        let vfs = Vfs::with_roots(&[("t".to_string(), root.clone())]);
        assert_eq!(keys(m.pose_kf(&vfs, "r\\xplain.nif", false)), Some(want.text_keys));
        assert!(m.pose_kf(&vfs, "r\\dremora.nif", true).is_none(), "Biped, but no base and no `.kf` of its own");
        let _ = std::fs::remove_dir_all(&root);
    }
}
