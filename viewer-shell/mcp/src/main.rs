//! `wraithguard-mcp`: an MCP server over stdio (or loopback HTTP) for the Wraithguard core crates;
//! the server itself is the library (`lib.rs`), which the program can host too.
//!
//! stdout carries the protocol and nothing else; everything the server says about itself goes to
//! stderr. The setup, the rule files and the exclusions are named here, once, and no tool takes a
//! path (see `engine`).

/// The CLI's counting allocator: Merge Lands says the merge's peak memory from it.
#[global_allocator]
static GLOBAL: &landcore::memory::Counting = &landcore::memory::COUNTING;

use rmcp::{ServiceExt, transport::stdio};
use wraithguard_mcp::{Config, Wraithguard, default_cache, default_journal};

const HELP: &str = "wraithguard-mcp: MCP server (stdio, or streamable HTTP) for Wraithguard\n\n\
USAGE:\n  wraithguard-mcp --setup <openmw.cfg | Morrowind.ini | mo2:FOLDER[|PROFILE]> [--rules <FILE|FOLDER>]... [--exclude <PATTERN>]...\n\n\
  --setup    the one setup this server reads (required)\n\
  --rules    mlox rule files, or folders of *.txt, lowest priority first (needed for sort_plan)\n\
  --exclude  plugin-name pattern the conflict scan and lint leave out (repeatable)\n\
  --cache    the scans' cache Wraithguard Toolkit keeps (wraithguard_scan_cache.sqlite3), shared with it;\n\
             default: that file in the program's folder (beside this one, or the per-user Gardenfell\n\
             folder when that is read-only)\n\
  --no-cache keep the scans in memory only\n\
  --toml       the customizations TOML apply_sort writes with target toml (default: --customizations)\n\
  --user-rules the user's own mlox rule file append_user_rule appends to (keep it last among --rules)\n\
  --read-only  every tool that writes refuses\n\
  --journal    the Editor's queue (wraithguard_patch_journal.json), shared with the program's Editor;\n\
               default: that file in the program's folder, as for --cache\n\
  --no-journal keep the Editor's queue in memory only\n\
  --optimize-out FOLDER  where mesh_optimize writes its optimized copies (a new, empty folder; add it last\n\
                         among the data folders); without it mesh_optimize only measures\n\
  --repair-out FOLDER    where mesh_check writes its repaired copies; without it mesh_check only checks\n\
  --saves FOLDER         OpenMW's saves folder, which list_saves and save_check read (never written)\n\n\
Streamable HTTP (a build with the `http` feature), one server for several clients:\n\
  --http ADDR    serve http://ADDR/mcp instead of stdio; a loopback address only (127.0.0.1:8765, [::1]:8765,\n\
                 or a port); clients send `Authorization: Bearer <token>`: WRAITHGUARD_MCP_TOKEN (32+ characters)\n\
                 or, unset, a fresh one printed here at start\n\
  --allow-write  let the tools that write run over HTTP (read-only otherwise)\n\n\
MOMW planner (any of these makes sort_plan sort the user's plugins into the curated order, as the CLI's default does):\n\
  --customizations FILE   a momw-customizations.toml the subset is derived from\n\
  --subset NAME           one of the user's own plugins (repeatable)\n\
  --subset-file FILE      a file listing them\n\
  --subset-from-cfg       take the subset from the cfg\n\
  --plugin-order-yml FILE MOMW's curated list\n\
  --list-name NAME        the list's name\n\
  --data-paths-cache FILE the file `fetch_data_paths` caches a list's data paths in\n";

/// What the arguments ask for: the setup, and where to serve it.
struct Start {
    config: Config,
    /// `--http`'s address; `None`: stdio.
    http: Option<String>,
}

/// What the arguments ask for: to serve, or only the help or the version.
enum Asked {
    Serve(Box<Start>),
    Help,
    Version,
}

