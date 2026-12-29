//! A new NPC and a new creature from the Editor's "New" (`Editor::insert`) get what the
//! Construction Set's dialog gives them (`cs-ghidra/archive/r68_cs_editor.md`), and the NPC
//! is written with the auto-calculated (12-byte) NPDT.

use std::collections::HashMap;
use std::path::PathBuf;

use editcore::edit::Editor;
use editcore::queue::PatchQueue;
use editcore::session::Session;
use serde_json::{json, Value};

/// An Editor over plugins given as `name -> tag -> records`.
fn editor(order: &[&str], records: HashMap<String, HashMap<String, Vec<Value>>>) -> Editor {
    let plugins = order.iter().map(|n| (n.to_string(), PathBuf::from(n))).collect();
    let s = Session::with_reader(
        plugins,
        Box::new(move |path, tag| Ok(records.get(&path.to_string_lossy().to_string()).and_then(|t| t.get(tag)).cloned().unwrap_or_default())),
    );
    Editor::new(s, PatchQueue::new(), None)
}

fn wander() -> Value {
    json!({"type": "Wander", "distance": 512, "duration": 5, "game_hour": 0, "idle2": 60, "idle3": 20, "idle4": 10,
        "idle5": 0, "idle6": 0, "idle7": 0, "idle8": 0, "idle9": 0, "reset": 0})
}

#[test]
fn a_new_npc_gets_the_construction_sets_defaults() {
    let mut records: HashMap<String, HashMap<String, Vec<Value>>> = HashMap::new();
    let a = records.entry("A.esm".into()).or_default();
    a.insert("RACE".into(), vec![json!({"type": "Race", "id": "Wood Elf", "flags": ""}), json!({"type": "Race", "id": "Breton", "flags": ""})]);
    a.insert("CLAS".into(), vec![json!({"type": "Class", "id": "Warrior", "flags": ""}), json!({"type": "Class", "id": "acrobat", "flags": ""})]);
    let b = records.entry("B.esp".into()).or_default();
    // A deleted race is not in the list.
    b.insert("RACE".into(), vec![json!({"type": "Race", "id": "Argonian", "flags": "DELETED"})]);
    let mut ed = editor(&["A.esm", "B.esp"], records);

    let made = ed.insert("NPC_", "my_npc").unwrap();
    let r = made.record();
    assert_eq!(r["flags"], json!(""), "not persistent");
    assert_eq!(r["npc_flags"], json!("AUTO_CALCULATE"));
    assert_eq!(r["race"], json!("Breton"), "first race by id, a deleted one left out");
    assert_eq!(r["class"], json!("acrobat"), "first class by id, case ignored, as spelled");
    assert_eq!(r["faction"], json!(""));
    assert_eq!((r["head"].clone(), r["hair"].clone()), (json!(""), json!("")));
    assert_eq!(r["data"], json!({"level": 1, "disposition": 50, "reputation": 0, "rank": 0, "gold": 0}));
    assert!(r["data"].get("stats").is_none(), "auto-calculated: no stats of its own");
    assert_eq!(r["ai_data"], json!({"hello": 30, "fight": 30, "flee": 30, "alarm": 0, "services": ""}));
    assert_eq!(r["ai_packages"], json!([wander()]));

    // The journal's copy is the same record.
    let journal = ed.queue.journal();
    let kept = journal["made"].as_array().unwrap().iter().find(|m| m["type"] == "Npc").unwrap();
    assert_eq!(kept["record"], *r);

    // It reads as a tes3 record, and is written with the 12-byte NPDT and one AI_W.
    let obj: tes3::esp::TES3Object = serde_json::from_value(r.clone()).unwrap();
    let tes3::esp::TES3Object::Npc(npc) = &obj else { panic!("not an NPC") };
    assert!(npc.npc_flags.contains(tes3::esp::NpcFlags::AUTO_CALCULATE));
    assert!(npc.data.stats.is_none());
    assert_eq!(serde_json::to_value(&obj).unwrap(), *r, "the crate reads every field back as it was");
    let mut plugin = tes3::esp::Plugin::default();
    plugin.objects.push(obj);
    let bytes = plugin.save_bytes().unwrap();
    let at = bytes.windows(4).position(|w| w == b"NPDT").unwrap();
    assert_eq!(u32::from_le_bytes(bytes[at + 4..at + 8].try_into().unwrap()), 12);
    assert_eq!(bytes.windows(4).filter(|w| *w == b"AI_W").count(), 1);
}

#[test]
fn a_new_npc_with_no_races_or_classes_leaves_them_empty() {
    let mut ed = editor(&["A.esm"], HashMap::new());
    let made = ed.insert("NPC_", "lonely").unwrap();
    assert_eq!((made.record()["race"].clone(), made.record()["class"].clone()), (json!(""), json!("")));
}

#[test]
fn a_new_npc_can_take_a_race_the_patch_made() {
    let mut ed = editor(&["A.esm"], HashMap::new());
    ed.insert("RACE", "Zz_Race").unwrap();
    let made = ed.insert("NPC_", "n").unwrap();
    assert_eq!(made.record()["race"], json!("Zz_Race"));
}

#[test]
fn a_new_creature_gets_the_one_wander_package() {
    let mut ed = editor(&["A.esm"], HashMap::new());
    let made = ed.insert("CREA", "my_crea").unwrap();
    let r = made.record();
    assert_eq!(r["ai_packages"], json!([wander()]));
    // The rest is still the blank's.
    assert_eq!(r["ai_data"]["fight"], json!(0));
    assert_eq!(r["data"]["level"], json!(0));
    let obj: tes3::esp::TES3Object = serde_json::from_value(r.clone()).unwrap();
    assert_eq!(serde_json::to_value(&obj).unwrap(), *r, "the crate reads every field back as it was");
}
