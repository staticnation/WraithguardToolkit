//! The server as the program hosts it (`wraithguard_mcp::host`): started in-process on a loopback
//! port from a setup's fields, behind a fresh token, read-only unless allowed, and stopped. Spoken
//! to in plain HTTP/1.1, on the fixture install (`tests/fixture`), which is only read.
#![cfg(feature = "http")]

use std::io::{Read, Write};
use std::net::TcpStream;
use std::path::PathBuf;
use std::time::Duration;

use serde_json::{Map, Value, json};
use wraithguard_mcp::host;

fn fields() -> Map<String, Value> {
    let cfg = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixture/openmw.cfg");
    json!({"cfg": cfg.to_string_lossy()}).as_object().unwrap().clone()
}

fn port_of(url: &str) -> u16 {
    url.trim_start_matches("http://127.0.0.1:").split('/').next().unwrap().parse().unwrap()
}

/// One request to `url`'s port: the status, the lower-cased headers and the body.
fn send(url: &str, headers: &[(&str, &str)], body: &str) -> (u16, Vec<(String, String)>, String) {
    let port = port_of(url);
    let mut s = TcpStream::connect(("127.0.0.1", port)).unwrap();
    s.set_read_timeout(Some(Duration::from_secs(60))).unwrap();
    let mut req = format!("POST /mcp HTTP/1.1\r\nConnection: close\r\nHost: 127.0.0.1:{port}\r\nContent-Length: {}\r\n", body.len());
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
    let headers = lines.filter_map(|l| l.split_once(':')).map(|(k, v)| (k.trim().to_ascii_lowercase(), v.trim().to_string())).collect();
    (status, headers, rest.to_string())
}

