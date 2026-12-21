//! The program hosting the server: what Wraithguard Toolkit needs to start, report and stop its
//! own `wraithguard-mcp`, from the setup its Setup page keeps, and the lines a client pastes to
//! reach it (`TODO.md`, "Reachable from the GUI").
//!
//! [`config_from_fields`] reads the Setup page's fields (`toolscore::settings::all_fields`' names)
//! as the binary's flags would have named them; [`start`] serves that setup on a loopback port
//! behind a fresh bearer token (a build with the `http` feature), read-only unless the person
//! allows writes; [`client_lines`] and [`stdio_args`] say how Claude Code and Claude Desktop reach
//! it. Nothing here takes a path from a model: the person chose the setup, as for the binary.

use std::path::PathBuf;

use serde_json::{Map, Value, json};

use crate::engine::Config;

fn text(f: &Map<String, Value>, k: &str) -> Option<String> {
    f.get(k).and_then(Value::as_str).map(str::trim).filter(|v| !v.is_empty()).map(str::to_string)
}

fn flag(f: &Map<String, Value>, k: &str) -> bool {
    f.get(k).and_then(Value::as_bool).unwrap_or(false)
}

/// Comma- or line-separated names, as a page field holds them (`exclude`: "patterns split by
/// commas or lines").
fn names(f: &Map<String, Value>, k: &str) -> Vec<String> {
    text(f, k)
        .map(|t| t.split(['\n', ',']).map(str::trim).filter(|n| !n.is_empty()).map(str::to_string).collect())
        .unwrap_or_default()
}

/// Rule files one a line (a path may hold a comma, so these are not split on one).
fn names_lines(f: &Map<String, Value>, k: &str) -> Vec<String> {
    text(f, k).map(|t| t.lines().map(str::trim).filter(|n| !n.is_empty()).map(str::to_string).collect()).unwrap_or_default()
}

/// The server's [`Config`] for the setup the Setup page holds. `cache` and `journal` are the
/// program's own (`default_cache`, `default_journal`), so the two share what each has read and
/// queued. The server starts as the program's setup is: the cfg or install, the rule files and the
/// user's own rule file, the exclusions, the MOMW inputs and the TOML `apply_sort` writes.
pub fn config_from_fields(fields: &Map<String, Value>, cache: Option<PathBuf>, journal: Option<PathBuf>) -> Result<Config, String> {
    let setup = text(fields, "cfg").ok_or("the Setup page names no install yet: choose the openmw.cfg (or the Morrowind.ini, or the MO2 folder) there and save it")?;
    let mut config = Config { setup, cache, journal, ..Config::default() };
    config.rules = names_lines(fields, "rules");
    config.exclude = names(fields, "exclude");
    config.user_rules = text(fields, "userRules");
    config.toml = text(fields, "emitToml");
    config.momw.customizations = text(fields, "customizations");
    config.momw.subset_file = text(fields, "subsetFile");
    config.momw.subset_from_cfg = flag(fields, "subsetFromCfg");
    config.momw.plugin_order_yml = text(fields, "pluginOrderYml");
    config.momw.list_name = text(fields, "listName");
    config.momw.data_paths_cache = text(fields, "dataPathsCache");
    Ok(config)
}

/// The command-line flags that start `wraithguard-mcp` on `config` over stdio, for a client that
/// launches the server itself (Claude Desktop's `claude_desktop_config.json`).
pub fn stdio_args(config: &Config) -> Vec<String> {
    let mut a: Vec<String> = vec!["--setup".into(), config.setup.clone()];
    let mut push = |flag: &str, v: &str| {
        a.push(flag.into());
        a.push(v.into());
    };
    for r in &config.rules {
        push("--rules", r);
    }
    for e in &config.exclude {
        push("--exclude", e);
    }
    if let Some(v) = &config.user_rules {
        push("--user-rules", v);
    }
    if let Some(v) = &config.toml {
        push("--toml", v);
    }
    if let Some(v) = &config.momw.customizations {
        push("--customizations", v);
    }
    for s in &config.momw.subset {
        push("--subset", s);
    }
    if let Some(v) = &config.momw.subset_file {
        push("--subset-file", v);
    }
    if let Some(v) = &config.momw.plugin_order_yml {
        push("--plugin-order-yml", v);
    }
    if let Some(v) = &config.momw.list_name {
        push("--list-name", v);
    }
    if let Some(v) = &config.momw.data_paths_cache {
        push("--data-paths-cache", v);
    }
    if let Some(v) = &config.saves {
        push("--saves", &v.to_string_lossy());
    }
    if let Some(v) = &config.cache {
        push("--cache", &v.to_string_lossy());
    }
    if let Some(v) = &config.journal {
        push("--journal", &v.to_string_lossy());
    }
    if config.momw.subset_from_cfg {
        a.push("--subset-from-cfg".into());
    }
    if config.read_only {
        a.push("--read-only".into());
    }
    a
}

