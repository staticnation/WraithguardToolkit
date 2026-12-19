//! The Load order page's downloads (G-18): Update rules, and Sources' `plugin-order.yml` and a
//! curated list's data paths (`ordercore::updates`, which decides what is safe to do with what
//! comes back; this gives it a network and the server's two calls).
//!
//! **The server reaches out only here, and only to these sources.** The sources are the ones the
//! program uses (the mlox rules repository, MOMW's `plugin-order.yml`, MOMW's cfg-generator API);
//! the person who starts the server may repoint them with the same three environment variables
//! the program reads (`MLOX_RULES_URL_TEMPLATE`, `MLOX_PLUGIN_ORDER_URL`, `MOMW_API_HOST`). The
//! model names no URL and no path: the files written are the ones the server was started with
//! (`--rules`, `--plugin-order-yml`, `--data-paths-cache`), and a list name is checked to be a plain
//! name before it goes into a request. Downloads are https only (a redirect is held to it too),
//! capped at 32 MB, and refused unless they look like what they are meant to be.
//!
//! Each tool is two calls, like the other writers. The flows of `ordercore::updates` download,
//! check and write in one go, so they run on throwaway copies of the files: the dry run shows what
//! would change (a diff, or "already up to date") and a token; the confirmed call downloads again
//! and writes only if it got the same bytes (the token covers them), so what is written is what
//! was shown. The old file is kept as `.bak-<stamp>`.

use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use ordercore::updates::{self as up, Env, Transport};

use crate::engine::Config;
use crate::write::{self, Proposal, WriteAnswer};

/// How long a download may take, as the program's.
const TIMEOUT: u64 = 30;

/// The network: one GET, at most `max_bytes` of the body, https only (the program's `Net`).
pub struct Net;

impl Transport for Net {
    fn get(&self, url: &str, timeout_secs: u64, max_bytes: usize) -> Result<Vec<u8>, String> {
        // https only, and a redirect is held to it too: a source that is plain http, or an https
        // one that redirects to http, is refused rather than read over a network anyone on the
        // path can change.
        let agent: ureq::Agent = ureq::Agent::config_builder()
            .timeout_global(Some(std::time::Duration::from_secs(timeout_secs)))
            .https_only(true)
            .max_redirects(5)
            .build()
            .into();
        let mut resp = agent.get(url).call().map_err(|e| format!("{e} (downloads are https only)"))?;
        let mut out = Vec::new();
        resp.body_mut().as_reader().take(max_bytes as u64).read_to_end(&mut out).map_err(|e| e.to_string())?;
        Ok(out)
    }
}

fn env_var(name: &str) -> Option<String> {
    std::env::var(name).ok().filter(|v| !v.is_empty())
}

fn update_err(e: up::UpdateError) -> String {
    match e {
        up::UpdateError::Unsupported => "the download holds something the updater does not read".into(),
        up::UpdateError::Io(e) => format!("could not write the download: {e}"),
    }
}

/// Runs `f` with the flows' outside world: the `.bak` stamp (of the throwaway copies, unused) and
/// the three variables the person who started the server may have set.
fn with_env<T>(f: impl FnOnce(&Env<'_>) -> T) -> T {
    let (po, rt, host) = (env_var("MLOX_PLUGIN_ORDER_URL"), env_var("MLOX_RULES_URL_TEMPLATE"), env_var("MOMW_API_HOST"));
    let env = Env { stamp: "staged", plugin_order_url: po.as_deref(), rules_url_template: rt.as_deref(), momw_api_host: host.as_deref() };
    f(&env)
}

/// A folder of throwaway copies, removed when it goes out of scope.
struct Staged(PathBuf);

impl Staged {
    fn new() -> Result<Staged, String> {
        static N: AtomicU64 = AtomicU64::new(0);
        let dir = std::env::temp_dir().join(format!("wraithguard-mcp-update-{}-{}", std::process::id(), N.fetch_add(1, Ordering::Relaxed)));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).map_err(|e| format!("{}: {e}", dir.display()))?;
        Ok(Staged(dir))
    }

    /// A copy of `real` (when there is one) under its own name, in a folder of its own.
    fn copy(&self, n: usize, real: &Path) -> Result<PathBuf, String> {
        let name = real.file_name().ok_or_else(|| format!("{} has no file name", real.display()))?;
        let dir = self.0.join(n.to_string());
        std::fs::create_dir_all(&dir).map_err(|e| format!("{}: {e}", dir.display()))?;
        let to = dir.join(name);
        if real.is_file() {
            std::fs::copy(real, &to).map_err(|e| format!("{} could not be read: {e}", real.display()))?;
        }
        Ok(to)
    }
}

