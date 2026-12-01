//! Test in OpenMW: the patch pool written to a scratch plugin and the game started on it
//! (`wraithguard/patch/testrun.py`). Port step 4.1, slice 6b; the cases are
//! `tests/fixtures/buildjob_cases.json`.
//!
//! The pool is written as a plugin of its own in a scratch folder (nothing is spent), and
//! OpenMW is started with the player's own configuration and that folder and plugin added
//! last, past the main menu, in the cell the Editor shows. Only OpenMW's documented
//! command line is used: `--data` and `--content` add to what `openmw.cfg` gives,
//! `--skip-menu` goes straight into a new game, `--start <cell>` names the cell, and
//! `--script-run <file>` runs console commands once the game is up (`coe x y` for an
//! exterior known only by its grid). A test from a camera pose adds the player's place to
//! that script: `player->PositionCell x y z zrot "cell"` for an interior, `player->Position
//! x y z zrot` after the `coe` for an exterior (OpenMW's console takes the turn in degrees).

use std::io::BufRead;
use std::path::{Path, PathBuf};
use std::sync::LazyLock;

use regex::Regex;
use serde_json::{json, Map, Value};

use crate::pyval::str_of;
use crate::session::truthy;

/// The scratch plugin's name: never one a load order has.
pub const TEST_PLUGIN: &str = "Wraithguard Test.esp";
/// What a content file of a launch setup may be.
pub const PLUGIN_SUFFIXES: [&str; 4] = [".esp", ".esm", ".omwaddon", ".omwgame"];
/// Where the OpenMW chosen and the launch setups are kept, in the app's folder.
pub const SETTINGS_FILE: &str = "openmw_test.json";

static GRID: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^\(?\s*(-?\d+)\s*,\s*(-?\d+)\s*\)?$").expect("a pattern"));
static GRID_AT_END: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\((-?\d+)\s*,\s*(-?\d+)\)\s*$").expect("a pattern"));

/// The folder the test plugin is written to (made when missing).
pub fn scratch_dir() -> PathBuf {
    // Not a fixed name in the shared temp directory: this folder is handed to OpenMW as a data
    // folder, so one another user made and filled would be loaded (security audit 2026-11-20, F3).
    ordercore::privdir::private_dir("wraithguard-test")
}

/// What is kept for testing, from `file`: `{exe?, setups: {name: setup}, use}` (anything
/// else the file holds kept too). A file that is not there or does not read: none.
pub fn load_settings(file: &Path) -> Value {
    let got: Option<Value> = std::fs::read_to_string(file).ok().and_then(|t| serde_json::from_str(&t).ok());
    let Some(Value::Object(mut got)) = got else { return json!({"setups": {}, "use": ""}) };
    let setups = match got.get("setups") {
        Some(Value::Object(s)) => Value::Object(s.clone()),
        _ => json!({}),
    };
    let wanted = got.get("use").and_then(Value::as_str).unwrap_or("").to_string();
    let used = if setups.get(&wanted).is_some() { wanted } else { String::new() };
    got.insert("setups".into(), setups);
    got.insert("use".into(), json!(used));
    Value::Object(got)
}

/// The settings kept in `file` (quietly not, in a read-only app folder: asked again
/// next time).
pub fn save_settings(file: &Path, settings: &Value) {
    let mut out = Vec::new();
    let mut ser = serde_json::Serializer::with_formatter(&mut out, serde_json::ser::PrettyFormatter::with_indent(b" "));
    if serde::Serialize::serialize(settings, &mut ser).is_ok() {
        let _ = std::fs::write(file, out);
    }
}

/// A launch setup as given, checked: `{content: [plugin names], script}`, the content
/// files' names trimmed and the empty ones left out.
pub fn clean_setup(raw: &Value) -> Result<Value, String> {
    let Value::Object(raw) = raw else { return Err("a launch setup is an object".into()) };
    // Python iterates what it is given: a list's items, a text's letters, a dict's keys.
    let items: Vec<String> = match raw.get("content") {
        Some(v) if !truthy(v) => Vec::new(),
        None => Vec::new(),
        Some(Value::Array(a)) => a.iter().map(str_of).collect(),
        Some(Value::String(s)) => s.chars().map(String::from).collect(),
        Some(Value::Object(m)) => m.keys().cloned().collect(),
        Some(other) => return Err(format!("'{}' object is not iterable", crate::pyval::type_name(other))),
    };
    let content: Vec<String> = items.iter().map(|c| c.trim().to_string()).filter(|c| !c.is_empty()).collect();
    for name in &content {
        let p = Path::new(name);
        let own = p.file_name().map(|n| n.to_string_lossy() == *name).unwrap_or(false);
        let suffix = suffix_of(p);
        if !own || !PLUGIN_SUFFIXES.contains(&suffix.as_str()) {
            return Err(format!("{name} is not a plugin's name (a .esp, .esm or .omwaddon)"));
        }
    }
    let script = raw.get("script").and_then(Value::as_str).unwrap_or("");
    Ok(json!({"content": content, "script": script}))
}