fn parse(args: impl Iterator<Item = String>) -> Result<Asked, String> {
    let mut config = Config::default();
    let (mut http, mut allow_write) = (None, false);
    let (mut cache, mut journal) = (Some(None), Some(None));
    let mut args = args.peekable();
    while let Some(a) = args.next() {
        let mut value = |name: &str| args.next().ok_or_else(|| format!("{name} needs a value"));
        match a.as_str() {
            "-h" | "--help" => return Ok(Asked::Help),
            "-V" | "--version" => return Ok(Asked::Version),
            "--setup" => config.setup = value("--setup")?,
            "--rules" => config.rules.push(value("--rules")?),
            "--exclude" => config.exclude.push(value("--exclude")?),
            "--cache" => cache = Some(Some(std::path::PathBuf::from(value("--cache")?))),
            "--no-cache" => cache = None,
            "--journal" => journal = Some(Some(std::path::PathBuf::from(value("--journal")?))),
            "--no-journal" => journal = None,
            "--toml" => config.toml = Some(value("--toml")?),
            "--user-rules" => config.user_rules = Some(value("--user-rules")?),
            "--optimize-out" => config.optimize_out = Some(std::path::PathBuf::from(value("--optimize-out")?)),
            "--repair-out" => config.repair_out = Some(std::path::PathBuf::from(value("--repair-out")?)),
            "--saves" => config.saves = Some(std::path::PathBuf::from(value("--saves")?)),
            "--read-only" => config.read_only = true,
            "--http" => http = Some(value("--http")?),
            "--allow-write" => allow_write = true,
            "--customizations" => config.momw.customizations = Some(value("--customizations")?),
            "--subset" => config.momw.subset.push(value("--subset")?),
            "--subset-file" => config.momw.subset_file = Some(value("--subset-file")?),
            "--subset-from-cfg" => config.momw.subset_from_cfg = true,
            "--plugin-order-yml" => config.momw.plugin_order_yml = Some(value("--plugin-order-yml")?),
            "--list-name" => config.momw.list_name = Some(value("--list-name")?),
            "--data-paths-cache" => config.momw.data_paths_cache = Some(value("--data-paths-cache")?),
            other => return Err(format!("unknown argument {other:?} (--help lists them)")),
        }
    }
    if config.setup.trim().is_empty() {
        return Err("--setup is required (--help)".into());
    }
    // Some(None): neither named, so the file in the program's folder (`ordercore::appdir`)
    config.cache = cache.and_then(|c| c.or_else(default_cache));
    config.journal = journal.and_then(|j| j.or_else(default_journal));
    if allow_write && http.is_none() {
        return Err("--allow-write is for --http (over stdio the tools that write run unless --read-only)".into());
    }
    if allow_write && config.read_only {
        return Err("--allow-write and --read-only together: pick one".into());
    }
    if http.is_some() && !allow_write {
        // Over HTTP every client that has the token could write: only when asked.
        config.read_only = true;
    }
    Ok(Asked::Serve(Box::new(Start { config, http })))
}

fn main() -> std::process::ExitCode {
    // Before any other thread: `time` will not read the local offset once a second one exists,
    // and the backups' stamps would come out in UTC.
    wraithguard_mcp::read_local_offset();
    let runtime = match tokio::runtime::Builder::new_multi_thread().enable_all().build() {
        Ok(r) => r,
        Err(e) => {
            eprintln!("wraithguard-mcp: could not start: {e}");
            return std::process::ExitCode::FAILURE;
        }
    };
    runtime.block_on(serve())
}

async fn serve() -> std::process::ExitCode {
    let Start { config, http } = match parse(std::env::args().skip(1)) {
        Ok(Asked::Serve(c)) => *c,
        Ok(Asked::Help) => {
            eprint!("{HELP}");
            return std::process::ExitCode::SUCCESS;
        }
        // The version alone, on stdout (it printed the help after it too).
        Ok(Asked::Version) => {
            println!("wraithguard-mcp {}", env!("CARGO_PKG_VERSION"));
            return std::process::ExitCode::SUCCESS;
        }
        Err(e) => {
            eprintln!("wraithguard-mcp: {e}");
            return std::process::ExitCode::from(2);
        }
    };
    eprintln!("wraithguard-mcp {}: serving {} ({} rule file(s))", env!("CARGO_PKG_VERSION"), config.setup, config.rules.len());
    match &config.cache {
        Some(c) => eprintln!("wraithguard-mcp: scans' cache {}", c.display()),
        None => eprintln!("wraithguard-mcp: scans kept in memory only"),
    }
    if let Some(addr) = http {
        return serve_http(config, &addr).await;
    }
    let service = match Wraithguard::new(config).serve(stdio()).await {
        Ok(s) => s,
        Err(e) => {
            eprintln!("wraithguard-mcp: could not start: {e}");
            return std::process::ExitCode::FAILURE;
        }
    };
    match service.waiting().await {
        Ok(_) => std::process::ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("wraithguard-mcp: stopped: {e}");
            std::process::ExitCode::FAILURE
        }
    }
}

#[cfg(feature = "http")]
async fn serve_http(config: Config, addr: &str) -> std::process::ExitCode {
    use wraithguard_mcp::loopback as http;
    let (addr, (token, fresh)) = match http::address(addr).and_then(|a| Ok((a, http::token()?))) {
        Ok(v) => v,
        Err(e) => {
            eprintln!("wraithguard-mcp: {e}");
            return std::process::ExitCode::from(2);
        }
    };
    eprintln!("wraithguard-mcp: {}", if config.read_only { "read-only (--allow-write lets the tools that write run)" } else { "the tools that write may run" });
    if fresh {
        eprintln!("wraithguard-mcp: bearer token for this run: {token}");
        eprintln!("wraithguard-mcp: (set WRAITHGUARD_MCP_TOKEN to keep one across runs)");
    }
    let listener = match http::bind(addr).await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("wraithguard-mcp: {e}");
            return std::process::ExitCode::FAILURE;
        }
    };
    if let Ok(at) = listener.local_addr() {
        eprintln!("wraithguard-mcp: listening on http://{at}{}", http::PATH);
    }
    let stop = async {
        let _ = tokio::signal::ctrl_c().await;
        eprintln!("wraithguard-mcp: stopped");
    };
    http::serve_on(listener, Wraithguard::new(config), token, stop).await;
    std::process::ExitCode::SUCCESS
}

#[cfg(not(feature = "http"))]
async fn serve_http(_config: Config, _addr: &str) -> std::process::ExitCode {
    eprintln!("wraithguard-mcp: this build has no HTTP: build it with `--features http`");
    std::process::ExitCode::from(2)
}