/// The kept token's file name, in the program's own folder (`ordercore::appdir::program_dir`).
pub const TOKEN_FILE: &str = "mcp_token.txt";

/// A token the way `write::fresh_token` makes them: 64 hex digits.
fn valid_token(t: &str) -> bool {
    t.len() == 64 && t.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Writes `token` to `file` readable by the person alone where the system has such a thing: mode
/// 0600 on Unix. On Windows the file is in the person's own folder, with that folder's rights.
fn write_private(file: &std::path::Path, token: &str) -> Result<(), String> {
    use std::io::Write;
    let mut opts = std::fs::OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opts.mode(0o600);
    }
    let mut f = opts.open(file).map_err(|e| format!("{}: {e}", file.display()))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = f.set_permissions(std::fs::Permissions::from_mode(0o600));
    }
    f.write_all(token.as_bytes()).map_err(|e| format!("{}: {e}", file.display()))
}

/// The kept token (opt-in: "Keep the same token between starts"): the one in `dir`'s
/// [`TOKEN_FILE`], or a new one written there when there is none (or it is not a token). Nothing is
/// written unless this is called, so a server that keeps no token leaves no file.
pub fn kept_token(dir: &std::path::Path) -> Result<String, String> {
    let file = dir.join(TOKEN_FILE);
    if let Ok(t) = std::fs::read_to_string(&file) {
        let t = t.trim();
        if valid_token(t) {
            return Ok(t.to_string());
        }
    }
    renew_token(dir)
}

/// The token a start uses: with `keep`, the kept one ([`kept_token`]); without, none (the start
/// draws a fresh one) and `dir` is not touched.
pub fn token_choice(dir: &std::path::Path, keep: bool) -> Result<Option<String>, String> {
    if keep { kept_token(dir).map(Some) } else { Ok(None) }
}

/// A new kept token, replacing the one in [`TOKEN_FILE`].
pub fn renew_token(dir: &std::path::Path) -> Result<String, String> {
    let token = crate::write::fresh_token();
    write_private(&dir.join(TOKEN_FILE), &token)?;
    Ok(token)
}

/// What a client pastes to reach a hosted server: Claude Code's `claude mcp add` line and the
/// `.mcp.json` entry for the same.
pub fn client_lines(url: &str, token: &str) -> (String, String) {
    let add = format!("claude mcp add --transport http wraithguard {url} --header \"Authorization: Bearer {token}\"");
    let json = serde_json::to_string_pretty(&json!({
        "mcpServers": { "wraithguard": { "type": "http", "url": url, "headers": { "Authorization": format!("Bearer {token}") } } }
    }))
    .unwrap_or_default();
    (add, json)
}

/// The server the program hosts: its address and token for the card that shows them, and the
/// handle that stops it.
#[cfg(feature = "http")]
pub struct Hosted {
    /// `http://127.0.0.1:<port>/mcp`.
    pub url: String,
    /// The bearer token every request must carry; fresh for each start.
    pub token: String,
    /// Whether the tools that write refuse (the default; the person's switch allows them).
    pub read_only: bool,
    /// The setup it serves, as the Setup page named it.
    pub setup: String,
    stop: Option<tokio::sync::oneshot::Sender<()>>,
    task: Option<tokio::task::JoinHandle<()>>,
}

#[cfg(feature = "http")]
impl Hosted {
    /// Takes the server down: the listener closes before this returns, and the token stops
    /// working with it (a session already open ends with its connection).
    pub async fn stop(mut self) {
        if let Some(tx) = self.stop.take() {
            let _ = tx.send(());
        }
        if let Some(t) = self.task.take() {
            let _ = t.await;
        }
    }

    /// Whether the server is still answering (its task has not ended).
    pub fn running(&self) -> bool {
        self.task.as_ref().is_some_and(|t| !t.is_finished())
    }
}

/// Serves `config` on a loopback port (`0`: any free one) behind a fresh bearer token, from the
/// runtime the caller is in. Read-only unless `allow_write`, as `--http` is without
/// `--allow-write`: every client that holds the token could write otherwise. With `gui`, the
/// program's window, `gui_state` and `gui_navigate` reach it.
#[cfg(feature = "http")]
pub async fn start(
    config: Config,
    port: u16,
    allow_write: bool,
    gui: Option<std::sync::Arc<crate::gui::Bridge>>,
) -> Result<Hosted, String> {
    start_with_token(config, port, allow_write, gui, None).await
}

