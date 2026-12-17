//! Writes `mcp/tests/fixture`: a small made-up OpenMW install for the MCP server's end-to-end
//! checks, every plugin written by Wraithguard's own writers (editcore's from tes3conv JSON, and
//! tes3's for the land). Run it again after changing it:
//!
//! ```text
//! cargo run -p wraithguard-mcp --example make_fixture
//! ```
//!
//! What the install holds, and what each part is for:
//!
//! - `Data Files/WG_Base.esm`: a guard (NPC_), a cup (MISC), a leveled list (LEVI), an interior
//!   cell and two exterior cells with flat land.
//! - `mods/10 Quest/WG_Quest.esp`: the quest `wg_fixture_quest` (stages 10, 50 and 100, which
//!   finishes it) and a topic whose responses set stages 10 and 50 (`journal_chains`).
//! - `mods/20 Tweaks/WG_Tweaks.esp` and `mods/30 Tweaks 2/WG_Tweaks2.esp`: each changes the guard,
//!   the cup, the leveled list and the hall (record conflicts of four types; `merge_objects`).
//!   The cfg loads Tweaks before Tweaks 2 and `mlox_user.txt` asks the other way (`sort_plan`).
//!   The hall's placed objects: Base places the guard and a cup, Tweaks moves that cup, Tweaks 2
//!   deletes the guard and places a cup of its own (`cell_references`).
//! - `mods/40 Land A/WG_Land_A.esp` and `mods/50 Land B/WG_Land_B.esp`: each raises its own corner
//!   of cell (0, 0); B raises (1, 0) too (`merge_lands` writes, `cell_coverage`).
//! - Loose files: `meshes/wg/cup.nif` in Data Files and Tweaks (different bytes),
//!   `textures/wg/cup.dds` in Data Files and Tweaks 2 (the same bytes) (`file_conflicts`).
//!
//! The data paths in `openmw.cfg` are relative, so the install works wherever it is copied.

use std::fs;
use std::path::{Path, PathBuf};

use serde_json::{Value, json};

fn blank(t: &str, id: &str) -> Value {
    let mut r = editcore::blank::blank(t).unwrap_or_else(|| panic!("no blank {t}"));
    if r.get("id").is_some() {
        r["id"] = json!(id);
    }
    r
}

fn header(file_type: &str, masters: &[(&str, u64)], description: &str) -> Value {
    json!({"type": "Header", "flags": "", "version": 1.3, "file_type": file_type, "author": "Wraithguard fixture",
        "description": description, "num_objects": 0, "masters": masters.iter().map(|(m, n)| json!([m, n])).collect::<Vec<_>>()})
}

fn guard(name: &str, level: i64) -> Value {
    let mut r = blank("Npc", "wg_guard");
    r["name"] = json!(name);
    r["race"] = json!("Dark Elf");
    r["class"] = json!("Guard");
    r["data"]["level"] = json!(level);
    r
}

fn cup(weight: f64, value: i64) -> Value {
    let mut r = blank("MiscItem", "wg_cup");
    r["name"] = json!("Cup");
    r["mesh"] = json!("wg\\cup.nif");
    r["data"]["weight"] = json!(weight);
    r["data"]["value"] = json!(value);
    r
}

fn loot(items: &[(&str, i64)]) -> Value {
    let mut r = blank("LeveledItem", "wg_loot_list");
    r["items"] = json!(items.iter().map(|(id, lvl)| json!([id, lvl])).collect::<Vec<_>>());
    r
}

fn hall(water: Option<f64>, references: Vec<Value>) -> Value {
    let mut r = blank("Cell", "");
    r["name"] = json!("WG Test Hall");
    r["data"]["flags"] = json!("IS_INTERIOR");
    if let Some(w) = water {
        r["water_height"] = json!(w);
    }
    r["references"] = json!(references);
    r
}

/// A placed object: the plugin that placed it (`mast`: 0 the plugin itself, 1 its first master),
/// its number there, what it places and where.
fn placed(mast: i64, refr: i64, id: &str, at: [f64; 3]) -> Value {
    json!({"mast_index": mast, "refr_index": refr, "id": id, "temporary": true, "translation": at, "rotation": [0.0, 0.0, 0.0]})
}