/// A path's suffix as Python's `PurePath.suffix` gives it, lower-cased: `""` for none (a
/// name starting with its only dot has none, nor does one ending in a dot).
pub fn suffix_of(p: &Path) -> String {
    match p.extension() {
        Some(e) if !e.is_empty() => format!(".{}", e.to_string_lossy().to_lowercase()),
        _ => String::new(),
    }
}

/// The OpenMW executable chosen before (`settings`'s `exe`), when it is still there.
pub fn remembered_exe(file: &Path) -> Option<PathBuf> {
    let raw = load_settings(file).get("exe").and_then(Value::as_str).filter(|s| !s.is_empty()).map(PathBuf::from)?;
    (raw.is_file() && is_openmw(&raw)).then_some(raw)
}

/// Whether a path names OpenMW's executable: `openmw` (`openmw.exe` on Windows), in any case.
/// Only such a file is started, whether the page gave the path or the settings file kept it
/// (security audit F5, F8): a settings file, or a page, naming another program does not run it.
pub fn is_openmw(p: &Path) -> bool {
    let name = p.file_name().map(|n| n.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
    if cfg!(windows) { name == "openmw.exe" } else { name == "openmw" || name == "openmw.exe" }
}

/// The OpenMW executable chosen, kept for the next test.
pub fn remember_exe(file: &Path, exe: &Path) {
    let mut settings = load_settings(file);
    settings["exe"] = json!(exe.to_string_lossy());
    save_settings(file, &settings);
}

fn exe_name() -> &'static str {
    if cfg!(windows) { "openmw.exe" } else { "openmw" }
}

/// `openmw` on the PATH, as Python's `shutil.which` finds it (on Windows, with each of
/// `PATHEXT`'s endings).
fn on_path() -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    let ends: Vec<String> = if cfg!(windows) {
        std::env::var("PATHEXT").unwrap_or_else(|_| ".COM;.EXE;.BAT;.CMD".into()).split(';').filter(|e| !e.is_empty()).map(str::to_string).collect()
    } else {
        vec![String::new()]
    };
    for dir in std::env::split_paths(&path) {
        for end in &ends {
            let found = dir.join(format!("openmw{end}"));
            if found.is_file() {
                return Some(found);
            }
        }
    }
    None
}

/// The OpenMW executable to start: `given` (the executable, or the folder holding it;
/// made the remembered one), else the remembered one, else `openmw` on the PATH, else the
/// usual install folders. `None` when none is found.
pub fn find_openmw(given: Option<&str>, settings: &Path) -> Option<PathBuf> {
    if let Some(given) = given.filter(|g| !g.is_empty()) {
        let mut path = PathBuf::from(given.trim().trim_matches('"'));
        if path.is_dir() {
            path = path.join(exe_name());
        }
        if path.is_file() && is_openmw(&path) {
            remember_exe(settings, &path);
            return Some(path);
        }
        return None;
    }
    if let Some(found) = remembered_exe(settings) {
        return Some(found);
    }
    if let Some(found) = on_path() {
        return Some(found);
    }
    let mut places: Vec<PathBuf> = Vec::new();
    if cfg!(windows) {
        for var in ["PROGRAMFILES", "PROGRAMFILES(X86)"] {
            let Some(root) = std::env::var_os(var) else { continue };
            let mut found: Vec<PathBuf> = std::fs::read_dir(&root)
                .into_iter()
                .flatten()
                .flatten()
                .filter(|e| e.file_name().to_string_lossy().starts_with("OpenMW"))
                .map(|e| e.path().join("openmw.exe"))
                .filter(|p| p.exists())
                .collect();
            found.sort();
            found.reverse();
            places.extend(found);
        }
    } else if cfg!(target_os = "macos") {
        places.push("/Applications/OpenMW.app/Contents/MacOS/openmw".into());
    } else {
        places.extend(["/usr/games/openmw".into(), "/usr/local/bin/openmw".into()]);
    }
    places.into_iter().find(|p| p.is_file())
}

