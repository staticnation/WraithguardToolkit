//! The server over streamable HTTP (`--http`, a build with the `http` feature), end to end: the
//! real binary on a loopback port, spoken to in plain HTTP/1.1 (no client crate), on the fixture
//! install (`tests/fixture`).
#![cfg(feature = "http")]

use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::Duration;

use serde_json::{Value, json};

const TOKEN: &str = "a-test-token-of-more-than-thirty-two-characters";

/// The fixture install copied to a fresh temp folder.
fn fixture(name: &str) -> PathBuf {
    fn copy(from: &Path, to: &Path) {
        fs::create_dir_all(to).unwrap();
        for e in fs::read_dir(from).unwrap().flatten() {
            let p = e.path();
            if p.is_dir() {
                copy(&p, &to.join(e.file_name()));
            } else {
                fs::copy(&p, to.join(e.file_name())).unwrap();
            }
        }
    }
    let d = std::env::temp_dir().join(format!("wg-mcp-http-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    copy(&PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixture"), &d);
    d
}

struct Server {
    child: Child,
    port: u16,
    /// What the server said on stderr before it listened.
    said: String,
}

impl Server {
    /// The server on a free loopback port, with `args` after `--setup` and `--http`.
    fn start(setup: &Path, args: &[&str], token: Option<&str>) -> Server {
        let mut cmd = Command::new(env!("CARGO_BIN_EXE_wraithguard-mcp"));
        cmd.args(["--setup", setup.to_str().unwrap(), "--no-cache", "--no-journal", "--http", "127.0.0.1:0"]).args(args);
        match token {
            Some(t) => cmd.env("WRAITHGUARD_MCP_TOKEN", t),
            None => cmd.env_remove("WRAITHGUARD_MCP_TOKEN"),
        };
        let mut child = cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped()).spawn().unwrap();
        let mut err = BufReader::new(child.stderr.take().unwrap());
        let mut said = String::new();
        let port = loop {
            let mut line = String::new();
            assert!(err.read_line(&mut line).unwrap() > 0, "the server stopped before it listened: {said}");
            said.push_str(&line);
            if let Some(at) = line.trim().strip_prefix("wraithguard-mcp: listening on http://127.0.0.1:") {
                break at.trim_end_matches("/mcp").parse().unwrap();
            }
        };
        // Keep reading stderr so the server never blocks on it.
        std::thread::spawn(move || std::io::copy(&mut err, &mut std::io::sink()));
        Server { child, port, said }
    }

    /// One request; the answer's status, headers (names in lower case) and body.
    fn send(&self, method: &str, path: &str, headers: &[(&str, &str)], body: &str) -> (u16, Vec<(String, String)>, String) {
        let mut s = TcpStream::connect(("127.0.0.1", self.port)).unwrap();
        s.set_read_timeout(Some(Duration::from_secs(60))).unwrap();
        let mut req = format!("{method} {path} HTTP/1.1\r\nConnection: close\r\nContent-Length: {}\r\n", body.len());
        if !headers.iter().any(|(k, _)| k.eq_ignore_ascii_case("host")) {
            req.push_str(&format!("Host: 127.0.0.1:{}\r\n", self.port));
        }
        for (k, v) in headers {
            req.push_str(&format!("{k}: {v}\r\n"));
        }
        req.push_str("\r\n");
        req.push_str(body);
        s.write_all(req.as_bytes()).unwrap();
        let mut raw = Vec::new();
        s.read_to_end(&mut raw).unwrap();
        let raw = String::from_utf8_lossy(&raw).into_owned();
        let (head, rest) = raw.split_once("\r\n\r\n").unwrap_or((&raw, ""));
        let mut lines = head.lines();
        let status = lines.next().unwrap().split(' ').nth(1).unwrap().parse().unwrap();
        let headers: Vec<(String, String)> =
            lines.filter_map(|l| l.split_once(':')).map(|(k, v)| (k.trim().to_ascii_lowercase(), v.trim().to_string())).collect();
        let chunked = headers.iter().any(|(k, v)| k == "transfer-encoding" && v.contains("chunked"));
        (status, headers, if chunked { unchunk(rest) } else { rest.to_string() })
    }

    /// A JSON-RPC message posted to `/mcp` with the token (and the session, once there is one).
    fn post(&self, session: Option<&str>, msg: Value) -> (u16, Vec<(String, String)>, String) {
        let auth = format!("Bearer {TOKEN}");
        let mut h = vec![("Authorization", auth.as_str()), ("Content-Type", "application/json"), ("Accept", "application/json, text/event-stream")];
        if let Some(s) = session {
            h.push(("Mcp-Session-Id", s));
        }
        self.send("POST", "/mcp", &h, &msg.to_string())
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

fn unchunk(mut s: &str) -> String {
    let mut out = String::new();
    while let Some((size, rest)) = s.split_once("\r\n") {
        let n = usize::from_str_radix(size.trim(), 16).unwrap_or(0);
        if n == 0 || rest.len() < n {
            break;
        }
        out.push_str(&rest[..n]);
        s = rest[n..].trim_start_matches("\r\n");
    }
    out
}

fn header<'a>(headers: &'a [(String, String)], name: &str) -> Option<&'a str> {
    headers.iter().find(|(k, _)| k == name).map(|(_, v)| v.as_str())
}

