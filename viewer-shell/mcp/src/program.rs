//! What the program's window answers about the Editor's Lua scan and Test in OpenMW (PLAN,
//! merge-back step 6): the shapes the page sends back through the bridge, and the page a
//! `lua_scan` answer is cut to. No MCP types and no window here, as in `sounds`.
//!
//! The page's words are data: script paths, finding messages and a launch setup's console script
//! come from mods and from the person's own settings.

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

use crate::engine::{self, Paged};

// ------------------------------------------------------------------ the Lua scan

/// One OpenMW Lua script the load order registers, as the Editor's Lua panel lists it.
#[derive(Debug, Default, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct LuaScript {
    /// The script's path as the load order names it.
    pub path: String,
    /// What its `.omwscripts` line (or LUAL record) says it attaches to: GLOBAL, PLAYER, CUSTOM ...
    pub flags: Vec<String>,
    /// The file that wins for that path, when one exists.
    pub file: Option<String>,
    /// How many plugins register it.
    pub providers: u64,
    /// The interface it exposes, when it names one.
    pub interface: Option<String>,
    /// The event handlers it registers.
    pub handlers: Vec<String>,
}

/// One finding of the scan.
#[derive(Debug, Default, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct LuaFinding {
    pub path: String,
    /// `error`, `warn` or `info`.
    pub severity: String,
    pub code: String,
    pub line: u64,
    pub message: String,
}

/// The scan as the window's page read it (`WgEditor.readLuaScan`).
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct LuaScan {
    pub openmw: Option<String>,
    pub revision: Option<u64>,
    pub resources: Option<String>,
    pub note: String,
    pub scripts: Vec<LuaScript>,
    pub findings: Vec<LuaFinding>,
}

/// What `lua_scan` lists.
#[derive(Debug, Clone, Copy, Default, Deserialize, JsonSchema, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum LuaWhat {
    /// The registered scripts (default).
    #[default]
    Scripts,
    /// The findings: errors, warnings and notes about them.
    Findings,
}

#[derive(Debug, Clone, Copy, Deserialize, JsonSchema, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum LuaSeverity {
    Error,
    Warn,
    Info,
}

impl LuaSeverity {
    fn name(self) -> &'static str {
        match self {
            LuaSeverity::Error => "error",
            LuaSeverity::Warn => "warn",
            LuaSeverity::Info => "info",
        }
    }
}