fn exterior(x: i32, y: i32) -> Value {
    let mut r = blank("Cell", "");
    r["data"]["grid"] = json!([x, y]);
    r["region"] = json!("WG Region");
    r
}

fn land(x: i32, y: i32) -> Value {
    let mut r = blank("Landscape", "");
    r["grid"] = json!([x, y]);
    r["landscape_flags"] = json!("USES_VERTEX_HEIGHTS_AND_NORMALS");
    r
}

/// A journal stage or a topic's response (`DialogueInfo`), as tes3conv writes it; `link` is
/// its previous and next response.
fn info(id: &str, link: (&str, &str), kind: &str, index: i64, text: &str, state: Value, script: &str) -> Value {
    json!({
        "type": "DialogueInfo", "flags": "", "id": id, "prev_id": link.0, "next_id": link.1,
        "data": {"dialogue_type": kind, "disposition": index, "speaker_rank": -1, "speaker_sex": "Any", "player_rank": -1},
        "speaker_id": if kind == "Topic" { "wg_guard" } else { "" }, "speaker_race": "", "speaker_class": "", "speaker_faction": "",
        "speaker_cell": "", "player_faction": "", "sound_path": "", "text": text, "quest_state": state, "filters": [], "script_text": script,
    })
}

/// The records as editcore's writer writes them (the Editor's patches).
fn bytes(records: Vec<Value>) -> Vec<u8> {
    editcore::plugin::records_bytes(&Value::Array(records).to_string()).expect("records")
}

/// Raises a square of vertices in a cell's land by `by` height units (VHGT holds each vertex as
/// the step from the one before it, so a rise and a fall bound each row of the square).
fn raise(bytes: &[u8], grid: (i32, i32), rows: std::ops::Range<usize>, cols: std::ops::Range<usize>, by: i8) -> Vec<u8> {
    let mut plugin = tes3::esp::Plugin::new();
    plugin.load_bytes(bytes).expect("plugin");
    for l in plugin.objects_of_type_mut::<tes3::esp::Landscape>() {
        if l.grid == grid {
            for r in rows.clone() {
                l.vertex_heights.data[r][cols.start] += by;
                l.vertex_heights.data[r][cols.end] -= by;
            }
        }
    }
    plugin.save_bytes().expect("save")
}

fn write(path: PathBuf, bytes: &[u8]) -> u64 {
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(&path, bytes).unwrap();
    bytes.len() as u64
}