impl Drop for Staged {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// `new` put in place whole: written beside `path` under a temporary name, then renamed over it.
fn put(path: &Path, new: &[u8]) -> Result<(), String> {
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let tmp = path.with_file_name(format!(".{name}.wgnew"));
    let done = std::fs::write(&tmp, new).and_then(|()| std::fs::rename(&tmp, path));
    if let Err(e) = done {
        let _ = std::fs::remove_file(&tmp);
        return Err(format!("{} could not be written: {e}", path.display()));
    }
    Ok(())
}

/// The two calls of an update: `flow` runs on throwaway copies of `targets` and answers its
/// report; what it changed in them is the proposal.
fn run_update(
    config: &Config,
    tool: &str,
    args: &str,
    token: Option<&str>,
    targets: &[PathBuf],
    flow: impl Fn(&[PathBuf]) -> Result<Vec<String>, String>,
) -> Result<WriteAnswer, String> {
    let work = || -> Result<Proposal, String> {
        let stage = Staged::new()?;
        let staged: Vec<PathBuf> = targets.iter().enumerate().map(|(i, t)| stage.copy(i, t)).collect::<Result<_, _>>()?;
        let report = flow(&staged)?;
        let mut p = Proposal::default();
        for (real, copy) in targets.iter().zip(&staged) {
            let Ok(new) = std::fs::read(copy) else { continue };
            if std::fs::read(real).ok().as_deref() != Some(new.as_slice()) {
                p.file(real.clone(), new);
            }
        }
        p.notes = report.into_iter().map(|l| l.trim_end().to_string()).collect();
        if !p.files.is_empty() {
            p.notes.push("Downloaded now: the write downloads it again and only goes ahead if it gets the same bytes.".into());
        }
        Ok(p)
    };
    let apply = |p: &Proposal, stamp: &str| -> Result<Vec<String>, String> {
        let mut said = Vec::new();
        for (path, old, new) in &p.files {
            if old.is_some() {
                said.push(format!("{}: as it was: {}", path.display(), write::backup(path, stamp)?.display()));
            }
            put(path, new)?;
            said.push(format!("{}: written ({} bytes)", path.display(), new.len()));
        }
        Ok(said)
    };
    write::two_step(config, tool, args, token, work, apply)
}

/// Update rules: the mlox rule files the server was started with (`--rules`; a folder is looked
/// into for the two the upstream repository manages) downloaded and put over what is there. Only
/// `mlox_base.txt` and `mlox_user.txt` are ever replaced; any other file named is skipped, and said
/// so. A dry run without `token`.
pub fn update_rules(config: &Config, net: &dyn Transport, token: Option<&str>) -> Result<WriteAnswer, String> {
    write::may_write(config)?;
    let mut targets: Vec<PathBuf> = Vec::new();
    for r in &config.rules {
        let p = PathBuf::from(r);
        let found: Vec<PathBuf> = if p.is_dir() {
            up::MANAGED_RULE_FILES.iter().map(|n| p.join(n)).filter(|f| f.is_file()).collect()
        } else {
            vec![p]
        };
        for f in found {
            if !targets.contains(&f) {
                targets.push(f);
            }
        }
    }
    if targets.is_empty() {
        return Err("no rule file was named: start the server with --rules FILE (or a folder holding mlox_base.txt)".into());
    }
    let args = format!("rules {targets:?}");
    run_update(config, "update_rules", &args, token, &targets, |staged| {
        with_env(|env| up::update_rule_files(staged, None, TIMEOUT, env, net)).map_err(update_err)
    })
}

/// Sources: MOMW's `plugin-order.yml` downloaded over `--plugin-order-yml` (checked as MOMW's, and
/// at least 100 entries, before it is offered). A dry run without `token`.
pub fn update_plugin_order_yml(config: &Config, net: &dyn Transport, token: Option<&str>) -> Result<WriteAnswer, String> {
    write::may_write(config)?;
    let file = config.momw.plugin_order_yml.as_deref().map(PathBuf::from).ok_or("no plugin-order.yml was named: start the server with --plugin-order-yml FILE")?;
    let args = format!("yml {file:?}");
    let count = |data: &[u8]| ordercore::momw::parse_bytes(data).map(|e| e.len()).map_err(|e| e.0);
    run_update(config, "update_plugin_order_yml", &args, token, std::slice::from_ref(&file), |staged| {
        with_env(|env| up::update_plugin_order_yml(&staged[0], None, TIMEOUT, env, net, &count)).map_err(update_err)
    })
}

/// A list name fit for a URL's path: letters, digits, `-`, `_` and `.`.
fn list_slug(name: &str) -> Result<String, String> {
    let n = name.trim();
    if n.is_empty() || !n.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.')) || n.starts_with('.') {
        return Err(format!("list_name {name:?}: letters, digits, `-`, `_` and `.` only (MOMW's list names look like total-overhaul)"));
    }
    Ok(n.to_string())
}