fn init() -> String {
    json!({"jsonrpc": "2.0", "id": 1, "method": "initialize",
        "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "test", "version": "0"}}})
    .to_string()
}

const ACCEPT: (&str, &str) = ("Accept", "application/json, text/event-stream");
const JSON: (&str, &str) = ("Content-Type", "application/json");

/// Blocking socket work, off the runtime's threads (the server runs on them).
async fn off<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> T {
    tokio::task::spawn_blocking(f).await.unwrap()
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn the_hosted_server_answers_only_to_its_token_and_stops() {
    let config = host::config_from_fields(&fields(), None, None).unwrap();
    let server = host::start(config, 0, false, None).await.unwrap();
    assert!(server.url.starts_with("http://127.0.0.1:") && server.url.ends_with("/mcp"), "{}", server.url);
    assert!(server.token.len() >= 32 && server.read_only && server.running());
    assert!(server.setup.ends_with("openmw.cfg"), "{}", server.setup);

    let (url, token) = (server.url.clone(), server.token.clone());
    let auth = format!("Bearer {token}");
    // No token, and a wrong one: refused before anything is read.
    let u = url.clone();
    assert_eq!(off(move || send(&u, &[JSON, ACCEPT], &init()).0).await, 401);
    let u = url.clone();
    assert_eq!(off(move || send(&u, &[("Authorization", "Bearer not-the-token"), JSON, ACCEPT], &init()).0).await, 401);
    // The right token from a browser's page (it sends an Origin): refused.
    let (u, a) = (url.clone(), auth.clone());
    let (status, _, _) = off(move || send(&u, &[("Authorization", &a), ("Origin", "http://evil.example"), JSON, ACCEPT], &init())).await;
    assert!((400..500).contains(&status), "{status}");
    // The right token: a session, and the setup the fields named is the one it reads.
    let (u, a) = (url.clone(), auth.clone());
    let (status, headers, body) = off(move || send(&u, &[("Authorization", &a), JSON, ACCEPT], &init())).await;
    assert_eq!(status, 200, "{body}");
    let session = headers.iter().find(|(k, _)| k == "mcp-session-id").map(|(_, v)| v.clone()).expect("a session id");
    let (u, a, sid) = (url.clone(), auth.clone(), session.clone());
    let note = json!({"jsonrpc": "2.0", "method": "notifications/initialized"}).to_string();
    let (status, _, _) = off(move || send(&u, &[("Authorization", &a), ("Mcp-Session-Id", &sid), JSON, ACCEPT], &note)).await;
    assert!(status == 200 || status == 202, "{status}");
    let (u, a, sid) = (url.clone(), auth.clone(), session.clone());
    let call = json!({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "list_load_order", "arguments": {}}}).to_string();
    let (status, _, body) = off(move || send(&u, &[("Authorization", &a), ("Mcp-Session-Id", &sid), JSON, ACCEPT], &call)).await;
    assert_eq!(status, 200, "{body}");
    assert!(body.contains("WG_Base.esm"), "the fixture's load order: {body}");
    // A tool that writes refuses, as the person did not allow them.
    let (u, a, sid) = (url.clone(), auth.clone(), session.clone());
    let write = json!({"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "apply_sort", "arguments": {}}}).to_string();
    let (_, _, body) = off(move || send(&u, &[("Authorization", &a), ("Mcp-Session-Id", &sid), JSON, ACCEPT], &write)).await;
    assert!(body.contains("read-only"), "{body}");

    server.stop().await;
    // The listener is gone: nothing answers, token or no token.
    let port = port_of(&url);
    assert!(off(move || TcpStream::connect(("127.0.0.1", port))).await.is_err(), "still listening after stop");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn each_start_has_its_own_port_and_token_and_writes_only_when_allowed() {
    let make = || host::config_from_fields(&fields(), None, None).unwrap();
    let a = host::start(make(), 0, false, None).await.unwrap();
    let b = host::start(make(), 0, true, None).await.unwrap();
    assert_ne!(a.url, b.url);
    assert_ne!(a.token, b.token);
    assert!(a.read_only && !b.read_only);
    // Not a port someone else holds: a second server on a's own port is refused, not shared.
    assert!(host::start(make(), port_of(&a.url), false, None).await.is_err());
    a.stop().await;
    b.stop().await;
}

/// The blocking form, as a Tauri command calls it: no runtime of the caller's, a plain `#[test]`.
#[test]
fn a_caller_that_is_not_async_starts_and_stops_the_server() {
    let config = host::config_from_fields(&fields(), None, None).unwrap();
    let running = host::start_blocking(config, 0, false, None).unwrap();
    assert!(running.running() && running.read_only && running.token.len() >= 32);
    let url = running.url.clone();
    // Alive: it answers, and asks for the token.
    assert_eq!(send(&url, &[JSON, ACCEPT], &init()).0, 401);
    let port = port_of(&url);
    running.stop();
    assert!(TcpStream::connect(("127.0.0.1", port)).is_err(), "still listening after stop");
    // Dropped without a stop: the same.
    let again = host::start_blocking(host::config_from_fields(&fields(), None, None).unwrap(), 0, true, None).unwrap();
    let port = port_of(&again.url);
    drop(again);
    assert!(TcpStream::connect(("127.0.0.1", port)).is_err(), "still listening after a drop");
}

/// From inside another runtime, as a Tauri command calls it (`#[tauri::command(async)]` runs on
/// Tauri's): starting and stopping must not block on that runtime's threads.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_command_on_another_runtime_starts_and_stops_the_server() {
    let config = host::config_from_fields(&fields(), None, None).unwrap();
    let running = host::start_blocking(config, 0, false, None).unwrap();
    assert!(running.running());
    let port = port_of(&running.url);
    running.stop();
    assert!(off(move || TcpStream::connect(("127.0.0.1", port))).await.is_err(), "still listening after stop");
}

/// A session on `url`: its id, after initialize and the initialized note.
async fn session(url: &str, auth: &str) -> String {
    let (u, a) = (url.to_string(), auth.to_string());
    let (status, headers, body) = off(move || send(&u, &[("Authorization", &a), JSON, ACCEPT], &init())).await;
    assert_eq!(status, 200, "{body}");
    let sid = headers.iter().find(|(k, _)| k == "mcp-session-id").map(|(_, v)| v.clone()).expect("a session id");
    let (u, a, s) = (url.to_string(), auth.to_string(), sid.clone());
    let note = json!({"jsonrpc": "2.0", "method": "notifications/initialized"}).to_string();
    off(move || send(&u, &[("Authorization", &a), ("Mcp-Session-Id", &s), JSON, ACCEPT], &note)).await;
    sid
}

/// One tool call's answer, the body as it came (an event stream's data line holds the JSON).
async fn call(url: &str, auth: &str, sid: &str, name: &str, args: Value) -> String {
    let (u, a, s) = (url.to_string(), auth.to_string(), sid.to_string());
    let body = json!({"jsonrpc": "2.0", "id": 9, "method": "tools/call", "params": {"name": name, "arguments": args}}).to_string();
    off(move || send(&u, &[("Authorization", &a), ("Mcp-Session-Id", &s), JSON, ACCEPT], &body).2).await
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn the_window_answers_through_the_bridge_and_only_the_hosted_server_has_one() {
    use std::sync::{Arc, Mutex, OnceLock};
    use wraithguard_mcp::gui::Bridge;
    // A stand-in for the page: it answers each request on a thread of its own, as the program's
    // window answers through its command, and keeps what it was asked.
    let slot: Arc<OnceLock<Arc<Bridge>>> = Arc::new(OnceLock::new());
    let asked: Arc<Mutex<Vec<(String, Value)>>> = Arc::new(Mutex::new(Vec::new()));
    let (s, k) = (slot.clone(), asked.clone());
    // The cell the stand-in's Preview shows: a test's plan names it, so changing it changes the token.
    let on_screen: Arc<Mutex<String>> = Arc::new(Mutex::new("Vault".into()));
    let cell = on_screen.clone();
    let bridge = Bridge::new(
        Box::new(move |id, op, args| {
            k.lock().unwrap().push((op.to_string(), args.clone()));
            let (s, op, args) = (s.clone(), op.to_string(), args.clone());
            let cell = cell.lock().unwrap().clone();
            std::thread::spawn(move || {
                let b = s.get().unwrap();
                match op.as_str() {
                    "state" => b.answer(id, true, r#"{"page":"tools","tool":"mcp","pages":["preview","tools"],"title":"Wraithguard - Tools","play":{"started":true,"cell":"int:Census Office","player":{"name":"Nerevar","race":"dark elf","class":"Warrior","level":1,"position":[1.5,-2,0],"health":[40,50],"magicka":[10,10],"fatigue":[100,100]},"menus":["MenuDialog"],"speaker":{"id":"socucius ergalla","name":"Socucius Ergalla"}}}"#),
                    // A picture: a PNG's header is all the server reads of it. A cell named "liar"
                    // says another size than its PNG has; "gif" sends something else.
                    "world" => {
                        let a = match args["cmd"].as_str().unwrap() {
                            "regions_list" => json!([
                                {"id": "WG Region", "name": "WG Region", "color": [10, 20, 30], "weather": [50, 50, 0, 0, 0, 0, 0, 0]},
                                {"id": "wg_ash", "name": "Ashlands", "color": [90, 40, 10], "weather": [0, 0, 0, 0, 0, 0, 100, 0]}
                            ]),
                            "region_sounds" if args["args"]["region"] == "wg_ash" => {
                                json!([{"sound": "ash wind", "file": "Fx/envrn/ashwind.wav", "gain": 0.5, "min": 100.0, "max": 2000.0, "chance": 10.0}])
                            }
                            "region_sounds" => json!([]),
                            "music_list" => json!(["Music/Explore/a.mp3", "Music/Explore/b.mp3", "Music/Explore/c.mp3"]),
                            "sound_info" => json!({"path": args["args"]["path"], "from": ["Data Files"], "container": "wav", "codec": "pcm",
                                "bits": 16, "rate": 22050, "channels": 1, "seconds": 1.5, "peak": 0.9, "rms": 0.2,
                                "peaks": [[-0.5, 0.5], [-0.9, 0.9], [-0.1, 0.1]]}),
                            "sound_records" => json!([{"id": "WG_Rain", "sound": "wg_rain", "file": "Fx/envrn/rain.wav", "gain": 1.0, "min": 100.0, "max": 2000.0}]),
                            "sound_fallbacks" => json!({"Weather_Rain_Rain_Loop_Sound_ID": "rain", "Weather_Thunderstorm_Thunder_Sound_ID_0": "thunder0"}),
                            other => panic!("the window was asked {other}"),
                        };
                        b.answer(id, true, &a.to_string())
                    }
                    "lua" => b.answer(
                        id,
                        true,
                        &json!({"openmw": "0.49.0", "revision": 76, "resources": "/r", "note": "2 scripts",
                            "scripts": [{"path": "scripts/A/global.lua", "flags": ["GLOBAL"], "file": "f", "providers": 1, "interface": null, "handlers": ["onUpdate"]},
                                        {"path": "scripts/B/player.lua", "flags": ["PLAYER"], "file": null, "providers": 1, "interface": "B", "handlers": []}],
                            "findings": [{"path": "scripts/B/player.lua", "severity": "info", "code": "i", "line": 4, "message": "a note"},
                                         {"path": "scripts/A/global.lua", "severity": "error", "code": "e", "line": 9, "message": "broken"}]})
                        .to_string(),
                    ),
                    "verify" => b.answer(
                        id,
                        true,
                        &json!({"checked": 3,
                            "sound": [{"level": "warning", "check": "Sound", "tag": "SOUN", "id": "wg_rain", "field": "sound_path", "message": "rain.ogg is OGG: OpenMW plays it, Morrowind.exe does not"},
                                      {"level": "error", "check": "Sound", "tag": "SOUN", "id": "wg_bad", "field": "sound_path", "message": "bad.wav will not play: no data"}],
                            "archive": [{"level": "info", "check": "Archive", "tag": "", "id": "Meshes.bsa", "field": "", "message": "1 loose file shadows an entry of Meshes.bsa"}]})
                        .to_string(),
                    ),
                    "controls" => b.answer(
                        id,
                        true,
                        &json!({"page": "load_order", "controls": [
                            {"id": "#loSort", "label": "Sort", "kind": "button", "enabled": true, "blocked": "use tool apply_sort"},
                            {"id": "#loFilter", "label": "Filter", "kind": "text", "enabled": true, "value": ""},
                            {"id": "#loTab", "label": "Plugins", "kind": "tab", "enabled": true}]})
                        .to_string(),
                    ),
                    // The page's own guard, as the stand-in has it: the sort button is blocked; a search box takes text.
                    "press" | "set" | "highlight" => match args["id"].as_str().unwrap() {
                        "#loSort" => b.answer(id, false, "Sort: use tool apply_sort"),
                        "#loFilter" if op == "press" => b.answer(id, false, "that is a text field: gui_set gives it a value"),
                        _ => b.answer(id, true, &json!({"page": "load_order", "pressed": op == "press", "set": op == "set", "highlighted": op == "highlight", "value": args["value"]}).to_string()),
                    },
                    "capture" => b.answer(id, true, &json!({"width": 64, "height": 48, "png": b64(&png_head(64, 48)), "mode": "load_order", "method": "page"}).to_string()),
                    "settings" => match args["step"].as_str().unwrap() {
                        "read" => b.answer(
                            id,
                            true,
                            &json!({"profile": "Wraithguard", "profiles": ["Wraithguard"], "language": "", "theme": "",
                                "viewport": [{"key": "hour", "value": 12.0, "settable": true, "kind": "num", "min": 0.0, "max": 24.0},
                                             {"key": "ssao", "value": false, "settable": true, "kind": "bool"},
                                             {"key": "panel_left", "value": 300, "settable": false}],
                                "setup": [{"name": "cfg", "label": "The install", "section": "Your install", "value": "/x/openmw.cfg"}]})
                            .to_string(),
                        ),
                        // The page's own checks, as the stand-in has them: hour 0..24, ssao a bool, the rest not settable.
                        step => {
                            let mut plan = Vec::new();
                            for c in args["changes"].as_array().unwrap() {
                                match (c["key"].as_str().unwrap(), &c["value"]) {
                                    ("hour", v) if v.as_f64().is_some_and(|n| (0.0..=24.0).contains(&n)) => plan.push(json!({"key": "hour", "from": 12.0, "to": v, "kind": "num", "min": 0.0, "max": 24.0})),
                                    ("hour", _) => return b.answer(id, false, "hour: from 0 to 24"),
                                    ("ssao", v) if v.is_boolean() => plan.push(json!({"key": "ssao", "from": cell == "Other", "to": v, "kind": "bool"})),
                                    (k, _) => return b.answer(id, false, &format!("{k}: not a setting the server can change")),
                                }
                            }
                            if step == "plan" {
                                b.answer(id, true, &json!({"changes": plan}).to_string())
                            } else {
                                b.answer(id, true, &json!({"applied": plan.iter().map(|c| json!({"key": c["key"], "value": c["to"]})).collect::<Vec<_>>()}).to_string())
                            }
                        }
                    },
                    "test" => match args["step"].as_str().unwrap() {
                        "setups" => b.answer(id, true, r#"{"setups": {"Mine": {"content": ["A.esp"], "script": "tgm"}}, "use": "Mine"}"#),
                        "plan" => b.answer(
                            id,
                            true,
                            &json!({"exe": "/g/openmw", "cell": cell, "cell_label": cell, "setup": "Mine", "content": ["A.esp"], "setup_script": "tgm",
                                "script": "tgm\n", "command": "$ /g/openmw --content A.esp --skip-menu", "plugin": "/tmp/wg/test.esp",
                                "summary": {"records": 2, "whole": 1, "merged": 1, "refs": 0, "new_refs": 0, "new_records": 0}})
                            .to_string(),
                        ),
                        _ if cell == "Nowhere" => b.answer(id, false, "OpenMW is running a test already - close it first"),
                        _ => b.answer(id, true, r#"{"started": true, "pid": 4242, "records": 2, "output": "/tmp/wg/test.esp", "note": ""}"#),
                    },
                    "render" | "map" => {
                        let (w, h, png) = match args["cell"].as_str() {
                            Some("int:liar") => (99, 9, png_head(64, 48)),
                            Some("int:gif") => (64, 48, b"GIF89a and the rest of a gif".to_vec()),
                            _ => (64, 48, png_head(64, 48)),
                        };
                        let a = json!({"width": w, "height": h, "png": b64(&png), "cell": args["cell"], "mode": args["mode"], "plugin": args["plugin"], "cells": 2, "most": 3});
                        b.answer(id, true, &a.to_string())
                    }
                    _ if args["page"] == "nowhere" => b.answer(id, false, "no such page"),
                    _ => b.answer(id, true, &json!({"page": args["page"], "cell": args["cell"]}).to_string()),
                }
            });
            Ok(())
        }),
        Duration::from_secs(5),
    );
    slot.set(bridge.clone()).ok().unwrap();
    let server = host::start(host::config_from_fields(&fields(), None, None).unwrap(), 0, false, Some(bridge.clone())).await.unwrap();
    let auth = format!("Bearer {}", server.token);
    let sid = session(&server.url, &auth).await;

    let body = call(&server.url, &auth, &sid, "gui_state", json!({})).await;
    assert!(body.contains(r#""page":"tools""#) && body.contains("Wraithguard - Tools"), "{body}");
    // Play's part comes through as the page gives it: the player, the menus up, the one spoken to.
    assert!(body.contains(r#""name":"Nerevar""#) && body.contains(r#""menus":["MenuDialog"]"#) && body.contains(r#""speaker":{"id":"socucius ergalla""#) && body.contains(r#""health":[40.0,50.0]"#), "{body}");
    // Read-only does not stop it: it changes what the window shows, no file.
    let body = call(&server.url, &auth, &sid, "gui_navigate", json!({"page": "load_order", "cell": "WG Test Hall"})).await;
    assert!(body.contains(r#""page":"load_order""#) && !body.contains(r#""isError":true"#), "{body}");
    let body = call(&server.url, &auth, &sid, "gui_navigate", json!({"cell": " -2, 7 "})).await;
    assert!(!body.contains(r#""isError":true"#), "{body}");
    {
        let a = asked.lock().unwrap();
        assert_eq!(a[1].1["cell"], "int:WG Test Hall", "{a:?}");
        assert_eq!(a[2].1["cell"], "-2,7", "{a:?}");
    }
    // Checked before the window is asked: nothing to open, a made-up tool key, a bad record type.
    let n = asked.lock().unwrap().len();
    for bad in [json!({}), json!({"tool": "../x"}), json!({"record": {"tag": "npc", "id": "x"}})] {
        let body = call(&server.url, &auth, &sid, "gui_navigate", bad.clone()).await;
        assert!(body.contains(r#""isError":true"#), "{bad}: {body}");
    }
    assert_eq!(asked.lock().unwrap().len(), n, "a refused call never reached the window");
    // The world's regions, music and sounds, through the window and paged here.
    let body = call(&server.url, &auth, &sid, "regions", json!({"limit": 1})).await;
    assert!(body.contains(r#""total":2"#) && body.contains(r#""next_offset":1"#) && body.contains("WG Region"), "{body}");
    let body = call(&server.url, &auth, &sid, "regions", json!({"region": "ashlands"})).await;
    assert!(body.contains("ash wind") && body.contains(r#""chance":10.0"#), "{body}");
    let body = call(&server.url, &auth, &sid, "regions", json!({"region": "nowhere"})).await;
    assert!(body.contains(r#""isError":true"#), "{body}");
    let body = call(&server.url, &auth, &sid, "music", json!({"offset": 2})).await;
    assert!(body.contains("c.mp3") && !body.contains("a.mp3") && body.contains(r#""total":3"#), "{body}");
    let body = call(&server.url, &auth, &sid, "sound_file", json!({"path": r"Sound\Fx\envrn\rain.wav", "peaks": 2})).await;
    assert!(body.contains(r#""rate":22050"#) && body.contains("Sound/Fx/envrn/rain.wav") && !body.contains("-0.1"), "two peaks of three: {body}");
    for bad in [json!({"path": "../../etc/passwd.wav"}), json!({"path": "Textures/a.dds"}), json!({"path": "C:/Sound/a.wav"})] {
        let body = call(&server.url, &auth, &sid, "sound_file", bad.clone()).await;
        assert!(body.contains(r#""isError":true"#), "{bad}: {body}");
    }
    let body = call(&server.url, &auth, &sid, "sound_records", json!({"ids": ["WG_Rain", "nope"], "weather": true})).await;
    assert!(body.contains(r#""missing":["nope"]"#) && body.contains("Weather_Rain_Rain_Loop_Sound_ID"), "{body}");
    let body = call(&server.url, &auth, &sid, "sound_records", json!({})).await;
    assert!(body.contains(r#""isError":true"#), "{body}");
    {
        let a = asked.lock().unwrap();
        assert!(a.iter().all(|(op, args)| op != "world" || args["cmd"] != "sound_info" || args["args"]["path"] == "Sound/Fx/envrn/rain.wav"), "only the checked path reached the window");
        assert!(!a.iter().any(|(_, args)| args["args"]["path"].as_str().is_some_and(|p| p.contains(".."))));
    }
    // Pictures: the structured answer, then the PNG as an image; a lying or foreign picture refused.
    let body = call(&server.url, &auth, &sid, "preview_render", json!({"cell": "0,0", "width": 800})).await;
    assert!(body.contains(r#""type":"image""#) && body.contains(r#""mimeType":"image/png""#) && body.contains(r#""width":64"#), "{body}");
    assert!(!body.contains(r#""png":"#), "the base64 is the image, not a field too: {body}");
    let body = call(&server.url, &auth, &sid, "map_heat", json!({"mode": "plugin", "plugin": "WG_Tweaks.esp"})).await;
    assert!(body.contains(r#""type":"image""#) && body.contains(r#""mode":"plugin""#) && body.contains("WG_Tweaks.esp"), "{body}");
    for (args, want) in [
        (json!({"cell": "liar"}), "not the 99x9"),
        (json!({"cell": "gif"}), "not a PNG"),
        (json!({"width": 4000}), "from 64 to 1920"),
    ] {
        let body = call(&server.url, &auth, &sid, "preview_render", args.clone()).await;
        assert!(body.contains(r#""isError":true"#) && body.contains(want), "{args}: {body}");
    }
    for args in [json!({"mode": "plugin"}), json!({"mode": "mods", "plugin": "A.esp"})] {
        let body = call(&server.url, &auth, &sid, "map_heat", args.clone()).await;
        assert!(body.contains(r#""isError":true"#), "{args}: {body}");
    }
    {
        let a = asked.lock().unwrap();
        let render = a.iter().find(|(op, _)| op == "render").unwrap();
        assert_eq!(render.1, json!({"cell": "0,0", "clean": true, "width": 800}));
        let map = a.iter().find(|(op, _)| op == "map").unwrap();
        assert_eq!(map.1, json!({"mode": "plugin", "plugin": "WG_Tweaks.esp", "width": 1024}));
    }
    // The Lua scan: paged here, filtered, and the window asked once each.
    let body = call(&server.url, &auth, &sid, "lua_scan", json!({"limit": 1})).await;
    assert!(body.contains(r#""total":2"#) && body.contains(r#""next_offset":1"#) && body.contains("global.lua") && body.contains(r#""revision":76"#), "{body}");
    let body = call(&server.url, &auth, &sid, "lua_scan", json!({"what": "findings", "severity": "error"})).await;
    assert!(body.contains("broken") && !body.contains("a note") && body.contains(r#""notes":1"#), "{body}");
    // Verify's sound and archive-date notes come from the window's own Verify, errors first.
    let body = call(&server.url, &auth, &sid, "verify_edits", json!({})).await;
    assert!(body.contains(r#""program":{"sound":[{"level":"error""#) && body.contains(r#""sound_total":2"#) && body.contains("Meshes.bsa") && body.contains(r#""archive_dates_total":1"#), "{body}");
    assert!(!body.contains("not available here"), "{body}");
    let body = call(&server.url, &auth, &sid, "program_settings", json!({"key": "s"})).await;
    assert!(body.contains("Wraithguard") && body.contains("ssao") && !body.contains("panel_left") && body.contains(r#""total":1"#), "{body}");
    let body = call(&server.url, &auth, &sid, "program_settings", json!({"area": "setup"})).await;
    assert!(body.contains("openmw.cfg") && body.contains("Your install"), "{body}");
    // Changing settings is a write: refused read-only, its dry run too, and the window is not asked.
    let n = asked.lock().unwrap().iter().filter(|(op, _)| op == "settings").count();
    let body = call(&server.url, &auth, &sid, "change_program_settings", json!({"changes": [{"key": "hour", "value": 9}]})).await;
    assert!(body.contains(r#""isError":true"#) && body.contains("read-only"), "{body}");
    assert_eq!(asked.lock().unwrap().iter().filter(|(op, _)| op == "settings").count(), n);
    let body = call(&server.url, &auth, &sid, "test_setups", json!({})).await;
    assert!(body.contains(r#""use":"Mine""#) && body.contains("tgm"), "{body}");
    // Test in OpenMW starts a program: a read-only server refuses it, the dry run too, unasked.
    let n = asked.lock().unwrap().iter().filter(|(op, _)| op == "test").count();
    let body = call(&server.url, &auth, &sid, "test_in_openmw", json!({})).await;
    assert!(body.contains(r#""isError":true"#) && body.contains("read-only"), "{body}");
    assert_eq!(asked.lock().unwrap().iter().filter(|(op, _)| op == "test").count(), n, "the window was not asked");
    // Driving the page: the controls listed (paged), a press or a set reaches the window with the checked id, the page's
    // refusal names the tool, and a read-only server allows all of it (it changes only what the window shows).
    let body = call(&server.url, &auth, &sid, "gui_controls", json!({"limit": 2})).await;
    assert!(body.contains("use tool apply_sort") && body.contains(r#""next_offset":2"#) && body.contains(r#""page":"load_order""#), "{body}");
    let body = call(&server.url, &auth, &sid, "gui_press", json!({"id": "#loTab"})).await;
    assert!(body.contains(r#""pressed":true"#) && !body.contains(r#""isError":true"#), "{body}");
    let body = call(&server.url, &auth, &sid, "gui_press", json!({"id": "#loSort"})).await;
    assert!(body.contains(r#""isError":true"#) && body.contains("apply_sort"), "{body}");
    let body = call(&server.url, &auth, &sid, "gui_set", json!({"id": "#loFilter", "value": "dwemer"})).await;
    assert!(body.contains(r#""set":true"#) && body.contains("dwemer"), "{body}");
    let body = call(&server.url, &auth, &sid, "gui_highlight", json!({"id": "#loTab", "ms": 800})).await;
    assert!(body.contains(r#""highlighted":true"#), "{body}");
    let n = asked.lock().unwrap().len();
    for (tool, bad) in [("gui_press", json!({"id": "loTab"})), ("gui_set", json!({"id": "#x", "value": {"a": 1}})), ("gui_highlight", json!({"id": "#x", "ms": 1}))] {
        let body = call(&server.url, &auth, &sid, tool, bad.clone()).await;
        assert!(body.contains(r#""isError":true"#), "{tool} {bad}: {body}");
    }
    assert_eq!(asked.lock().unwrap().len(), n, "a bad id or value never reached the window");
    let body = call(&server.url, &auth, &sid, "gui_capture", json!({"width": 500})).await;
    assert!(body.contains(r#""type":"image""#) && body.contains(r#""method":"page""#), "{body}");
    // A page name the server does not know is the protocol's error; one the window refuses, its reason.
    let body = call(&server.url, &auth, &sid, "gui_navigate", json!({"page": "nowhere"})).await;
    assert!(body.contains("error") || body.contains(r#""isError":true"#), "{body}");
    server.stop().await;

    // With writes allowed: a dry run, then the token starts OpenMW (once the window says it has).
    let rw = host::start(host::config_from_fields(&fields(), None, None).unwrap(), 0, true, Some(bridge.clone())).await.unwrap();
    let auth = format!("Bearer {}", rw.token);
    let sid = session(&rw.url, &auth).await;
    let body = call(&rw.url, &auth, &sid, "test_in_openmw", json!({})).await;
    assert!(body.contains(r#""started":false"#) && body.contains("/g/openmw") && body.contains("--skip-menu") && body.contains("confirm_token"), "{body}");
    let token = body.split(r#""confirm_token":""#).nth(1).and_then(|t| t.split('"').next()).expect("a token").to_string();
    assert_eq!(token.len(), 32, "{token}");
    {
        let a = asked.lock().unwrap();
        assert!(!a.iter().any(|(op, args)| op == "test" && args["step"] == "run"), "a dry run starts nothing");
    }
    // The cell on screen changed: the token is another one, nothing starts.
    *on_screen.lock().unwrap() = "Other".into();
    let body = call(&rw.url, &auth, &sid, "test_in_openmw", json!({"confirm_token": token})).await;
    assert!(body.contains(r#""isError":true"#) && body.contains("does not match"), "{body}");
    assert!(!asked.lock().unwrap().iter().any(|(op, args)| op == "test" && args["step"] == "run"));
    *on_screen.lock().unwrap() = "Vault".into();
    let body = call(&rw.url, &auth, &sid, "test_in_openmw", json!({"confirm_token": token})).await;
    assert!(body.contains(r#""started":true"#) && body.contains(r#""pid":4242"#) && !body.contains(r#""isError":true"#), "{body}");
    assert_eq!(asked.lock().unwrap().iter().filter(|(op, args)| op == "test" && args["step"] == "run").count(), 1);
    // The page refuses (a test is running): its reason, not a started one.
    *on_screen.lock().unwrap() = "Nowhere".into();
    let body = call(&rw.url, &auth, &sid, "test_in_openmw", json!({})).await;
    let token = body.split(r#""confirm_token":""#).nth(1).and_then(|t| t.split('"').next()).expect("a token").to_string();
    let body = call(&rw.url, &auth, &sid, "test_in_openmw", json!({"confirm_token": token})).await;
    assert!(body.contains(r#""isError":true"#) && body.contains("running a test already"), "{body}");
    // Settings: a dry run (from and to, a token), nothing applied; the token applies exactly that.
    let ask_settings = |step: &str| asked.lock().unwrap().iter().filter(|(op, a)| op == "settings" && a["step"] == step).count();
    let changes = json!([{"key": "hour", "value": 9.5}, {"key": "ssao", "value": true}]);
    let body = call(&rw.url, &auth, &sid, "change_program_settings", json!({"changes": changes})).await;
    assert!(body.contains(r#""applied":false"#) && body.contains(r#""from":12.0"#) && body.contains(r#""to":9.5"#) && body.contains("confirm_token"), "{body}");
    assert_eq!(ask_settings("apply"), 0, "a dry run changes nothing");
    let token = body.split(r#""confirm_token":""#).nth(1).and_then(|t| t.split('"').next()).expect("a token").to_string();
    // Other changes, other token.
    let body = call(&rw.url, &auth, &sid, "change_program_settings", json!({"changes": [{"key": "hour", "value": 10}], "confirm_token": token})).await;
    assert!(body.contains(r#""isError":true"#) && body.contains("does not match"), "{body}");
    assert_eq!(ask_settings("apply"), 0);
    // The page's refusals reach the model whole: out of range, and a setting that is not settable.
    for bad in [json!([{"key": "hour", "value": 99}]), json!([{"key": "panel_left", "value": 1}])] {
        let body = call(&rw.url, &auth, &sid, "change_program_settings", json!({"changes": bad})).await;
        assert!(body.contains(r#""isError":true"#), "{bad}: {body}");
    }
    let body = call(&rw.url, &auth, &sid, "change_program_settings", json!({"changes": changes, "confirm_token": token})).await;
    assert!(body.contains(r#""applied":true"#) && body.contains(r#""now":[{"key":"hour","value":9.5}"#), "{body}");
    assert_eq!(ask_settings("apply"), 1);
    // The grass plugins are a list, one a line: longer than a word may be, up to a cap; other
    // settings keep the word's cap.
    let grass = (0..8).map(|i| format!("Grass Plugin Number {i}.esp")).collect::<Vec<_>>().join("\n");
    assert!(grass.len() > 100);
    let asked_plan = ask_settings("plan");
    let _ = call(&rw.url, &auth, &sid, "change_program_settings", json!({"changes": [{"key": "setup_groundcover", "value": grass}]})).await;
    assert_eq!(ask_settings("plan"), asked_plan + 1, "the list reaches the page to be checked");
    for bad in [json!([{"key": "setup_groundcover", "value": "x".repeat(4001)}]), json!([{"key": "setup_exclude", "value": grass}])] {
        let body = call(&rw.url, &auth, &sid, "change_program_settings", json!({"changes": bad})).await;
        assert!(body.contains(r#""isError":true"#) && body.contains("at most 100"), "{body}");
    }
    assert_eq!(ask_settings("plan"), asked_plan + 1);
    {
        let a = asked.lock().unwrap();
        let apply = a.iter().find(|(op, a)| op == "settings" && a["step"] == "apply").unwrap();
        assert_eq!(apply.1["changes"], json!([{"key": "hour", "value": 9.5}, {"key": "ssao", "value": true}]), "the planned values are what is applied");
    }
    rw.stop().await;

    // The server with no window: the window's tools refuse and say where the window's server is.
    let plain = host::start(host::config_from_fields(&fields(), None, None).unwrap(), 0, false, None).await.unwrap();
    let auth = format!("Bearer {}", plain.token);
    let sid = session(&plain.url, &auth).await;
    let body = call(&plain.url, &auth, &sid, "gui_state", json!({})).await;
    assert!(body.contains(r#""isError":true"#) && body.contains("Claude card"), "{body}");
    // verify_edits works there too, the sound and archive-date checks made from the setup.
    let body = call(&plain.url, &auth, &sid, "verify_edits", json!({})).await;
    assert!(body.contains(r#""program":{"sound":[]"#) && !body.contains("not available here") && !body.contains("were not made"), "{body}");
    for tool in ["test_setups", "program_settings", "gui_controls", "gui_capture"] {
        let body = call(&plain.url, &auth, &sid, tool, json!({})).await;
        assert!(body.contains(r#""isError":true"#) && body.contains("Claude card"), "{tool}: {body}");
    }
    // The Preview's read tools do not need the window: the engine answers from the setup (here an OpenMW one with no scripts).
    let body = call(&plain.url, &auth, &sid, "lua_scan", json!({})).await;
    assert!(!body.contains(r#""isError":true"#) && body.contains(r#""counts":{"scripts":0"#), "{body}");
    let body = call(&plain.url, &auth, &sid, "music", json!({})).await;
    assert!(!body.contains(r#""isError":true"#) && body.contains(r#""total":0"#), "{body}");
    plain.stop().await;
}

/// A PNG's first 24 bytes (its signature and the start of its header), all the server reads.
fn png_head(w: u32, h: u32) -> Vec<u8> {
    let mut p = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".to_vec();
    p.extend_from_slice(&w.to_be_bytes());
    p.extend_from_slice(&h.to_be_bytes());
    p.extend_from_slice(&[8, 6, 0, 0, 0]);
    p
}

fn b64(bytes: &[u8]) -> String {
    const A: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for c in bytes.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        for i in 0..4 {
            out.push(if i <= c.len() { A[(n >> (18 - 6 * i) & 63) as usize] as char } else { '=' });
        }
    }
    out
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn the_token_is_fresh_each_start_unless_the_person_keeps_it() {
    let dir = std::env::temp_dir().join(format!("wg_mcp_token_{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join(host::TOKEN_FILE);
    let start = |keep: bool| {
        let token = host::token_choice(&dir, keep).unwrap();
        async move { host::start_with_token(host::config_from_fields(&fields(), None, None).unwrap(), 0, false, None, token).await.unwrap() }
    };
    // Off (the default): a fresh token each start, and no file is written, ever.
    let (a, b) = (start(false).await, start(false).await);
    assert_ne!(a.token, b.token);
    assert!(!file.exists(), "nothing is saved while the option is off");
    a.stop().await;
    b.stop().await;
    // On: the first start makes the token and saves it; every later start has the same.
    let one = start(true).await;
    assert!(file.is_file());
    assert_eq!(std::fs::read_to_string(&file).unwrap().trim(), one.token);
    let auth = format!("Bearer {}", one.token);
    let sid = session(&one.url, &auth).await;
    assert!(call(&one.url, &auth, &sid, "list_load_order", json!({})).await.contains("result"), "the kept token works");
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        assert_eq!(std::fs::metadata(&file).unwrap().permissions().mode() & 0o777, 0o600, "readable by the person alone");
    }
    let kept = one.token.clone();
    one.stop().await;
    let two = start(true).await;
    assert_eq!(two.token, kept, "the same token after a restart");
    // A token that is not the kept one is refused.
    let (url, bad) = (two.url.clone(), "Bearer 0000000000000000000000000000000000000000000000000000000000000000".to_string());
    let status = off(move || send(&url, &[("Authorization", &bad), JSON, ACCEPT], &json!({"jsonrpc": "2.0", "id": 1, "method": "ping"}).to_string()).0).await;
    assert_eq!(status, 401);
    two.stop().await;
    // New token: replaces the file's, and the next start has it.
    let fresh = host::renew_token(&dir).unwrap();
    assert_ne!(fresh, kept);
    let three = start(true).await;
    assert_eq!(three.token, fresh);
    assert_eq!(std::fs::read_to_string(&file).unwrap().trim(), fresh);
    three.stop().await;
    // Turned off again: fresh tokens, and the saved one is left alone (the person deletes it).
    let four = start(false).await;
    assert_ne!(four.token, fresh);
    four.stop().await;
    // A file that is not a token is replaced, not served.
    std::fs::write(&file, "not a token").unwrap();
    let five = start(true).await;
    assert_eq!(five.token.len(), 64);
    assert_eq!(std::fs::read_to_string(&file).unwrap().trim(), five.token);
    five.stop().await;
    let bad = host::start_with_token(host::config_from_fields(&fields(), None, None).unwrap(), 0, false, None, Some("short".into())).await;
    assert!(bad.is_err());
    let _ = std::fs::remove_dir_all(&dir);
}