fn main() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixture");
    let _ = fs::remove_dir_all(&root);
    let data = root.join("Data Files");
    let mods = root.join("mods");

    let base = bytes(vec![
        header("Esm", &[], "The fixture's game: a guard, a cup, a leveled list and four cells."),
        guard("Guard", 5),
        cup(1.0, 5),
        loot(&[("wg_cup", 1)]),
        hall(None, vec![placed(0, 1, "wg_guard", [0.0, 0.0, 0.0]), placed(0, 2, "wg_cup", [64.0, 0.0, 32.0])]),
        exterior(0, 0),
        land(0, 0),
        exterior(1, 0),
        land(1, 0),
    ]);
    let base_size = write(data.join("WG_Base.esm"), &base);
    let m = [("WG_Base.esm", base_size)];

    write(
        mods.join("10 Quest/WG_Quest.esp"),
        &bytes(vec![
            header("Esp", &m, "A quest of three stages, and a topic that sets two of them."),
            json!({"type": "Dialogue", "flags": "", "id": "wg_fixture_quest", "dialogue_type": "Journal"}),
            info("9001", ("", ""), "Journal", 0, "The Fixture's Errand", json!("Name"), ""),
            info("9002", ("9001", ""), "Journal", 10, "The guard asked me to fetch a cup.", Value::Null, ""),
            info("9003", ("9002", ""), "Journal", 50, "I found the cup in the hall.", Value::Null, ""),
            info("9004", ("9003", ""), "Journal", 100, "I gave the guard the cup.", json!("Finished"), ""),
            json!({"type": "Dialogue", "flags": "", "id": "wg errand", "dialogue_type": "Topic"}),
            info("9101", ("", "9102"), "Topic", 0, "Bring me my cup from the hall.", Value::Null,
                "if ( GetJournalIndex wg_fixture_quest < 10 )\n  Journal wg_fixture_quest 10\nendif"),
            info("9102", ("9101", ""), "Topic", 0, "You found it. Thank you.", Value::Null, "Journal wg_fixture_quest 100"),
        ]),
    );
    write(
        mods.join("20 Tweaks/WG_Tweaks.esp"),
        &bytes(vec![
            header("Esp", &m, "Changes the guard, the cup, the leveled list and the hall."),
            guard("Guard", 10),
            cup(1.0, 9),
            loot(&[("wg_cup", 1), ("wg_cup", 5)]),
            hall(Some(-50.0), vec![placed(1, 2, "wg_cup", [128.0, 0.0, 32.0])]),
        ]),
    );
    write(
        mods.join("30 Tweaks 2/WG_Tweaks2.esp"),
        &bytes(vec![
            header("Esp", &m, "Changes the same four records another way."),
            guard("Hall Guard", 5),
            cup(0.5, 5),
            loot(&[("wg_cup", 1), ("wg_cup", 10)]),
            hall(Some(25.0), vec![{
                let mut gone = placed(1, 1, "wg_guard", [0.0, 0.0, 0.0]);
                gone["deleted"] = json!(true);
                gone
            }, placed(0, 1, "wg_cup", [-64.0, 0.0, 32.0])]),
        ]),
    );
    let land_plugin = |cells: &[(i32, i32)], description: &str| {
        let mut records = vec![header("Esp", &m, description)];
        for &(x, y) in cells {
            records.push(exterior(x, y));
            records.push(land(x, y));
        }
        bytes(records)
    };
    let a = raise(&land_plugin(&[(0, 0)], "Raises cell (0, 0)'s north-west."), (0, 0), 5..15, 5..15, 6);
    write(mods.join("40 Land A/WG_Land_A.esp"), &a);
    let b = land_plugin(&[(0, 0), (1, 0)], "Raises cell (0, 0)'s south-east and the middle of (1, 0).");
    let b = raise(&b, (0, 0), 45..55, 45..55, 4);
    let b = raise(&b, (1, 0), 25..35, 25..35, 3);
    write(mods.join("50 Land B/WG_Land_B.esp"), &b);

    write(data.join("meshes/wg/cup.nif"), b"not a real NIF: the cup's mesh, as the game ships it\n");
    write(mods.join("20 Tweaks/meshes/wg/cup.nif"), b"not a real NIF: the cup's mesh, as Tweaks changes it\n");
    write(data.join("textures/wg/cup.dds"), b"not a real DDS: the cup's texture\n");
    write(mods.join("30 Tweaks 2/textures/wg/cup.dds"), b"not a real DDS: the cup's texture\n");

    fs::write(
        root.join("openmw.cfg"),
        "# The MCP server's end-to-end fixture (examples/make_fixture.rs writes it).\n\
         data=\"Data Files\"\n\
         data=\"mods/10 Quest\"\n\
         data=\"mods/20 Tweaks\"\n\
         data=\"mods/30 Tweaks 2\"\n\
         data=\"mods/40 Land A\"\n\
         data=\"mods/50 Land B\"\n\
         content=WG_Base.esm\n\
         content=WG_Quest.esp\n\
         content=WG_Tweaks.esp\n\
         content=WG_Tweaks2.esp\n\
         content=WG_Land_A.esp\n\
         content=WG_Land_B.esp\n",
    )
    .unwrap();
    fs::write(root.join("mlox_user.txt"), "; The fixture's rules: Tweaks 2 before Tweaks.\n[Order]\nWG_Tweaks2.esp\nWG_Tweaks.esp\n").unwrap();
    println!("wrote {}", root.display());
}