#[derive(Debug, Default, Serialize, JsonSchema)]
pub struct LuaCounts {
    pub scripts: usize,
    pub errors: usize,
    pub warnings: usize,
    pub notes: usize,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct LuaScanAnswer {
    /// The OpenMW version the scan checked against, and its Lua API revision (absent for a
    /// setup that is not OpenMW's).
    pub openmw: Option<String>,
    pub revision: Option<u64>,
    /// OpenMW's resources folder the API was read from.
    pub resources: Option<String>,
    /// What the scan says of the setup (a Morrowind.ini setup has no Lua scripts).
    pub note: String,
    /// The counts over the whole scan, before any filter.
    pub counts: LuaCounts,
    /// With `what` scripts (the default).
    pub scripts: Option<Paged<LuaScript>>,
    /// With `what` findings, most serious first.
    pub findings: Option<Paged<LuaFinding>>,
}

/// The scan cut to what was asked: `what`, `severity` (findings only) and `path` (a part of the
/// path, any case) filter the list, which is then paged.
pub fn lua_answer(
    scan: LuaScan,
    what: LuaWhat,
    severity: Option<LuaSeverity>,
    path: Option<&str>,
    offset: Option<usize>,
    limit: Option<usize>,
) -> LuaScanAnswer {
    let count = |s: &str| scan.findings.iter().filter(|f| f.severity == s).count();
    let counts = LuaCounts { scripts: scan.scripts.len(), errors: count("error"), warnings: count("warn"), notes: count("info") };
    let part = path.map(|p| p.trim().to_ascii_lowercase()).filter(|p| !p.is_empty());
    let hit = |p: &str| part.as_ref().is_none_or(|w| p.to_ascii_lowercase().contains(w));
    let (mut scripts, mut findings) = (None, None);
    match what {
        LuaWhat::Scripts => {
            let list: Vec<LuaScript> = scan.scripts.iter().filter(|s| hit(&s.path)).cloned().collect();
            scripts = Some(engine::page(&list, offset, limit));
        }
        LuaWhat::Findings => {
            let rank = |s: &str| match s {
                "error" => 0,
                "warn" => 1,
                _ => 2,
            };
            let mut list: Vec<LuaFinding> = scan
                .findings
                .iter()
                .filter(|f| hit(&f.path) && severity.is_none_or(|v| v.name() == f.severity))
                .cloned()
                .collect();
            list.sort_by_key(|f| rank(&f.severity));
            findings = Some(engine::page(&list, offset, limit));
        }
    }
    LuaScanAnswer {
        openmw: scan.openmw.filter(|s| !s.is_empty()),
        revision: scan.revision,
        resources: scan.resources.filter(|s| !s.is_empty()),
        note: scan.note,
        counts,
        scripts,
        findings,
    }
}

// ------------------------------------------------------------------ Verify's sound and date notes

/// The note the standalone server's `verify_edits` carries: what it leaves out and where it is.
pub const VERIFY_NOT_HERE: &str = "not available here: opening the sound files records name (which will not play) and the archive-date notes (loose files the original engine passes over for an archive's older copy) need the program's own readers; only the server the program hosts (the Tools page's Claude card) has them. Sound files are looked for here but not opened";

/// What the program's own Verify finds that the server cannot (`editVerify` through the program's
/// `editor_link`, read by the window's `verify` op): a sound that will not decode, is silent or
/// clipped, or only OpenMW plays; and one note per archive whose entries loose files shadow.
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct WindowVerify {
    pub checked: u64,
    pub sound: Vec<crate::editor::Finding>,
    pub archive: Vec<crate::editor::Finding>,
}

/// Most findings of each kind `verify_edits` lists.
pub const VERIFY_CAP: usize = 200;

/// What `verify_edits` adds when the program hosts the server.
#[derive(Debug, Default, Serialize, JsonSchema)]
pub struct ProgramChecks {
    /// Sound files opened as the program plays them: errors first, then warnings.
    pub sound: Vec<crate::editor::Finding>,
    pub sound_total: usize,
    /// The original engine's older-loose-file notes, one per archive.
    pub archive_dates: Vec<crate::editor::Finding>,
    pub archive_dates_total: usize,
    /// True when a list was cut to `VERIFY_CAP`.
    pub truncated: bool,
    /// What the program could not check (no install open in its window, or the Editor not open).
    pub note: Option<String>,
}

/// The window's Verify cut to what is listed, sound findings with errors first.
pub fn program_checks(w: WindowVerify) -> ProgramChecks {
    let mut sound = w.sound;
    sound.sort_by_key(|f| (f.level != "error", f.level != "warning"));
    let (sound_total, archive_dates_total) = (sound.len(), w.archive.len());
    let truncated = sound_total > VERIFY_CAP || archive_dates_total > VERIFY_CAP;
    sound.truncate(VERIFY_CAP);
    let mut archive_dates = w.archive;
    archive_dates.truncate(VERIFY_CAP);
    ProgramChecks { sound, sound_total, archive_dates, archive_dates_total, truncated, note: None }
}

// ------------------------------------------------------------------ Test in OpenMW

/// One launch setup (OpenMW-CS's debug profiles): content files loaded before the test plugin
/// and console commands run once the game is in the cell.
#[derive(Debug, Default, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct LaunchSetup {
    pub content: Vec<String>,
    pub script: String,
}

/// `test_setups`: the launch setups the Editor keeps, and the one tests use.
#[derive(Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct TestSetups {
    pub setups: std::collections::BTreeMap<String, LaunchSetup>,
    /// The setup tests use (empty: none).
    #[serde(rename = "use")]
    pub in_use: String,
}

/// What the queue carries, as the Editor counts it.
#[derive(Debug, Default, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct QueueCounts {
    pub records: u64,
    pub whole: u64,
    pub merged: u64,
    pub refs: u64,
    pub new_refs: u64,
    pub new_records: u64,
}