/// [`start`] behind `token` (a kept one, [`kept_token`]) in place of a fresh one.
#[cfg(feature = "http")]
pub async fn start_with_token(
    mut config: Config,
    port: u16,
    allow_write: bool,
    gui: Option<std::sync::Arc<crate::gui::Bridge>>,
    token: Option<String>,
) -> Result<Hosted, String> {
    use crate::http;
    if let Some(t) = token.as_deref().filter(|t| !valid_token(t)) {
        return Err(format!("the token is not 64 hex digits ({} characters)", t.len()));
    }
    config.read_only = !allow_write;
    let addr = http::loopback(&format!("127.0.0.1:{port}"))?;
    let listener = http::bind(addr).await?;
    let at = listener.local_addr().map_err(|e| format!("could not read the listening address: {e}"))?;
    let token = token.unwrap_or_else(crate::write::fresh_token);
    let (setup, read_only) = (config.setup.clone(), config.read_only);
    let (tx, rx) = tokio::sync::oneshot::channel::<()>();
    let server = crate::Wraithguard::new(config);
    let server = match gui {
        Some(g) => server.with_gui(g),
        None => server,
    };
    let task = tokio::spawn(http::serve_on(listener, server, token.clone(), async move {
        let _ = rx.await;
    }));
    Ok(Hosted { url: format!("http://{at}{}", http::PATH), token, read_only, setup, stop: Some(tx), task: Some(task) })
}

/// A hosted server for a caller that is not async (a Tauri command): it owns the small runtime the
/// server runs on, so starting and stopping are plain calls, and dropping it stops the server.
#[cfg(feature = "http")]
pub struct Running {
    /// `http://127.0.0.1:<port>/mcp`.
    pub url: String,
    /// The bearer token every request must carry; fresh for each start.
    pub token: String,
    /// Whether the tools that write refuse.
    pub read_only: bool,
    /// The setup it serves, as the Setup page named it.
    pub setup: String,
    hosted: Option<Hosted>,
    runtime: Option<tokio::runtime::Runtime>,
}

#[cfg(feature = "http")]
impl Running {
    /// Whether the server is still answering.
    pub fn running(&self) -> bool {
        self.hosted.as_ref().is_some_and(Hosted::running)
    }

    /// Takes the server down: the listener is closed when this returns.
    pub fn stop(mut self) {
        self.shut();
    }

    fn shut(&mut self) {
        let (hosted, rt) = (self.hosted.take(), self.runtime.take());
        // On a thread of its own: the caller may be on another runtime's thread (a Tauri command
        // is), where blocking on this one, or dropping it, panics.
        let _ = std::thread::spawn(move || {
            if let (Some(hosted), Some(rt)) = (hosted, rt.as_ref()) {
                rt.block_on(hosted.stop());
            }
            if let Some(rt) = rt {
                rt.shutdown_background();
            }
        })
        .join();
    }
}

#[cfg(feature = "http")]
impl Drop for Running {
    fn drop(&mut self) {
        self.shut();
    }
}

/// [`start`] for a caller that is not async: the server gets a runtime of its own (two worker
/// threads). Read-only unless `allow_write`.
#[cfg(feature = "http")]
pub fn start_blocking(
    config: Config,
    port: u16,
    allow_write: bool,
    gui: Option<std::sync::Arc<crate::gui::Bridge>>,
) -> Result<Running, String> {
    start_blocking_with_token(config, port, allow_write, gui, None)
}