/// Where the player is put at the start (the Editor's "Test from the camera"): a world
/// position and the turn about Z, in radians as the page keeps rotations (`None`: as the
/// game starts it).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Pose {
    pub pos: [f64; 3],
    pub rot: Option<f64>,
}

/// The pose a request names: `position {x, y, z}` (or `[x, y, z]`) and `rotation`, a number (the
/// turn about Z, in radians) or `[x, y, z]` (its third). `None` without a position; an error
/// for a position or turn that is not finite numbers.
pub fn pose_of(req: &Value) -> Result<Option<Pose>, String> {
    let num = |v: Option<&Value>, what: &str| -> Result<f64, String> {
        v.and_then(Value::as_f64).filter(|n| n.is_finite()).ok_or_else(|| format!("{what} must be a number"))
    };
    let Some(p) = req.get("position").filter(|v| !v.is_null()) else { return Ok(None) };
    let pos = match p {
        Value::Array(a) if a.len() == 3 => [num(a.first(), "position x")?, num(a.get(1), "position y")?, num(a.get(2), "position z")?],
        Value::Object(_) => [num(p.get("x"), "position x")?, num(p.get("y"), "position y")?, num(p.get("z"), "position z")?],
        _ => return Err("position must be {x, y, z}".into()),
    };
    let rot = match req.get("rotation").filter(|v| !v.is_null()) {
        None => None,
        Some(Value::Array(a)) if a.len() == 3 => Some(num(a.get(2), "rotation z")?),
        Some(v) => Some(num(Some(v), "rotation")?),
    };
    Ok(Some(Pose { pos, rot }))
}

/// A number for a console command: up to two decimals, no trailing zeros, never `-0`.
fn console_num(n: f64) -> String {
    let t = format!("{n:.2}");
    let t = t.trim_end_matches('0').trim_end_matches('.');
    if t == "-0" || t.is_empty() { "0".into() } else { t.to_string() }
}

/// The console line that puts the player at `pose`: in the interior `cell` (`PositionCell`) or,
/// with no interior, where the exterior is (`Position`, after the `coe`).
fn pose_line(pose: &Pose, interior: Option<&str>) -> String {
    let deg = pose.rot.map(|r| r.to_degrees().rem_euclid(360.0)).unwrap_or(0.0);
    let at = format!("{} {} {} {}", console_num(pose.pos[0]), console_num(pose.pos[1]), console_num(pose.pos[2]), console_num(deg));
    match interior {
        Some(cell) => format!("player->PositionCell {at} \"{}\"\n", cell.replace('"', "")),
        None => format!("player->Position {at}\n"),
    }
}

/// A grid number as Python's `int()` reads it (leading zeros and a sign).
fn int_text(s: &str) -> String {
    match s.parse::<i128>() {
        Ok(n) => n.to_string(),
        Err(_) => s.to_string(),
    }
}