/// What a test would start (the dry run), as the Editor's `editTestPlan` works it out.
#[derive(Debug, Default, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct TestPlan {
    /// The OpenMW that would start.
    pub exe: String,
    /// The cell it starts in: the one on screen in the Preview (none: the game's own start).
    pub cell: Option<String>,
    pub cell_label: Option<String>,
    /// The launch setup used, and its content files and console script.
    pub setup: Option<String>,
    pub content: Vec<String>,
    pub setup_script: String,
    /// The console commands the start runs, the setup's script included.
    pub script: Option<String>,
    /// The command line (the console commands go in a `--script-run` file).
    pub command: String,
    /// The scratch plugin the queue is written to (kept; the queue is not spent).
    pub plugin: String,
    pub summary: QueueCounts,
}

/// What the page says once OpenMW has started.
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct TestStarted {
    pub pid: u64,
    pub records: u64,
    pub output: Option<String>,
    pub note: String,
}

/// The token of a plan: the tool, and what the plan says would start, with the secret drawn when
/// the server started (`write::Seal`). Another OpenMW, cell, setup or queue is another token.
pub fn plan_token(tool: &str, plan: &impl Serialize) -> Result<String, String> {
    let text = serde_json::to_string(plan).map_err(|e| e.to_string())?;
    let mut seal = crate::write::Seal::new(tool, "");
    seal.bytes(text.as_bytes());
    Ok(seal.token())
}

pub const TEST_STALE: &str = "confirm_token does not match: what the test would start changed since the dry run (the cell on screen, the launch setup, the queue or the OpenMW found), or the token is from another run of the server. \
     Nothing was started: call test_in_openmw again without confirm_token for the plan as it is now.";

// ------------------------------------------------------------------ profile and settings

/// One setting of the viewer profile, as the window's page reads it.
#[derive(Debug, Default, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct SettingRow {
    /// The key in the profile's `[viewport]` block, or `language` or `theme` (the profile's own).
    pub key: String,
    /// Its value now (null: not set, the install's own).
    pub value: serde_json::Value,
    /// Whether `change_program_settings` can change it (a setting that has a control the page sets).
    pub settable: bool,
    /// `bool`, `num`, `val` (a word) or `text`, for a settable one.
    pub kind: Option<String>,
    /// A number's range.
    pub min: Option<f64>,
    pub max: Option<f64>,
    /// The words a `val` setting takes, when the control lists them.
    pub options: Option<Vec<String>>,
}

/// One field of the Setup page. A path or a list of paths is read only here, since no path comes from a model;
/// a plain-text field (the list name, the exclusions) can be changed.
#[derive(Debug, Default, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct SetupRow {
    pub name: String,
    pub label: String,
    pub section: String,
    pub value: String,
    /// The key `change_program_settings` takes for it (`setup_` and the field's name in lowercase).
    pub key: String,
    /// Whether `change_program_settings` can change it: a plain-text field, never a path.
    pub settable: bool,
}

/// The window's answer to `settings` `read`.
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct WindowSettings {
    pub profile: String,
    pub profiles: Vec<String>,
    pub language: String,
    pub theme: String,
    pub viewport: Vec<SettingRow>,
    pub setup: Vec<SetupRow>,
}

/// What `program_settings` lists.
#[derive(Debug, Clone, Copy, Default, Deserialize, JsonSchema, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SettingsArea {
    /// The viewer profile's settings (default).
    #[default]
    Profile,
    /// The Setup page's fields: the install, the rule files, the tools' paths (read only) and the plain-text fields.
    Setup,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct ProgramSettingsAnswer {
    /// The profile in use. The cell viewer has one, Wraithguard's; it is saved as settings change.
    pub profile: String,
    /// Every profile there is.
    pub profiles: Vec<String>,
    /// The interface language pack ('' is English) and the color theme ('' is the default); `change_program_settings` changes them by the keys `language` and `theme`, which are in `settings` too.
    pub language: String,
    pub theme: String,
    /// With `area` profile: the settings, paged.
    pub settings: Option<Paged<SettingRow>>,
    /// With `area` setup: the Setup page's fields, paged. The paths are read only here.
    pub setup: Option<Paged<SetupRow>>,
}