/// [`start_blocking`] behind `token` (a kept one) in place of a fresh one.
#[cfg(feature = "http")]
pub fn start_blocking_with_token(
    config: Config,
    port: u16,
    allow_write: bool,
    gui: Option<std::sync::Arc<crate::gui::Bridge>>,
    token: Option<String>,
) -> Result<Running, String> {
    let runtime = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .thread_name("wraithguard-mcp")
        .enable_all()
        .build()
        .map_err(|e| format!("could not start the server's runtime: {e}"))?;
    // Started on a thread of its own, for the same reason as `shut`: a Tauri command runs on
    // Tauri's runtime, and blocking on another runtime there panics.
    let (runtime, hosted) = std::thread::spawn(move || {
        let hosted = runtime.block_on(start_with_token(config, port, allow_write, gui, token));
        (runtime, hosted)
    })
    .join()
    .map_err(|_| "the server's runtime stopped while it started".to_string())?;
    let hosted = match hosted {
        Ok(h) => h,
        Err(e) => {
            let _ = std::thread::spawn(move || runtime.shutdown_background()).join();
            return Err(e);
        }
    };
    let (url, token, read_only, setup) = (hosted.url.clone(), hosted.token.clone(), hosted.read_only, hosted.setup.clone());
    Ok(Running { url, token, read_only, setup, hosted: Some(hosted), runtime: Some(runtime) })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fields(v: Value) -> Map<String, Value> {
        v.as_object().unwrap().clone()
    }

    #[test]
    fn the_setup_pages_fields_become_the_servers_config() {
        let f = fields(json!({
            "cfg": " /home/u/.config/openmw/openmw.cfg ",
            "rules": "/r/mlox_base.txt\n\n /r/mlox_user.txt \n/r/mine, with comma.txt",
            "userRules": "/r/mine.txt",
            "exclude": "Foo.esp, Bar*.esp\nBaz.esp",
            "customizations": "/m/momw-customizations.toml",
            "subsetFile": "/m/subset.txt",
            "subsetFromCfg": true,
            "pluginOrderYml": "/m/plugin-order.yml",
            "listName": "total-overhaul",
            "dataPathsCache": "/m/paths.txt",
            "emitToml": "/m/out.toml",
            "groundcover": "Grass.esp",
        }));
        let c = config_from_fields(&f, Some("/p/cache.db".into()), Some("/p/journal.json".into())).unwrap();
        assert_eq!(c.setup, "/home/u/.config/openmw/openmw.cfg");
        assert_eq!(c.rules, ["/r/mlox_base.txt", "/r/mlox_user.txt", "/r/mine, with comma.txt"]);
        assert_eq!(c.exclude, ["Foo.esp", "Bar*.esp", "Baz.esp"]);
        assert_eq!(c.user_rules.as_deref(), Some("/r/mine.txt"));
        assert_eq!(c.toml.as_deref(), Some("/m/out.toml"));
        assert_eq!(c.momw.customizations.as_deref(), Some("/m/momw-customizations.toml"));
        assert_eq!(c.momw.subset_file.as_deref(), Some("/m/subset.txt"));
        assert!(c.momw.subset_from_cfg);
        assert_eq!(c.momw.plugin_order_yml.as_deref(), Some("/m/plugin-order.yml"));
        assert_eq!(c.momw.list_name.as_deref(), Some("total-overhaul"));
        assert_eq!(c.momw.data_paths_cache.as_deref(), Some("/m/paths.txt"));
        assert_eq!(c.cache.as_deref(), Some(std::path::Path::new("/p/cache.db")));
        assert_eq!(c.journal.as_deref(), Some(std::path::Path::new("/p/journal.json")));
        // What the Setup page does not keep stays unset: nothing is written anywhere the person did not name.
        assert!(c.saves.is_none() && c.optimize_out.is_none() && c.repair_out.is_none() && !c.read_only);
    }

    #[test]
    fn a_setup_with_no_install_says_what_to_do() {
        let e = config_from_fields(&fields(json!({"cfg": "  ", "rules": "x"})), None, None).unwrap_err();
        assert!(e.contains("Setup page") && e.contains("openmw.cfg"), "{e}");
        assert!(config_from_fields(&Map::new(), None, None).is_err());
    }

    #[test]
    fn a_client_launching_the_server_gets_the_same_setup_as_flags() {
        let f = fields(json!({"cfg": "/o/openmw.cfg", "rules": "/r/a.txt\n/r/b.txt", "userRules": "/r/mine.txt", "exclude": "X.esp",
            "listName": "total-overhaul", "subsetFromCfg": true}));
        let mut c = config_from_fields(&f, None, Some("/p/j.json".into())).unwrap();
        c.read_only = true;
        assert_eq!(
            stdio_args(&c),
            ["--setup", "/o/openmw.cfg", "--rules", "/r/a.txt", "--rules", "/r/b.txt", "--exclude", "X.esp", "--user-rules", "/r/mine.txt",
             "--list-name", "total-overhaul", "--journal", "/p/j.json", "--subset-from-cfg", "--read-only"]
        );
    }

    #[test]
    fn the_lines_for_claude_name_the_address_and_the_token() {
        let (add, j) = client_lines("http://127.0.0.1:8765/mcp", "tok");
        assert_eq!(add, "claude mcp add --transport http wraithguard http://127.0.0.1:8765/mcp --header \"Authorization: Bearer tok\"");
        let v: Value = serde_json::from_str(&j).unwrap();
        let e = &v["mcpServers"]["wraithguard"];
        assert!(e["type"] == "http" && e["url"] == "http://127.0.0.1:8765/mcp" && e["headers"]["Authorization"] == "Bearer tok", "{j}");
    }
}