/// Sources: a curated list's data paths, from MOMW's cfg generator, cached in
/// `--data-paths-cache` (at least 10 paths, or the cache is left alone). `list_name`, else
/// `--list-name`. A dry run without `token`.
pub fn fetch_data_paths(config: &Config, net: &dyn Transport, list_name: Option<&str>, token: Option<&str>) -> Result<WriteAnswer, String> {
    write::may_write(config)?;
    let file = config.momw.data_paths_cache.as_deref().map(PathBuf::from).ok_or("no data-paths cache was named: start the server with --data-paths-cache FILE")?;
    let list = match list_name.map(str::trim).filter(|n| !n.is_empty()).or(config.momw.list_name.as_deref().map(str::trim).filter(|n| !n.is_empty())) {
        Some(n) => list_slug(n)?,
        None => return Err("no list name: pass list_name, or start the server with --list-name".into()),
    };
    let args = format!("datapaths {file:?} {list}");
    run_update(config, "fetch_data_paths", &args, token, std::slice::from_ref(&file), |staged| {
        let host = env_var("MOMW_API_HOST");
        with_env(|env| up::fetch_list_data_paths(&staged[0], &list, host.as_deref(), TIMEOUT, env, net)).map_err(update_err)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;
    use std::sync::Mutex;

    /// A network that answers from a table, and says which URLs were asked.
    struct Fake {
        bodies: Mutex<HashMap<String, Vec<u8>>>,
        asked: Mutex<Vec<String>>,
    }

    impl Fake {
        fn new(pairs: &[(&str, &[u8])]) -> Fake {
            Fake { bodies: Mutex::new(pairs.iter().map(|(u, b)| ((*u).to_string(), b.to_vec())).collect()), asked: Mutex::new(Vec::new()) }
        }

        fn set(&self, url: &str, body: &[u8]) {
            self.bodies.lock().unwrap().insert(url.to_string(), body.to_vec());
        }
    }

    impl Transport for Fake {
        fn get(&self, url: &str, _timeout: u64, max: usize) -> Result<Vec<u8>, String> {
            self.asked.lock().unwrap().push(url.to_string());
            let b = self.bodies.lock().unwrap().get(url).cloned().ok_or_else(|| format!("HTTP Error 404: Not Found ({url})"))?;
            Ok(b.into_iter().take(max).collect())
        }
    }

    fn scratch(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("wg_mcp_upd_{name}_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    const BASE_URL: &str = "https://raw.githubusercontent.com/DanaePlays/mlox-rules/main/mlox_base.txt";

    #[test]
    fn rules_are_downloaded_shown_and_written_only_as_shown() {
        let _guard = crate::write::TEST_WRITE_LOCK.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        let d = scratch("rules");
        std::fs::write(d.join("mlox_base.txt"), "[Order]\nOld.esp\nB.esp\n").unwrap();
        std::fs::write(d.join("my_rules.txt"), "[Order]\nMine.esp\nB.esp\n").unwrap();
        let cfg = Config { rules: vec![d.to_string_lossy().into_owned(), d.join("my_rules.txt").to_string_lossy().into_owned()], ..Config::default() };
        let net = Fake::new(&[(BASE_URL, b"[Order]\nNew.esp\nB.esp\n")]);

        // The dry run downloads, shows the change and writes nothing; the file named "mine" is skipped.
        let dry = update_rules(&cfg, &net, None).unwrap();
        assert!(!dry.applied && dry.changes.len() == 1, "{dry:?}");
        assert!(dry.notes.items.iter().any(|n| n.contains("skipped my_rules.txt")), "{:?}", dry.notes.items);
        let token = dry.confirm_token.clone().unwrap();
        assert_eq!(std::fs::read_to_string(d.join("mlox_base.txt")).unwrap(), "[Order]\nOld.esp\nB.esp\n");
        // A source that changed in between is another change: the token is refused, nothing is written.
        net.set(BASE_URL, b"[Order]\nNewer.esp\nB.esp\n");
        assert!(update_rules(&cfg, &net, Some(&token)).unwrap_err().contains("does not match"));
        assert_eq!(std::fs::read_to_string(d.join("mlox_base.txt")).unwrap(), "[Order]\nOld.esp\nB.esp\n");
        // Shown again, then written, the old one kept.
        let token = update_rules(&cfg, &net, None).unwrap().confirm_token.unwrap();
        let done = update_rules(&cfg, &net, Some(&token)).unwrap();
        assert!(done.applied, "{done:?}");
        assert_eq!(std::fs::read_to_string(d.join("mlox_base.txt")).unwrap(), "[Order]\nNewer.esp\nB.esp\n");
        assert_eq!(std::fs::read_to_string(d.join("my_rules.txt")).unwrap(), "[Order]\nMine.esp\nB.esp\n");
        let baks: Vec<_> = std::fs::read_dir(&d).unwrap().flatten().filter(|e| e.file_name().to_string_lossy().starts_with("mlox_base.txt.bak-")).collect();
        assert_eq!(baks.len(), 1);
        assert_eq!(std::fs::read_to_string(baks[0].path()).unwrap(), "[Order]\nOld.esp\nB.esp\n");
        // Up to date now: nothing to write, no token.
        let again = update_rules(&cfg, &net, None).unwrap();
        assert!(again.confirm_token.is_none() && again.notes.items.iter().any(|n| n.contains("already up to date")), "{again:?}");
        // No leftovers of the throwaway copies.
        assert!(std::fs::read_dir(std::env::temp_dir()).unwrap().flatten().all(|e| !e.file_name().to_string_lossy().starts_with(&format!("wraithguard-mcp-update-{}-", std::process::id()))));
        let _ = std::fs::remove_dir_all(d);
    }

    #[test]
    fn a_download_that_is_not_the_file_is_said_and_never_offered() {
        let d = scratch("notrules");
        std::fs::write(d.join("mlox_base.txt"), "[Order]\nA.esp\nB.esp\n").unwrap();
        let cfg = Config { rules: vec![d.to_string_lossy().into_owned()], ..Config::default() };
        // An HTML error page where the rules should be.
        let net = Fake::new(&[(BASE_URL, b"<html>rate limited</html>")]);
        let r = update_rules(&cfg, &net, None).unwrap();
        assert!(r.changes.is_empty() && r.confirm_token.is_none(), "{r:?}");
        assert!(r.notes.items.iter().any(|n| n.contains("doesn't look like an mlox rules file")), "{:?}", r.notes.items);
        // A source that fails is said too.
        let r = update_rules(&cfg, &Fake::new(&[]), None).unwrap();
        assert!(r.confirm_token.is_none() && r.notes.items.iter().any(|n| n.starts_with("FAILED mlox_base.txt")), "{r:?}");
        // Nothing named: refused. A read-only server: refused.
        assert!(update_rules(&Config::default(), &net, None).unwrap_err().contains("--rules"));
        let ro = Config { read_only: true, ..cfg };
        assert!(update_rules(&ro, &net, None).is_err());
        let _ = std::fs::remove_dir_all(d);
    }

    fn plugin_order(n: usize) -> Vec<u8> {
        (0..n).map(|i| format!("- file_name: Plugin{i}.esp\n  on_lists:\n    - total-overhaul\n")).collect::<String>().into_bytes()
    }

    #[test]
    fn the_plugin_order_yml_is_checked_as_momws_before_it_is_offered() {
        let _guard = crate::write::TEST_WRITE_LOCK.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        let d = scratch("yml");
        let yml = d.join("plugin-order.yml");
        std::fs::write(&yml, plugin_order(120)).unwrap();
        let cfg = Config { momw: crate::engine::Momw { plugin_order_yml: Some(yml.to_string_lossy().into_owned()), ..Default::default() }, ..Config::default() };
        let url = up::PLUGIN_ORDER_URLS[0];
        // Too few entries: refused, said, nothing offered.
        let net = Fake::new(&[(url, &plugin_order(5)), (up::PLUGIN_ORDER_URLS[1], b"nothing")]);
        let r = update_plugin_order_yml(&cfg, &net, None).unwrap();
        assert!(r.confirm_token.is_none() && r.notes.items.iter().any(|n| n.contains("only 5 entries")), "{r:?}");
        // A good one: shown, then written with the old kept.
        net.set(url, &plugin_order(150));
        let dry = update_plugin_order_yml(&cfg, &net, None).unwrap();
        let token = dry.confirm_token.clone().unwrap();
        assert_eq!(std::fs::read(&yml).unwrap(), plugin_order(120));
        let done = update_plugin_order_yml(&cfg, &net, Some(&token)).unwrap();
        assert!(done.applied, "{done:?}");
        assert_eq!(std::fs::read(&yml).unwrap(), plugin_order(150));
        assert!(std::fs::read_dir(&d).unwrap().flatten().any(|e| e.file_name().to_string_lossy().starts_with("plugin-order.yml.bak-")));
        // No file named: refused.
        assert!(update_plugin_order_yml(&Config::default(), &net, None).unwrap_err().contains("--plugin-order-yml"));
        let _ = std::fs::remove_dir_all(d);
    }

    fn cfg_generator(n: usize) -> Vec<u8> {
        let block: String = (0..n).map(|i| format!("data=\"C:/games/OpenMWMods/Mod{i}/Data\"\n")).collect();
        serde_json::json!({"openmw_cfg": {"data paths": block}}).to_string().into_bytes()
    }

    #[test]
    fn a_lists_data_paths_are_cached_from_the_cfg_generator() {
        let _guard = crate::write::TEST_WRITE_LOCK.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        let d = scratch("paths");
        let cache = d.join("paths.txt");
        let cfg = Config {
            momw: crate::engine::Momw { data_paths_cache: Some(cache.to_string_lossy().into_owned()), list_name: Some("total-overhaul".into()), ..Default::default() },
            ..Config::default()
        };
        let url = "https://modding-openmw.com/api/cfg-generator/total-overhaul";
        let net = Fake::new(&[(url, &cfg_generator(12))]);
        let dry = fetch_data_paths(&cfg, &net, None, None).unwrap();
        let token = dry.confirm_token.clone().unwrap();
        assert!(!cache.exists());
        assert!(fetch_data_paths(&cfg, &net, None, Some(&token)).unwrap().applied);
        let text = std::fs::read_to_string(&cache).unwrap();
        assert!(text.contains("Mod0/Data") && text.contains("Mod11/Data") && text.contains("total-overhaul"), "{text}");
        // Cached: nothing more to do.
        let again = fetch_data_paths(&cfg, &net, None, None).unwrap();
        assert!(again.confirm_token.is_none() && again.notes.items.iter().any(|n| n.contains("already up to date")), "{again:?}");
        // Too few paths: refused. A list that is not a plain name never reaches a request.
        let few = Fake::new(&[("https://modding-openmw.com/api/cfg-generator/other", &cfg_generator(3))]);
        let r = fetch_data_paths(&cfg, &few, Some("other"), None).unwrap();
        assert!(r.confirm_token.is_none() && r.notes.items.iter().any(|n| n.contains("only 3 data path")), "{r:?}");
        for bad in ["../x", "a/b", "x y", ".hidden", "a?b=c"] {
            assert!(fetch_data_paths(&cfg, &few, Some(bad), None).unwrap_err().contains("list_name"), "{bad}");
        }
        assert!(few.asked.lock().unwrap().iter().all(|u| u.ends_with("/other")), "{:?}", few.asked.lock().unwrap());
        assert!(fetch_data_paths(&Config::default(), &net, None, None).unwrap_err().contains("--data-paths-cache"));
        let _ = std::fs::remove_dir_all(d);
    }
}