/// OpenMW's command line for a test (`argv`) and the console commands it runs at start
/// (the text of a `--script-run` file, or `None`). `cell`: an interior's name, `(x, y)`
/// for an exterior (or a name with it, `Balmora (-3, -2)`), or `None` for the game's own
/// start; a launch setup's content files load before the test plugin, and its script
/// runs after the move to the cell. With a `pose` the player is put there by the first lines of
/// the script: an interior by `PositionCell` (the cell named), an exterior by `Position` after the
/// `coe` (the grid is the cell's, else the one the position is in, 8192 units a cell).
pub fn launch_args(exe: &Path, plugin: &Path, cell: Option<&str>, setup: Option<&Value>, pose: Option<&Pose>) -> (Vec<String>, Option<String>) {
    let parent = plugin.parent().map(|p| p.to_string_lossy().to_string()).filter(|p| !p.is_empty()).unwrap_or_else(|| ".".into());
    let mut argv = vec![exe.to_string_lossy().to_string(), "--data".into(), parent];
    for name in setup.and_then(|s| s.get("content")).and_then(Value::as_array).into_iter().flatten() {
        argv.extend(["--content".into(), str_of(name)]);
    }
    let own_name = plugin.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    argv.extend(["--content".into(), own_name, "--skip-menu".into()]);
    let mut script: Option<String> = None;
    let name = cell.unwrap_or("").trim();
    let grid = GRID.captures(name).or_else(|| GRID_AT_END.captures(name));
    if let Some(g) = grid {
        script = Some(format!("coe {} {}\n", int_text(&g[1]), int_text(&g[2])));
        if let Some(p) = pose {
            script = Some(format!("{}{}", script.unwrap_or_default(), pose_line(p, None)));
        }
    } else if !name.is_empty() {
        argv.extend(["--start".into(), name.to_string()]);
        if let Some(p) = pose {
            script = Some(pose_line(p, Some(name)));
        }
    } else if let Some(p) = pose {
        let cell_of = |v: f64| ((v / 8192.0).floor() as i64).to_string();
        script = Some(format!("coe {} {}\n{}", cell_of(p.pos[0]), cell_of(p.pos[1]), pose_line(p, None)));
    }
    let own = setup.and_then(|s| s.get("script")).filter(|v| truthy(v)).map(str_of).unwrap_or_default();
    let own = own.trim();
    if !own.is_empty() {
        script = Some(format!("{}{own}\n", script.unwrap_or_default()));
    }
    (argv, script)
}

/// The command line as the report shows it (`$ ` and each word, quoted when it has a
/// space).
pub fn shown(argv: &[String]) -> String {
    let words: Vec<String> = argv.iter().map(|a| if a.contains(' ') { format!("\"{a}\"") } else { a.clone() }).collect();
    format!("$ {}", words.join(" "))
}

/// OpenMW started on `argv` in its own folder, each line it prints (as text, a bad byte
/// replaced) given to `say`: its process id at the start (`started`), and how it ended.
pub fn run_game(argv: &[String], cwd: &Path, started: &mut dyn FnMut(u32), say: &mut dyn FnMut(String)) -> std::io::Result<i32> {
    let mut child = std::process::Command::new(&argv[0])
        .args(&argv[1..])
        .current_dir(cwd)
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .stdin(std::process::Stdio::null())
        .spawn()?;
    started(child.id());
    // The game's two streams as one, as Python's `stderr=STDOUT` reads them.
    let (tx, rx) = std::sync::mpsc::channel::<String>();
    let mut readers = Vec::new();
    let streams: Vec<Box<dyn std::io::Read + Send>> =
        [child.stdout.take().map(|s| Box::new(s) as Box<dyn std::io::Read + Send>), child.stderr.take().map(|s| Box::new(s) as Box<dyn std::io::Read + Send>)]
            .into_iter()
            .flatten()
            .collect();
    for stream in streams {
        let tx = tx.clone();
        readers.push(std::thread::spawn(move || {
            let mut r = std::io::BufReader::new(stream);
            let mut buf = Vec::new();
            loop {
                buf.clear();
                match r.read_until(b'\n', &mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(_) => {
                        let line = String::from_utf8_lossy(&buf);
                        let line = line.strip_suffix('\n').unwrap_or(&line);
                        let line = line.strip_suffix('\r').unwrap_or(line);
                        if tx.send(line.to_string()).is_err() {
                            break;
                        }
                    }
                }
            }
        }));
    }
    drop(tx);
    for line in rx {
        say(line);
    }
    for r in readers {
        let _ = r.join();
    }
    let status = child.wait()?;
    Ok(status.code().unwrap_or(-1))
}

/// The settings' launch setups, as `editTestSetups` answers: `{setups, use}`.
pub fn setups_answer(settings: &Value) -> Value {
    let mut out = Map::new();
    out.insert("setups".into(), settings.get("setups").cloned().unwrap_or_else(|| json!({})));
    out.insert("use".into(), settings.get("use").cloned().unwrap_or_else(|| json!("")));
    Value::Object(out)
}

