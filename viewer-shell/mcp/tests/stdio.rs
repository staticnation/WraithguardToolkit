//! The server end to end: the real binary, spoken to over stdio in JSON-RPC, on a tiny setup
//! (a cfg, three empty plugins, one rule file), as `cli/tests/plain.rs` builds its own.

use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};

use serde_json::{Value, json};

struct Server {
    child: Child,
    stdin: ChildStdin,
    out: BufReader<ChildStdout>,
    next: u64,
}

impl Server {
    fn start(args: &[&str]) -> Server {
        let mut child = Command::new(env!("CARGO_BIN_EXE_wraithguard-mcp"))
            .args(args)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        let stdin = child.stdin.take().unwrap();
        let out = BufReader::new(child.stdout.take().unwrap());
        let mut s = Server { child, stdin, out, next: 1 };
        let init = s.request(
            "initialize",
            json!({"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "test", "version": "0"}}),
        );
        assert!(init["result"]["capabilities"]["tools"].is_object(), "{init}");
        s.notify("notifications/initialized");
        s
    }

    fn send(&mut self, v: Value) {
        writeln!(self.stdin, "{v}").unwrap();
        self.stdin.flush().unwrap();
    }

    fn notify(&mut self, method: &str) {
        self.send(json!({"jsonrpc": "2.0", "method": method}));
    }

    /// One request and its response (anything the server says in between is skipped).
    fn request(&mut self, method: &str, params: Value) -> Value {
        let id = self.next;
        self.next += 1;
        self.send(json!({"jsonrpc": "2.0", "id": id, "method": method, "params": params}));
        loop {
            let mut line = String::new();
            assert!(self.out.read_line(&mut line).unwrap() > 0, "the server closed stdout");
            // stdout holds the protocol only: every line must be JSON.
            let v: Value = serde_json::from_str(line.trim()).unwrap_or_else(|e| panic!("stdout held {line:?}: {e}"));
            if v["id"] == json!(id) {
                return v;
            }
        }
    }

    fn call(&mut self, tool: &str, args: Value) -> Value {
        self.request("tools/call", json!({"name": tool, "arguments": args}))
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// `{dir}/Data Files` with Morrowind.esm, A.esp, B.esp (empty files), `openmw.cfg` loading them
/// in that order, and `mlox_user.txt` wanting B before A.
fn setup(name: &str) -> (PathBuf, PathBuf, PathBuf) {
    let d = std::env::temp_dir().join(format!("wg_mcp_{name}_{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    let data = d.join("Data Files");
    fs::create_dir_all(&data).unwrap();
    for n in ["Morrowind.esm", "A.esp", "B.esp"] {
        fs::write(data.join(n), b"").unwrap();
    }
    let cfg = d.join("openmw.cfg");
    fs::write(&cfg, format!("data=\"{}\"\ncontent=Morrowind.esm\ncontent=A.esp\ncontent=B.esp\n", data.display())).unwrap();
    let rules = d.join("mlox_user.txt");
    fs::write(&rules, "[Order]\nB.esp\nA.esp\n").unwrap();
    (d, cfg, rules)
}

fn s(p: &Path) -> &str {
    p.to_str().unwrap()
}

/// A tool call's structured answer, or its error text.
fn structured(r: &Value) -> &Value {
    assert!(r["error"].is_null() && r["result"]["isError"] != json!(true), "{r}");
    &r["result"]["structuredContent"]
}

#[test]
fn the_tools_are_listed_and_all_read_only() {
    let (d, cfg, _) = setup("list");
    let mut srv = Server::start(&["--setup", s(&cfg)]);
    let r = srv.request("tools/list", json!({}));
    let tools = r["result"]["tools"].as_array().unwrap();
    let mut names: Vec<&str> = tools.iter().map(|t| t["name"].as_str().unwrap()).collect();
    names.sort_unstable();
    assert_eq!(names, ["check_masters", "conflict_summary", "explain_position", "lint_order", "list_load_order", "sort_plan"]);
    for t in tools {
        assert_eq!(t["annotations"]["readOnlyHint"], json!(true), "{t}");
    }
    let _ = fs::remove_dir_all(d);
}

#[test]
fn the_load_order_is_listed_and_paged() {
    let (d, cfg, _) = setup("order");
    let mut srv = Server::start(&["--setup", s(&cfg)]);
    let r = srv.call("list_load_order", json!({"limit": 2}));
    let v = structured(&r);
    assert_eq!(v["counts"]["content"], 3);
    assert_eq!(v["page"]["items"], json!(["Morrowind.esm", "A.esp"]));
    assert_eq!(v["page"]["next_offset"], 2);
    let r = srv.call("list_load_order", json!({"limit": 2, "offset": 2}));
    let v = structured(&r);
    assert_eq!(v["page"]["items"], json!(["B.esp"]));
    assert!(v["page"]["next_offset"].is_null());
    let r = srv.call("list_load_order", json!({"section": "nonsense"}));
    assert!(r["error"].is_object() || r["result"]["isError"] == json!(true), "{r}");
    let _ = fs::remove_dir_all(d);
}

#[test]
fn the_sort_is_planned_and_nothing_is_written() {
    let (d, cfg, rules) = setup("sort");
    let before = fs::read(&cfg).unwrap();
    let mut srv = Server::start(&["--setup", s(&cfg), "--rules", s(&rules)]);
    let r = srv.call("sort_plan", json!({}));
    let v = structured(&r);
    assert_eq!(v["plugins"], 3);
    assert_eq!(v["already_sorted"], false);
    assert_eq!(v["read_only"], true);
    let moves = v["moves"]["items"].as_array().unwrap();
    assert!(moves.iter().any(|m| m["plugin"] == "B.esp" && m["from"] == 3 && m["to"] == 2), "{v}");
    assert_eq!(fs::read(&cfg).unwrap(), before, "the cfg was written");
    let entries = fs::read_dir(&d).unwrap().count();
    assert_eq!(entries, 3, "files appeared beside the cfg (a .bak?)"); // Data Files, openmw.cfg, mlox_user.txt
    let _ = fs::remove_dir_all(d);
}

#[test]
fn a_sort_without_rules_says_so() {
    let (d, cfg, _) = setup("norules");
    let mut srv = Server::start(&["--setup", s(&cfg)]);
    let r = srv.call("sort_plan", json!({}));
    assert!(r["error"].is_object() || r["result"]["isError"] == json!(true), "{r}");
    assert!(r.to_string().contains("--rules"), "{r}");
    let _ = fs::remove_dir_all(d);
}

#[test]
fn the_scans_run_and_the_second_conflict_call_comes_from_the_cache() {
    let (d, cfg, _) = setup("scan");
    let mut srv = Server::start(&["--setup", s(&cfg)]);
    let r = srv.call("lint_order", json!({}));
    assert!(structured(&r)["findings"]["total"].is_u64(), "{r}");
    let first = srv.call("conflict_summary", json!({}));
    assert_eq!(structured(&first)["from_cache"], false);
    let second = srv.call("conflict_summary", json!({"plugin": "a.esp"}));
    assert_eq!(structured(&second)["from_cache"], true);
    // A plugin changed on disk: the scan is read again.
    fs::write(d.join("Data Files").join("A.esp"), b"changed").unwrap();
    let third = srv.call("conflict_summary", json!({}));
    assert_eq!(structured(&third)["from_cache"], false);
    let _ = fs::remove_dir_all(d);
}

#[test]
fn it_starts_only_with_a_setup() {
    let out = Command::new(env!("CARGO_BIN_EXE_wraithguard-mcp")).output().unwrap();
    assert_eq!(out.status.code(), Some(2));
    assert!(out.stdout.is_empty(), "stdout must stay protocol-only");
}

/// A header-only plugin with these masters (as `cli/tests/cli_cases.rs` writes them): no `DATA`
/// sizes, so the master-size note stays out of the way.
fn plugin_bytes(masters: &[&str], master_flag: bool) -> Vec<u8> {
    let mut body = b"HEDR".to_vec();
    body.extend(300u32.to_le_bytes());
    body.extend(1.3f32.to_le_bytes());
    body.extend(u32::from(master_flag).to_le_bytes());
    body.extend([0u8; 32 + 256 + 4]);
    for name in masters {
        let mut raw = name.as_bytes().to_vec();
        raw.push(0);
        body.extend(b"MAST");
        body.extend(u32::try_from(raw.len()).unwrap().to_le_bytes());
        body.extend(&raw);
    }
    let mut out = b"TES3".to_vec();
    out.extend(u32::try_from(body.len()).unwrap().to_le_bytes());
    out.extend([0u8; 8]);
    out.extend(body);
    out
}

/// A setup whose plugins have masters: Child.esp loads before its master Base.esp, and
/// Needy.esp wants a master that is nowhere.
fn linked(name: &str) -> (PathBuf, PathBuf, PathBuf) {
    let d = std::env::temp_dir().join(format!("wg_mcp_{name}_{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    let data = d.join("Data Files");
    fs::create_dir_all(&data).unwrap();
    fs::write(data.join("Morrowind.esm"), plugin_bytes(&[], true)).unwrap();
    fs::write(data.join("Base.esp"), plugin_bytes(&["Morrowind.esm"], false)).unwrap();
    fs::write(data.join("Child.esp"), plugin_bytes(&["Base.esp"], false)).unwrap();
    fs::write(data.join("Needy.esp"), plugin_bytes(&["Missing.esm"], false)).unwrap();
    let cfg = d.join("openmw.cfg");
    fs::write(
        &cfg,
        format!("data=\"{}\"\ncontent=Morrowind.esm\ncontent=Child.esp\ncontent=Base.esp\ncontent=Needy.esp\n", data.display()),
    )
    .unwrap();
    let rules = d.join("mlox_user.txt");
    fs::write(&rules, "[Order]\nMorrowind.esm\nBase.esp\nChild.esp\n").unwrap();
    (d, cfg, rules)
}

#[test]
fn the_master_check_names_what_is_missing_and_what_loads_too_late() {
    let (d, cfg, _) = linked("masters");
    let mut srv = Server::start(&["--setup", s(&cfg)]);
    let r = srv.call("check_masters", json!({}));
    let v = structured(&r);
    assert_eq!(v["counts"]["missing"], 1, "{v}");
    assert_eq!(v["counts"]["order"], 1, "{v}");
    let text = v["page"]["items"].to_string();
    assert!(text.contains("Missing.esm") && text.contains("Child.esp"), "{v}");
    let mut problems: Vec<String> = v["problem_plugins"]["items"].as_array().unwrap().iter().map(|p| p.as_str().unwrap().to_string()).collect();
    problems.sort();
    assert_eq!(problems, ["Child.esp", "Needy.esp"]);
    let r = srv.call("check_masters", json!({"kind": "order"}));
    assert_eq!(structured(&r)["page"]["total"], 1);
    let _ = fs::remove_dir_all(d);
}

#[test]
fn a_plugin_is_explained_by_its_rules_and_its_masters() {
    let (d, cfg, rules) = linked("explain");
    let mut srv = Server::start(&["--setup", s(&cfg), "--rules", s(&rules)]);
    let r = srv.call("explain_position", json!({"plugin": "child.esp"}));
    let v = structured(&r);
    assert_eq!((v["plugin"].as_str(), v["position"].as_u64(), v["of"].as_u64()), (Some("Child.esp"), Some(2), Some(4)), "{v}");
    let m = &v["masters"][0];
    assert_eq!((m["name"].as_str(), m["position"].as_u64(), m["loads_after"].as_bool()), (Some("Base.esp"), Some(3), Some(true)), "{v}");
    let hit = &v["rules"]["items"][0];
    assert_eq!((hit["kind"].as_str(), hit["file"].as_str()), (Some("order"), Some("mlox_user.txt")), "{v}");
    assert!(hit["broken"].to_string().contains("Base.esp"), "the order has Base after Child: {v}");
    assert_eq!(v["plain_plan_previous"], "Base.esp", "{v}");
    let r = srv.call("explain_position", json!({"plugin": "nobody.esp"}));
    assert!(r["error"].is_object() || r["result"]["isError"] == json!(true), "{r}");
    let _ = fs::remove_dir_all(d);
}

#[test]
fn the_momw_planner_adds_the_subset_to_the_curated_order() {
    let d = std::env::temp_dir().join(format!("wg_mcp_momw_{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    let (game, mods) = (d.join("game"), d.join("mods").join("A"));
    fs::create_dir_all(&game).unwrap();
    fs::create_dir_all(&mods).unwrap();
    fs::write(game.join("Morrowind.esm"), plugin_bytes(&[], true)).unwrap();
    fs::write(game.join("Curated.esp"), plugin_bytes(&["Morrowind.esm"], false)).unwrap();
    fs::write(mods.join("Alpha.esp"), plugin_bytes(&["Morrowind.esm"], false)).unwrap();
    let cfg = d.join("openmw.cfg");
    fs::write(&cfg, format!("data=\"{}\"\ndata=\"{}\"\ncontent=Morrowind.esm\ncontent=Curated.esp\n", game.display(), mods.display())).unwrap();
    let rules = d.join("mlox_user.txt");
    fs::write(&rules, "[Order]\nMorrowind.esm\nAlpha.esp\nCurated.esp\n").unwrap();
    let before = fs::read(&cfg).unwrap();
    let mut srv = Server::start(&["--setup", s(&cfg), "--rules", s(&rules), "--subset", "Alpha.esp"]);
    let r = srv.call("sort_plan", json!({}));
    let v = structured(&r);
    assert_eq!(v["mode"], "momw", "{v}");
    assert_eq!(v["plugins"], 3, "{v}");
    assert_eq!(v["added"]["items"], json!(["2 Alpha.esp"]), "{v}");
    assert_eq!(v["read_only"], true);
    assert_eq!(fs::read(&cfg).unwrap(), before, "the cfg was written");
    let _ = fs::remove_dir_all(d);
}
