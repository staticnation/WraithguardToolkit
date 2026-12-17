//! `wraithguard-mcp`: an MCP server over stdio for the Wraithguard core crates.
//!
//! stdout carries the protocol and nothing else; everything the server says about itself goes to
//! stderr. The setup, the rule files and the exclusions are named here, once, and no tool takes a
//! path (see `engine`).

mod engine;
mod server;

use rmcp::{ServiceExt, transport::stdio};

const HELP: &str = "wraithguard-mcp: MCP server (stdio) for Wraithguard\n\n\
USAGE:\n  wraithguard-mcp --setup <openmw.cfg | Morrowind.ini | mo2:FOLDER[|PROFILE]> [--rules <FILE|FOLDER>]... [--exclude <PATTERN>]...\n\n\
  --setup    the one setup this server reads (required)\n\
  --rules    mlox rule files, or folders of *.txt, lowest priority first (needed for sort_plan)\n\
  --exclude  plugin-name pattern the conflict scan and lint leave out (repeatable)\n\n\
MOMW planner (any of these makes sort_plan sort the user's plugins into the curated order, as the CLI's default does):\n\
  --customizations FILE   a momw-customizations.toml the subset is derived from\n\
  --subset NAME           one of the user's own plugins (repeatable)\n\
  --subset-file FILE      a file listing them\n\
  --subset-from-cfg       take the subset from the cfg\n\
  --plugin-order-yml FILE MOMW's curated list\n\
  --list-name NAME        the list's name\n";

fn parse(args: impl Iterator<Item = String>) -> Result<Option<engine::Config>, String> {
    let mut config = engine::Config::default();
    let mut args = args.peekable();
    while let Some(a) = args.next() {
        let mut value = |name: &str| args.next().ok_or_else(|| format!("{name} needs a value"));
        match a.as_str() {
            "-h" | "--help" => return Ok(None),
            "-V" | "--version" => {
                println!("wraithguard-mcp {}", env!("CARGO_PKG_VERSION"));
                return Ok(None);
            }
            "--setup" => config.setup = value("--setup")?,
            "--rules" => config.rules.push(value("--rules")?),
            "--exclude" => config.exclude.push(value("--exclude")?),
            "--customizations" => config.momw.customizations = Some(value("--customizations")?),
            "--subset" => config.momw.subset.push(value("--subset")?),
            "--subset-file" => config.momw.subset_file = Some(value("--subset-file")?),
            "--subset-from-cfg" => config.momw.subset_from_cfg = true,
            "--plugin-order-yml" => config.momw.plugin_order_yml = Some(value("--plugin-order-yml")?),
            "--list-name" => config.momw.list_name = Some(value("--list-name")?),
            other => return Err(format!("unknown argument {other:?} (--help lists them)")),
        }
    }
    if config.setup.trim().is_empty() {
        return Err("--setup is required (--help)".into());
    }
    Ok(Some(config))
}

#[tokio::main]
async fn main() -> std::process::ExitCode {
    let config = match parse(std::env::args().skip(1)) {
        Ok(Some(c)) => c,
        Ok(None) => {
            eprint!("{HELP}");
            return std::process::ExitCode::SUCCESS;
        }
        Err(e) => {
            eprintln!("wraithguard-mcp: {e}");
            return std::process::ExitCode::from(2);
        }
    };
    eprintln!("wraithguard-mcp {}: serving {} ({} rule file(s))", env!("CARGO_PKG_VERSION"), config.setup, config.rules.len());
    let service = match server::Wraithguard::new(config).serve(stdio()).await {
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