#[cfg(test)]
mod tests {
    /// Only OpenMW is started (security audit F5, F8): a path the page gives, or the one the
    /// settings file keeps, that names another program is not run.
    #[test]
    fn only_openmw_is_started() {
        let d = std::env::temp_dir().join(format!("wg-testrun-only-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let ok = d.join(if cfg!(windows) { "openmw.exe" } else { "openmw" });
        let bad = d.join(if cfg!(windows) { "cmd.exe" } else { "sh" });
        std::fs::write(&ok, b"").unwrap();
        std::fs::write(&bad, b"").unwrap();
        let settings = d.join("settings.json");
        assert!(super::is_openmw(&ok) && !super::is_openmw(&bad));
        assert_eq!(super::find_openmw(Some(&bad.to_string_lossy()), &settings), None);
        assert_eq!(super::find_openmw(Some(&d.to_string_lossy()), &settings).as_deref(), Some(ok.as_path()));
        // A settings file edited to name another program: not taken.
        super::remember_exe(&settings, &bad);
        assert_eq!(super::remembered_exe(&settings), None);
        let _ = std::fs::remove_dir_all(&d);
    }

    use super::*;

    #[test]
    fn a_camera_pose_is_a_startup_script() {
        let (exe, plugin) = (Path::new("/g/openmw"), Path::new("/s/Wraithguard Test.esp"));
        let pose = pose_of(&json!({"position": {"x": 100.5, "y": -20, "z": 64.126}, "rotation": std::f64::consts::FRAC_PI_2})).unwrap();
        assert_eq!(pose, Some(Pose { pos: [100.5, -20.0, 64.126], rot: Some(std::f64::consts::FRAC_PI_2) }));
        // An interior: started in it, then moved by PositionCell (the turn in degrees).
        let (argv, script) = launch_args(exe, plugin, Some("Balmora, Caius Cosades' House"), None, pose.as_ref());
        assert!(argv.windows(2).any(|w| w == ["--start", "Balmora, Caius Cosades' House"]));
        assert_eq!(script.as_deref(), Some("player->PositionCell 100.5 -20 64.13 90 \"Balmora, Caius Cosades' House\"\n"));
        // An exterior: the coe, then Position.
        let (argv, script) = launch_args(exe, plugin, Some("Balmora (-3, -2)"), None, pose.as_ref());
        assert!(!argv.contains(&"--start".to_string()));
        assert_eq!(script.as_deref(), Some("coe -3 -2\nplayer->Position 100.5 -20 64.13 90\n"));
        // No cell: the grid the position is in; a setup's own script comes last.
        let far = pose_of(&json!({"position": [-8193, 16384, 0], "rotation": -std::f64::consts::FRAC_PI_2})).unwrap();
        let setup = json!({"content": [], "script": "tgm"});
        let (_, script) = launch_args(exe, plugin, None, Some(&setup), far.as_ref());
        assert_eq!(script.as_deref(), Some("coe -2 2\nplayer->Position -8193 16384 0 270\ntgm\n"));
        // No pose: as before. A position that is not numbers is an error; none is no pose.
        assert_eq!(launch_args(exe, plugin, Some("(1, 2)"), None, None).1.as_deref(), Some("coe 1 2\n"));
        assert!(pose_of(&json!({"position": {"x": 1, "y": "a", "z": 2}})).is_err());
        assert_eq!(pose_of(&json!({"cell": "x"})).unwrap(), None);
    }

    #[test]
    fn openmw_given_as_its_folder_is_found_and_remembered() {
        let dir = std::env::temp_dir().join(format!("wg-testrun-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let settings = dir.join(SETTINGS_FILE);
        let exe = dir.join(exe_name());
        std::fs::write(&exe, b"").unwrap();
        assert_eq!(find_openmw(Some(&dir.to_string_lossy()), &settings), Some(exe.clone()));
        assert_eq!(load_settings(&settings)["exe"], json!(exe.to_string_lossy()));
        assert_eq!(find_openmw(None, &settings), Some(exe.clone()));
        assert_eq!(find_openmw(Some(&dir.join("nope").to_string_lossy()), &settings), None);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[cfg(unix)]
    #[test]
    fn the_games_lines_are_heard_and_its_end() {
        let argv: Vec<String> = ["sh", "-c", "echo one; echo two >&2; printf 'three\\r\\n'; exit 3"].iter().map(|s| s.to_string()).collect();
        let mut lines = Vec::new();
        let mut pid = 0;
        let code = run_game(&argv, Path::new("/"), &mut |p| pid = p, &mut |l| lines.push(l)).unwrap();
        lines.sort();
        assert_eq!((code, lines, pid > 0), (3, vec!["one".to_string(), "three".into(), "two".into()], true));
    }
}