/// The JSON-RPC answer to `id` in a body that is JSON or server-sent events.
fn answer(body: &str, id: u64) -> Value {
    let found = std::iter::once(body.trim())
        .chain(body.lines().filter_map(|l| l.strip_prefix("data:")).map(str::trim))
        .filter_map(|d| serde_json::from_str::<Value>(d).ok())
        .find(|v| v["id"] == json!(id));
    found.unwrap_or_else(|| panic!("no answer to {id} in {body:?}"))
}

/// A client's session: initialized, then requests answered one by one.
struct Session<'a> {
    server: &'a Server,
    id: String,
    next: u64,
}

impl<'a> Session<'a> {
    fn open(server: &'a Server) -> Session<'a> {
        let init = json!({"jsonrpc": "2.0", "id": 1, "method": "initialize",
            "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "test", "version": "0"}}});
        let (status, headers, body) = server.post(None, init);
        assert_eq!(status, 200, "{body}");
        let id = header(&headers, "mcp-session-id").expect("a session id").to_string();
        let init = answer(&body, 1);
        assert!(init["result"]["capabilities"]["tools"].is_object(), "{body}");
        assert_eq!(init["result"]["serverInfo"]["name"], "wraithguard-mcp", "{body}");
        let (status, _, body) = server.post(Some(&id), json!({"jsonrpc": "2.0", "method": "notifications/initialized"}));
        assert_eq!(status, 202, "{body}");
        Session { server, id, next: 2 }
    }

    fn request(&mut self, method: &str, params: Value) -> Value {
        let id = self.next;
        self.next += 1;
        let (status, _, body) = self.server.post(Some(&self.id), json!({"jsonrpc": "2.0", "id": id, "method": method, "params": params}));
        assert_eq!(status, 200, "{body}");
        answer(&body, id)
    }

    fn call(&mut self, tool: &str, args: Value) -> Value {
        self.request("tools/call", json!({"name": tool, "arguments": args}))
    }
}

fn structured(r: &Value) -> &Value {
    assert!(r["error"].is_null() && r["result"]["isError"] != json!(true), "{r}");
    &r["result"]["structuredContent"]
}

/// The text of an answer that is an error (a tool's own, or the protocol's).
fn error_text(r: &Value) -> String {
    if r["error"].is_object() {
        return r["error"]["message"].as_str().unwrap_or_default().to_string();
    }
    assert_eq!(r["result"]["isError"], json!(true), "{r}");
    r["result"]["content"][0]["text"].as_str().unwrap_or_default().to_string()
}

#[test]
fn only_this_machines_clients_with_the_token_are_answered() {
    let d = fixture("gate");
    let srv = Server::start(&d.join("openmw.cfg"), &[], Some(TOKEN));
    assert!(srv.said.contains("read-only"), "{}", srv.said);
    assert!(!srv.said.contains(TOKEN), "a token from the environment is not printed: {}", srv.said);
    let auth = format!("Bearer {TOKEN}");
    let json = [("Content-Type", "application/json"), ("Accept", "application/json, text/event-stream")];
    let init = json!({"jsonrpc": "2.0", "id": 1, "method": "initialize",
        "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "test", "version": "0"}}})
    .to_string();

    let (status, headers, _) = srv.send("POST", "/mcp", &json, &init);
    assert_eq!(status, 401, "no token");
    assert_eq!(header(&headers, "www-authenticate"), Some("Bearer"));
    let wrong = [("Authorization", "Bearer a-wrong-token-of-more-than-thirty-two-characters"), json[0], json[1]];
    assert_eq!(srv.send("POST", "/mcp", &wrong, &init).0, 401, "a wrong token");
    let a = ("Authorization", auth.as_str());
    assert_eq!(srv.send("POST", "/other", &[a, json[0], json[1]], &init).0, 404, "only /mcp");
    let origin = [a, ("Origin", "http://example.com"), json[0], json[1]];
    assert_eq!(srv.send("POST", "/mcp", &origin, &init).0, 403, "a browser's request (any Origin)");
    let host = [a, ("Host", "example.com"), json[0], json[1]];
    assert_eq!(srv.send("POST", "/mcp", &host, &init).0, 403, "a Host that is not this machine (DNS rebinding)");

    Session::open(&srv);
    let _ = fs::remove_dir_all(d);
}

#[test]
fn a_fresh_token_is_printed_when_none_is_set() {
    let d = fixture("fresh");
    let srv = Server::start(&d.join("openmw.cfg"), &[], None);
    let token = srv.said.lines().find_map(|l| l.strip_prefix("wraithguard-mcp: bearer token for this run: ")).expect("the token is printed");
    assert_eq!(token.len(), 64, "{token}");
    let auth = format!("Bearer {token}");
    let h = [("Authorization", auth.as_str()), ("Content-Type", "application/json"), ("Accept", "application/json, text/event-stream")];
    let init = json!({"jsonrpc": "2.0", "id": 1, "method": "initialize",
        "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "test", "version": "0"}}});
    assert_eq!(srv.send("POST", "/mcp", &h, &init.to_string()).0, 200);
    let _ = fs::remove_dir_all(d);
}

#[test]
fn two_clients_share_one_read_only_server() {
    let d = fixture("shared");
    let srv = Server::start(&d.join("openmw.cfg"), &[], Some(TOKEN));
    let (mut a, mut b) = (Session::open(&srv), Session::open(&srv));
    assert_ne!(a.id, b.id, "each client has its own session");

    let tools = a.request("tools/list", json!({}));
    assert_eq!(tools["result"]["tools"].as_array().unwrap().len(), 86, "{tools}");
    let order = structured(&a.call("list_load_order", json!({}))).clone();
    let theirs = structured(&b.call("list_load_order", json!({}))).clone();
    assert_eq!(order, theirs, "the same snapshot for both");
    assert_eq!(order["counts"]["content"], 6, "{order}");
    let journal = structured(&b.call("journal_chains", json!({"quest": "wg_fixture_quest"}))).clone();
    assert!(journal.to_string().contains("wg_fixture_quest"), "{journal}");

    for (tool, args) in [
        ("apply_sort", json!({})),
        ("restore_backup", json!({"backup": "openmw.cfg.bak-20260101-000000"})),
        ("append_user_rule", json!({"keyword": "Order", "names": ["WG_Tweaks2.esp", "WG_Tweaks.esp"]})),
        ("merge_lands", json!({"model": "masters"})),
        ("merge_objects", json!({})),
        ("queue_edit", json!({"ids": ["wg_guard"], "field": "name", "value": "x"})),
        ("revert_edit", json!({"id": "wg_guard"})),
        ("take_version", json!({"record_type": "Npc", "id": "wg_guard", "plugin": "WG_Tweaks.esp"})),
        ("new_record", json!({"id": "wg_new", "tag": "MISC"})),
        ("queue_reference_edit", json!({"cell": "WG Test Hall", "origin": "WG_Base.esm", "refr": 2, "field": "scale", "value": 2.0})),
        ("delete_backups", json!({"backups": ["x"]})),
        ("sync_master_sizes", json!({"plugin": "WG_Tweaks.esp"})),
        ("append_warning_rule", json!({"kind": "note", "lines": ["WG_Tweaks.esp"], "message": "x"})),
        ("build_patch", json!({})),
        ("edit_plugin", json!({"plugin": "WG_Tweaks.esp"})),
        ("place_object", json!({"cell": "WG Test Hall", "id": "wg_cup", "translation": [0.0, 0.0, 0.0]})),
    ] {
        let text = error_text(&a.call(tool, args));
        assert!(text.contains("read-only") && text.contains("--allow-write"), "{tool}: {text}");
    }
    assert!(!d.join("Data Files/Merged Lands.esp").exists());
    let _ = fs::remove_dir_all(d);
}

#[test]
fn allow_write_lets_a_confirmed_merge_write() {
    let d = fixture("write");
    let srv = Server::start(&d.join("openmw.cfg"), &["--allow-write"], Some(TOKEN));
    assert!(srv.said.contains("the tools that write may run"), "{}", srv.said);
    let mut c = Session::open(&srv);
    let wait = |c: &mut Session, task: &Value| loop {
        let s = structured(&c.call("task_status", json!({"task": task}))).clone();
        if s["state"] != "running" {
            return s;
        }
        std::thread::sleep(Duration::from_millis(50));
    };
    let started = structured(&c.call("merge_lands", json!({"model": "masters"}))).clone();
    let dry = wait(&mut c, &started["task"]);
    assert_eq!(dry["state"], "done", "{dry}");
    let token = dry["confirm_token"].clone();
    assert!(token.is_string(), "{dry}");
    assert!(!d.join("Data Files/Merged Lands.esp").exists(), "a dry run writes nothing");
    let started = structured(&c.call("merge_lands", json!({"model": "masters", "confirm_token": token}))).clone();
    let done = wait(&mut c, &started["task"]);
    assert_eq!(done["state"], "done", "{done}");
    assert!(d.join("Data Files/Merged Lands.esp").is_file(), "{done}");
    let _ = fs::remove_dir_all(d);
}

#[test]
fn http_flags_are_checked_before_anything_starts() {
    let d = fixture("flags");
    let cfg = d.join("openmw.cfg");
    let run = |args: &[&str], token: &str| {
        Command::new(env!("CARGO_BIN_EXE_wraithguard-mcp"))
            .args(["--setup", cfg.to_str().unwrap(), "--no-cache", "--no-journal"])
            .args(args)
            .env("WRAITHGUARD_MCP_TOKEN", token)
            .stdin(Stdio::null())
            .output()
            .unwrap()
    };
    for (args, token, says) in [
        (&["--allow-write"][..], TOKEN, "--allow-write is for --http"),
        (&["--http", "127.0.0.1:0", "--allow-write", "--read-only"][..], TOKEN, "pick one"),
        (&["--http", "0.0.0.0:0"][..], TOKEN, "only a loopback address"),
        (&["--http", "127.0.0.1:0"][..], "short", "shorter than 32"),
    ] {
        let out = run(args, token);
        assert!(!out.status.success(), "{args:?}");
        let err = String::from_utf8_lossy(&out.stderr);
        assert!(err.contains(says), "{args:?}: {err}");
        assert!(out.stdout.is_empty(), "{args:?}");
    }
    let _ = fs::remove_dir_all(d);
}