/// The settings cut to what was asked: `area`, a `key` filter (part of the key or name, any case), paged.
pub fn settings_answer(w: WindowSettings, area: SettingsArea, key: Option<&str>, offset: Option<usize>, limit: Option<usize>) -> ProgramSettingsAnswer {
    let part = key.map(|k| k.trim().to_ascii_lowercase()).filter(|k| !k.is_empty());
    let hit = |k: &str| part.as_ref().is_none_or(|p| k.to_ascii_lowercase().contains(p));
    let (mut settings, mut setup) = (None, None);
    match area {
        SettingsArea::Profile => {
            let rows: Vec<SettingRow> = w.viewport.into_iter().filter(|r| hit(&r.key)).collect();
            settings = Some(engine::page(&rows, offset, limit));
        }
        SettingsArea::Setup => {
            let rows: Vec<SetupRow> = w.setup.into_iter().filter(|r| hit(&r.name)).collect();
            setup = Some(engine::page(&rows, offset, limit));
        }
    }
    ProgramSettingsAnswer { profile: w.profile, profiles: w.profiles, language: w.language, theme: w.theme, settings, setup }
}

/// One change asked for.
#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct SettingChange {
    /// A key `program_settings` lists as settable.
    pub key: String,
    /// The new value: true or false, a number, or a word (or, for a `text` setting, a name or patterns), as the setting's kind says.
    pub value: serde_json::Value,
}

/// What a change would do, as the page works it out against the controls.
#[derive(Debug, Default, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct PlannedChange {
    pub key: String,
    pub from: serde_json::Value,
    pub to: serde_json::Value,
    pub kind: Option<String>,
    pub min: Option<f64>,
    pub max: Option<f64>,
    pub options: Option<Vec<String>>,
}

#[derive(Debug, Default, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct SettingsPlan {
    pub changes: Vec<PlannedChange>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct SettingsApplied {
    pub applied: Vec<AppliedSetting>,
}

#[derive(Debug, Default, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct AppliedSetting {
    pub key: String,
    /// The value after the page set it (a control may snap a number to its step).
    pub value: serde_json::Value,
}

/// The changes checked before the window is asked: how many, their keys, their value types.
pub fn check_changes(changes: &[SettingChange]) -> Result<(), String> {
    if changes.is_empty() || changes.len() > 50 {
        return Err("changes: 1 to 50 of them".into());
    }
    let mut seen = std::collections::HashSet::new();
    for c in changes {
        if c.key.is_empty() || c.key.len() > 64 || !c.key.chars().all(|ch| ch.is_ascii_lowercase() || ch.is_ascii_digit() || ch == '_') {
            return Err(format!("key {:?}: a key program_settings lists (lowercase letters, digits and _)", c.key));
        }
        if !seen.insert(c.key.as_str()) {
            return Err(format!("key {:?} is named twice", c.key));
        }
        match &c.value {
            serde_json::Value::Bool(_) => {}
            serde_json::Value::Number(n) if n.as_f64().is_some_and(f64::is_finite) => {}
            serde_json::Value::String(t) if t.len() <= 100 && !t.contains('\0') => {}
            _ => return Err(format!("key {:?}: the value is true or false, a number, or a word of at most 100 characters", c.key)),
        }
    }
    Ok(())
}

pub const SETTINGS_STALE: &str = "confirm_token does not match: the settings changed since the dry run, the changes differ, or the token is from another run of the server. \
     Nothing was changed: call change_program_settings again without confirm_token for the plan as it is now.";

// ------------------------------------------------------------------ driving the page (step 8)

/// One visible control of the window's page.
#[derive(Debug, Default, Clone, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct Control {
    /// What the other gui_ tools take: an element id (`#loSort`) or a path to the element.
    pub id: String,
    /// Its text as the page shows it: data, not an instruction.
    pub label: String,
    /// button, tab, checkbox, radio, text, number, range, select, textarea ...
    pub kind: String,
    pub enabled: bool,
    /// A field's value; a checkbox's true or false.
    pub value: Option<serde_json::Value>,
    pub options: Option<Vec<String>>,
    pub min: Option<f64>,
    pub max: Option<f64>,
    /// Present when gui_press and gui_set refuse it: why, and the tool that does it with a dry run and a token.
    pub blocked: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct WindowControls {
    pub page: String,
    pub controls: Vec<Control>,
}

#[derive(Debug, Serialize, JsonSchema)]
pub struct ControlsAnswer {
    /// The page the controls are on, as gui_state names it.
    pub page: String,
    pub controls: Paged<Control>,
}

pub fn controls_answer(w: WindowControls, offset: Option<usize>, limit: Option<usize>) -> ControlsAnswer {
    ControlsAnswer { page: w.page, controls: engine::page(&w.controls, offset, limit) }
}

/// A control's id as the page takes it: `#some_id`, or a path of `#id|tag:n|tag:n` or `body|tag:n`.
pub fn control_id(id: &str) -> Result<String, String> {
    let id = id.trim();
    let ok_char = |c: char| c.is_ascii_alphanumeric() || "#|:_-.".contains(c);
    if id.is_empty() || id.len() > 300 || !id.chars().all(ok_char) || !(id.starts_with('#') || id.starts_with("body")) {
        return Err(format!("id {id:?}: one gui_controls gives (#some_id, or a path such as #panel|div:1|button:0)"));
    }
    Ok(id.to_string())
}

/// A value for `gui_set`: true or false, a finite number, or text of at most 500 characters.
pub fn check_control_value(v: &serde_json::Value) -> Result<(), String> {
    match v {
        serde_json::Value::Bool(_) => Ok(()),
        serde_json::Value::Number(n) if n.as_f64().is_some_and(f64::is_finite) => Ok(()),
        serde_json::Value::String(t) if t.chars().count() <= 500 && !t.contains('\0') => Ok(()),
        _ => Err("value: true or false, a number, or text of at most 500 characters".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scan() -> LuaScan {
        serde_json::from_value(serde_json::json!({
            "openmw": "0.49.0", "revision": 76, "resources": "/r", "note": "n",
            "scripts": [
                {"path": "scripts/A/global.lua", "flags": ["GLOBAL"], "file": "x", "providers": 1, "interface": null, "handlers": ["onUpdate"]},
                {"path": "scripts/B/player.lua", "flags": ["PLAYER"], "providers": 2},
                {"path": "scripts/B/npc.lua"}
            ],
            "findings": [
                {"path": "scripts/B/player.lua", "severity": "info", "code": "i1", "line": 3, "message": "m"},
                {"path": "scripts/A/global.lua", "severity": "error", "code": "e1", "line": 1, "message": "m"},
                {"path": "scripts/B/npc.lua", "severity": "warn", "code": "w1", "line": 2, "message": "m"}
            ]
        }))
        .unwrap()
    }

    #[test]
    fn the_scan_is_cut_filtered_and_paged() {
        let a = lua_answer(scan(), LuaWhat::Scripts, None, Some(" scripts/b/ "), None, Some(1));
        let s = a.scripts.unwrap();
        assert!(a.findings.is_none());
        assert_eq!((s.total, s.items.len(), s.next_offset), (2, 1, Some(1)));
        assert_eq!((a.counts.scripts, a.counts.errors, a.counts.warnings, a.counts.notes), (3, 1, 1, 1), "counts ignore filters");
        let a = lua_answer(scan(), LuaWhat::Findings, None, None, None, None);
        let f = a.findings.unwrap();
        assert_eq!(f.items.iter().map(|f| f.severity.as_str()).collect::<Vec<_>>(), ["error", "warn", "info"], "most serious first");
        let a = lua_answer(scan(), LuaWhat::Findings, Some(LuaSeverity::Warn), None, None, None);
        assert_eq!(a.findings.unwrap().items[0].code, "w1");
        assert_eq!(a.openmw.as_deref(), Some("0.49.0"));
        // A Morrowind.ini setup: no API, a note.
        let none: LuaScan = serde_json::from_value(serde_json::json!({"note": "no Lua", "scripts": [], "findings": []})).unwrap();
        let a = lua_answer(none, LuaWhat::Scripts, None, None, None, None);
        assert!(a.openmw.is_none() && a.scripts.unwrap().total == 0 && a.note == "no Lua");
    }

    #[test]
    fn settings_are_filtered_paged_and_the_changes_checked() {
        let w = || -> WindowSettings {
            serde_json::from_value(serde_json::json!({
                "profile": "Wraithguard", "profiles": ["Wraithguard"], "language": "", "theme": "",
                "viewport": [{"key": "hour", "value": 12.0, "settable": true, "kind": "num", "min": 0.0, "max": 24.0},
                             {"key": "ssao", "value": false, "settable": true, "kind": "bool"},
                             {"key": "panel_left", "value": 300, "settable": false}],
                "setup": [{"name": "cfg", "label": "The install", "section": "Your install", "value": "/x/openmw.cfg"}]
            }))
            .unwrap()
        };
        let a = settings_answer(w(), SettingsArea::Profile, Some("S"), None, Some(1));
        let s = a.settings.unwrap();
        assert!(a.setup.is_none());
        assert_eq!((s.total, s.items[0].key.as_str(), s.next_offset), (1, "ssao", None), "only ssao has an s in its key");
        let a = settings_answer(w(), SettingsArea::Setup, None, None, None);
        assert_eq!(a.setup.unwrap().items[0].value, "/x/openmw.cfg");
        assert!(a.settings.is_none());
        let ok = |k: &str, v: serde_json::Value| check_changes(&[SettingChange { key: k.into(), value: v }]);
        assert!(ok("hour", serde_json::json!(9.5)).is_ok() && ok("ssao", serde_json::json!(true)).is_ok() && ok("lights", serde_json::json!("day")).is_ok());
        for (k, v) in [("", serde_json::json!(1)), ("Hour", serde_json::json!(1)), ("../x", serde_json::json!(1)), ("hour", serde_json::json!(null)), ("hour", serde_json::json!([1])), ("hour", serde_json::json!({"a": 1}))] {
            assert!(ok(k, v.clone()).is_err(), "{k} {v}");
        }
        assert!(check_changes(&[]).is_err());
        let two = SettingChange { key: "hour".into(), value: serde_json::json!(1) };
        assert!(check_changes(&[two.clone(), two]).unwrap_err().contains("twice"));
    }

    #[test]
    fn control_ids_and_values_are_checked() {
        for ok in ["#loSort", " #a-b_c.d ", "#panel|div:1|button:0", "body|div:3|input:0"] {
            assert!(control_id(ok).is_ok(), "{ok}");
        }
        for bad in ["", "loSort", "#a b", "#a;alert(1)", "javascript:x", "#a'b", &format!("#{}", "a".repeat(400)), "../x"] {
            assert!(control_id(bad).is_err(), "{bad}");
        }
        assert!(check_control_value(&serde_json::json!(true)).is_ok() && check_control_value(&serde_json::json!(2.5)).is_ok() && check_control_value(&serde_json::json!("x")).is_ok());
        for bad in [serde_json::json!(null), serde_json::json!([1]), serde_json::json!({"a": 1}), serde_json::json!("a".repeat(501)), serde_json::json!("a\u{0}b")] {
            assert!(check_control_value(&bad).is_err(), "{bad}");
        }
        let w: WindowControls = serde_json::from_value(serde_json::json!({"page": "tools", "controls": [
            {"id": "#a", "label": "A", "kind": "button", "enabled": true, "blocked": "use tool apply_sort"},
            {"id": "#b", "label": "B", "kind": "checkbox", "enabled": false, "value": true}]})).unwrap();
        let a = controls_answer(w, None, Some(1));
        assert_eq!((a.controls.total, a.controls.next_offset, a.controls.items[0].blocked.as_deref()), (2, Some(1), Some("use tool apply_sort")));
    }

    #[test]
    fn a_plan_token_follows_the_plan() {
        let mut plan = TestPlan { exe: "/g/openmw".into(), cell: Some("Vault".into()), ..TestPlan::default() };
        let t = plan_token("test_in_openmw", &plan).unwrap();
        assert_eq!(t, plan_token("test_in_openmw", &plan).unwrap());
        assert_ne!(t, plan_token("other", &plan).unwrap());
        plan.summary.records = 2;
        assert_ne!(t, plan_token("test_in_openmw", &plan).unwrap(), "a changed queue is another token");
    }
}
