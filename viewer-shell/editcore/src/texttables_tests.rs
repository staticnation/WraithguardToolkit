use super::*;
use crate::queue::PatchQueue;
use crate::session::Session;

/// A blank record of a type with `set` laid over it (dotted paths).
fn rec(kind: &str, id: &str, set: &[(&str, Value)]) -> Value {
    let mut r = crate::blank::blank(kind).unwrap_or_else(|| panic!("{kind}"));
    if !id.is_empty() {
        let field = match kind {
            "Skill" => "skill_id",
            "MagicEffect" => "effect_id",
            _ => "id",
        };
        r[field] = json!(id);
    }
    for (p, v) in set {
        set_at(&mut r, p, v.clone()).unwrap();
    }
    r
}

/// An Editor over one plugin of these records (dialogue in file order).
fn editor(records: Vec<Value>) -> Editor {
    let session = Session::with_reader(
        vec![("a.esm".into(), "a.esm".into())],
        Box::new(move |_, tag| {
            let want = type_of(tag);
            Ok(records.iter().filter(|r| Some(type_name(r)) == want || (tag == "DIAL+" && ["Dialogue", "DialogueInfo"].contains(&type_name(r)))).cloned().collect())
        }),
    );
    Editor::new(session, PatchQueue::default(), None)
}

fn with_dialogue(records: Vec<Value>) -> Editor {
    let spoken = records.clone();
    let session = Session::with_reader(
        vec![("a.esm".into(), "a.esm".into())],
        Box::new(move |_, tag| Ok(records.iter().filter(|r| Some(type_name(r)) == type_of(tag)).cloned().collect())),
    )
    .with_read_dialogue(Box::new(move |_| Ok(spoken.clone())));
    Editor::new(session, PatchQueue::default(), None)
}

fn written_out(ed: &Editor, table: &str) -> String {
    ed.text_table(table_of(table).unwrap(), false).0
}

fn plan(ed: &Editor, table: &str, text: &str) -> Value {
    ed.table_plan(table_of(table), text).unwrap().view()
}

/// Everything a table can hold, one record or more of each kind.
fn everything() -> Vec<Value> {
    vec![
        rec("Activator", "bell", &[("name", json!("A \"loud\" bell\twith a tab"))]),
        rec("Alchemy", "p", &[("name", json!("Potion")), ("data.weight", json!(0.125)), ("data.value", json!(12)), ("data.flags", json!("AUTO_CALCULATE"))]),
        rec("Apparatus", "ap", &[("data.apparatus_type", json!("Calcinator")), ("data.quality", json!(0.5))]),
        rec("Armor", "helm", &[("name", json!("Helm")), ("data.armor_type", json!("LeftBracer")), ("data.weight", json!(3.0)), ("data.armor_rating", json!(7))]),
        rec("Book", "b", &[("text", json!("<BR>one\r\ntwo\nthree")), ("data.skill", json!("HandToHand")), ("data.book_type", json!("Scroll"))]),
        rec("Clothing", "c", &[("data.clothing_type", json!("Amulet")), ("data.value", json!(40000))]),
        rec("Container", "crate", &[("encumbrance", json!(100.0)), ("container_flags", json!("RESPAWNS"))]),
        rec("Creature", "rat", &[("name", json!("Rat")), ("data.attack2", json!([3, 9])), ("ai_data.fight", json!(90)), ("data.creature_type", json!("Undead"))]),
        rec("Door", "d", &[("name", json!("Door"))]),
        rec("Door", "e ", &[("name", json!("An ID with a space at its end"))]),
        rec("Enchanting", "e", &[("data.enchant_type", json!("ConstantEffect")), ("data.max_charge", json!(5))]),
        rec("Ingredient", "i", &[("data.value", json!(3))]),
        rec("Light", "l", &[("data.time", json!(-1)), ("data.color", json!([1, 2, 3, 9]))]),
        rec("Lockpick", "lo", &[("data.quality", json!(1.3)), ("data.uses", json!(25))]),
        rec("MiscItem", "m", &[("name", json!("Gold"))]),
        rec("Probe", "pr", &[]),
        rec("RepairItem", "re", &[("data.quality", json!(0.4)), ("data.uses", json!(10))]),
        rec("Spell", "s", &[("data.spell_type", json!("Power")), ("data.cost", json!(7)), ("data.flags", json!("PC_START_SPELL"))]),
        rec("Weapon", "w", &[("data.weapon_type", json!("AxeTwoHand")), ("data.reach", json!(1.8)), ("data.chop_max", json!(200)), ("data.flags", json!("SILVER"))]),
        rec("Faction", "f", &[("name", json!("Guild")), ("rank_names", json!(["Low", "High"]))]),
        rec("Race", "elf", &[("name", json!("Elf")), ("description", json!("Tall.")), ("data.strength", json!([40, 30])), ("data.endurance", json!([50, 40])), ("data.intelligence", json!([30, 40]))]),
        rec("Class", "smith", &[("name", json!("Smith")), ("data.specialization", json!("Combat")), ("data.attribute1", json!("Endurance"))]),
        rec("Birthsign", "lady", &[("name", json!("The Lady"))]),
        rec("Region", "coast", &[("name", json!("The Coast"))]),
        rec("Skill", "Armorer", &[("description", json!("Mends.")), ("data.governing_attribute", json!(0)), ("data.actions", json!([0.4, 0.0, 0.0, 0.0]))]),
        rec("MagicEffect", "SwiftSwim", &[("data.school", json!("Mysticism")), ("data.base_cost", json!(2.0))]),
        rec("Npc", "smithy", &[
            ("name", json!("Smithy")), ("race", json!("elf")), ("class", json!("smith")), ("faction", json!("f")), ("data.level", json!(3)), ("data.rank", json!(1)),
            ("npc_flags", json!("AUTO_CALCULATE | FEMALE")), ("ai_data.fight", json!(30)),
        ]),
        rec("Npc", "guard", &[
            ("race", json!("elf")), ("class", json!("smith")), ("data.level", json!(5)), ("data.disposition", json!(-1)), ("data.rank", json!(-1)),
            ("data.stats", json!({"attributes": [50, 40, 30, 20, 60, 70, 80, 90], "skills": vec![5; 27], "health": 100, "magicka": 10, "fatigue": 200})),
        ]),
        rec("Cell", "", &[("name", json!("Inn")), ("data.flags", json!("IS_INTERIOR | HAS_WATER"))]),
        rec("Cell", "", &[("name", json!("Balmora")), ("data.grid", json!([-3, -2])), ("map_color", json!([10, 20, 30, 0])), ("data.flags", json!("0x40"))]),
        rec("Cell", "", &[("data.grid", json!([4, 5])), ("data.flags", json!("HAS_WATER"))]),
        rec("GameSetting", "sYes", &[("value", json!({"type": "String", "data": "Yes"}))]),
        rec("GameSetting", "sSkillArmorer", &[("value", json!({"type": "String", "data": "Armorer"}))]),
        rec("GameSetting", "sEffectSwiftSwim", &[("value", json!({"type": "String", "data": "Swift Swim"}))]),
        rec("GameSetting", "iHelmWeight", &[("value", json!({"type": "Integer", "data": 5}))]),
        rec("GameSetting", "fRepairMult", &[("value", json!({"type": "Float", "data": 0.30000001192092896}))]),
        rec("GameSetting", "fOfMyOwn", &[("value", json!({"type": "Float", "data": 1.0}))]),
    ]
}

fn talk() -> Vec<Value> {
    let info = |id: &str, prev: &str, kind: &str, set: &[(&str, Value)]| {
        let mut r = rec("DialogueInfo", id, set);
        r["prev_id"] = json!(prev);
        r["data"]["dialogue_type"] = json!(kind);
        r
    };
    vec![
        rec("Dialogue", "rumors", &[]),
        info("10", "", "Topic", &[("text", json!("They say \"no\".")), ("speaker_faction", json!("FFFF")), ("data.disposition", json!(30)), ("script_text", json!("Goodbye\r\n; end")),
            ("filters", json!([{"index": 1, "filter_type": "Function", "function": "PcLongBlade", "comparison": "GreaterEqual", "id": "", "value": {"type": "Integer", "data": 25}},
                {"index": 2, "filter_type": "NotId", "function": "NotIdType", "comparison": "Equal", "id": "guard", "value": {"type": "Float", "data": 0.0}}]))]),
        info("11", "10", "Topic", &[("text", json!("Nothing new.")), ("speaker_id", json!("smithy")), ("data.speaker_sex", json!("Female"))]),
        rec("Dialogue", "Hit", &[("dialogue_type", json!("Voice"))]),
        info("20", "", "Voice", &[("text", json!("Ow!")), ("sound_path", json!("vo\\ow.mp3")), ("data.speaker_rank", json!(-1))]),
        rec("Dialogue", "MyQuest", &[("dialogue_type", json!("Journal"))]),
        info("30", "", "Journal", &[("text", json!("My quest")), ("quest_state", json!("Name"))]),
    ]
}

#[test]
fn every_table_reads_back_with_no_change() {
    let mut all = everything();
    all.extend(talk());
    let ed = with_dialogue(all);
    for t in &TABLES {
        let (text, rows, _) = ed.text_table(t, false);
        assert!(rows > 0, "{}: no rows", t.key);
        assert_eq!(text.matches("\r\n").count(), rows, "{}: {text}", t.key);
        // Named, and by its first row alone.
        for table in [Some(t), None] {
            let p = ed.table_plan(table, &text).unwrap().view();
            assert_eq!(p["table"], t.key);
            assert_eq!((p["rows"].as_u64(), p["fields"].as_u64(), p["problemCount"].as_u64()), (Some(rows as u64), Some(0), Some(0)), "{}: {p}\n{text}", t.key);
        }
    }
    assert!(ed.queue.is_empty());
}

#[test]
fn rows_are_as_the_construction_set_writes_them() {
    let ed = editor(everything());
    assert_eq!(written_out(&ed, "activators"), "\"ACTI\"\t\"bell\"\t\"A \"\"loud\"\" bell[TAB]with a tab\"\t\r\n");
    // A tie goes away from zero; no name is a bare tab.
    assert_eq!(written_out(&ed, "alchemy"), "\"ALCH\"\t\"p\"\t\"Potion\"\t\"0.13\"\t\"12\"\t\"1\"\t\r\n");
    assert_eq!(written_out(&ed, "apparatus"), "\"APPA\"\t\"ap\"\t\t\"2\"\t\"Calcinator\"\t\"0.00\"\t\"0\"\t\"0.50\"\t\r\n");
    assert_eq!(written_out(&ed, "armor"), "\"ARMO\"\t\"helm\"\t\"Helm\"\t\"9\"\t\"Left Bracer\"\t\"3.00\"\t\"0\"\t\"0\"\t\"0\"\t\"7\"\t\r\n");
    assert_eq!(written_out(&ed, "books"), "\"BOOK\"\t\"b\"\t\t\"<BR>one[CRLF]two[CRLF]three\"\t\"0.00\"\t\"0\"\t\"26\"\t\"1\"\t\"0\"\t\r\n");
    assert_eq!(written_out(&ed, "clothing"), "\"CLOT\"\t\"c\"\t\t\"9\"\t\"Amulet\"\t\"0.00\"\t\"40000\"\t\"0\"\t\r\n");
    assert_eq!(written_out(&ed, "containers"), "\"CONT\"\t\"crate\"\t\t\"100.00\"\t\"0\"\t\"1\"\t\r\n");
    assert_eq!(written_out(&ed, "lights"), "\"LIGH\"\t\"l\"\t\t\"0.00\"\t\"0\"\t\"-1\"\t\"0\"\t\"1\"\t\"2\"\t\"3\"\t\r\n");
    assert_eq!(written_out(&ed, "repair items"), "\"REPA\"\t\"re\"\t\t\"0.00\"\t\"0\"\t\"0.40\"\t\"10\"\t\r\n");
    let w = written_out(&ed, "weapons");
    assert_eq!(w, "\"WEAP\"\t\"w\"\t\t\"8\"\t\"AxeTwoClose\"\t\"0.00\"\t\"0\"\t\"0\"\t\"0\"\t\"0.00\"\t\"1.80\"\t\"0\"\t\"200\"\t\"0\"\t\"0\"\t\"0\"\t\"0\"\t\"0\"\t\r\n");
    assert_eq!(written_out(&ed, "factions"), format!("\"FACT\"\t\"f\"\t\"Guild\"\t\"Low\"\t\"High\"\t{}\r\n", "\"\"\t".repeat(8)));
    assert_eq!(written_out(&ed, "race-class"), "\"RACE\"\t\"elf\"\t\"Elf\"\t\"Tall.\"\t\r\n\"CLAS\"\t\"smith\"\t\"Smith\"\t\t\r\n");
    assert_eq!(written_out(&ed, "birthsign-region"), "\"BSGN\"\t\"lady\"\t\"The Lady\"\t\t\r\n\"REGN\"\t\"coast\"\t\"The Coast\"\t\r\n");
    assert_eq!(written_out(&ed, "skills"), "\"SKIL\"\t\"1\"\t\"Armorer\"\t\"Mends.\"\t\"0\"\t\"0\"\t\"0.40\"\t\"0.00\"\t\"0.00\"\t\"0.00\"\t\r\n");
    assert_eq!(written_out(&ed, "magiceffects"), "\"MGEF\"\t\"1\"\t\"Swift Swim\"\t\t\"4\"\t\"2.00\"\t\"0.00\"\t\"0.00\"\t\"0.00\"\t\r\n");
    assert_eq!(written_out(&ed, "cell-interiors"), "\"CELL\"\t\"Inn\"\t\"Inn\"\t\"0\"\t\"1\"\t\r\n");
    assert_eq!(
        written_out(&ed, "cell-exteriors"),
        "\"CELL\"\t\"-3\"\t\"-2\"\t\"Balmora\"\t\"0\"\t\"1\"\t\"10\"\t\"20\"\t\"30\"\t\r\n\"CELL\"\t\"4\"\t\"5\"\t\t\"0\"\t\"0\"\t\"0\"\t\"0\"\t\"0\"\t\r\n"
    );
    // Numbers without quotes, in the column of their kind; a setting the game does not know is not one of its.
    let (g, rows, notes) = ed.text_table(table_of("gamesettings").unwrap(), false);
    assert_eq!((rows, notes.len()), (5, 1));
    assert!(g.starts_with("\"68\"\t\"sYes\"\t\"Yes\"\t\t\t\r\n\"464\"\t\"fRepairMult\"\t\t\t0.3000\t\r\n"), "{g}");
    assert!(g.contains("\"iHelmWeight\"\t\t5\t\t\r\n"), "{g}");
}

#[test]
fn an_auto_calculated_npc_is_listed_with_its_worked_out_numbers() {
    let mut ed = editor(everything());
    let t = written_out(&ed, "npcs");
    let rows: Vec<Vec<&str>> = t.lines().map(|l| l.split('\t').map(bare).collect()).collect();
    // Level 3 with Endurance favored in a combat class: 40 + 10 and the skills' share; (30 + end) / 2 + 2 x 6.
    let (health, strength, endurance): (i64, i64, i64) = (rows[0][4].parse().unwrap(), rows[0][19].parse().unwrap(), rows[0][24].parse().unwrap());
    assert_eq!(health, ((strength + endurance) >> 1) + 12);
    assert_eq!((rows[0][14], rows[0][15], rows[0][16], rows[0][17], rows[0][18]), ("f", "1", "smith", "elf", "1"));
    // A byte kept signed is printed as it is stored.
    assert_eq!((rows[1][4], rows[1][8], rows[1][15], rows[1][26]), ("100", "255", "255", "90"));
    let p = plan(&ed, "npcs", &t.replacen(&format!("\t\"{health}\"\t"), "\t\"999\"\t", 1));
    assert_eq!((p["fields"].as_u64(), p["problemCount"].as_u64()), (Some(0), Some(1)), "{p}");
    // Auto calculate needs the numbers it would leave behind.
    let off = t.replacen("\"elf\"\t\"1\"", "\"elf\"\t\"0\"", 1);
    assert_eq!(plan(&ed, "npcs", &off)["problemCount"], 1);
    let to = t.replacen("\"smith\"\t\"elf\"", "\"tinker\"\t\"elf\"", 1).replacen("\"255\"\t\"0\"\t\"0\"", "\"60\"\t\"0\"\t\"0\"", 1);
    let done = ed.table_plan(table_of("npcs"), &to).unwrap();
    let v = done.view();
    assert_eq!((v["changes"].clone(), v["problemCount"].clone()), (json!([["NPC_", "guard", "Disposition", "255", "60"]]), json!(1)), "{v}");
    assert_eq!(ed.apply_table(done).unwrap()["applied"], 1);
    assert_eq!(ed.as_written(&ed.find("NPC_", "guard", None).unwrap())["data"]["disposition"], 60);
}

#[test]
fn a_changed_cell_changes_that_field_alone_and_undo_takes_it_back() {
    let mut ed = editor(everything());
    let before = ed.find("WEAP", "w", None).map(|f| ed.as_written(&f)).unwrap();
    let t = written_out(&ed, "weapons").replace("\"1.80\"", "\"2.50\"");
    let p = ed.table_plan(None, &t).unwrap();
    assert_eq!(p.view()["changes"], json!([["WEAP", "w", "Reach", "1.80", "2.50"]]));
    assert!(ed.queue.is_empty(), "a preview changes nothing");
    let out = ed.apply_table(p).unwrap();
    assert_eq!((out["applied"].as_u64(), out["problemCount"].as_u64()), (Some(1), Some(0)));
    let mut want = before.clone();
    want["data"]["reach"] = json!(2.5);
    assert_eq!(ed.as_written(&ed.find("WEAP", "w", None).unwrap()), want);
    // Written again, it is the file that was read.
    assert_eq!(written_out(&ed, "weapons"), t);
    // Only what the pool changes, as the menu's "New".
    assert_eq!(ed.text_table(table_of("weapons").unwrap(), true).0, t);
    assert_eq!(ed.text_table(table_of("doors").unwrap(), true).1, 0);
    ed.undo();
    assert!(ed.queue.is_empty());
}

#[test]
fn fields_of_every_kind_are_set() {
    let mut ed = editor(everything());
    let mut edit = |table: &str, from: &str, to: &str, tag: &str, id: &str| -> Value {
        let t = written_out(&ed, table);
        assert!(t.contains(from), "{table}: {t}");
        let p = ed.table_plan(table_of(table), &t.replacen(from, to, 1)).unwrap();
        let v = ed.apply_table(p).unwrap();
        assert_eq!(v["problemCount"], 0, "{table}: {v}");
        ed.as_written(&ed.find(tag, id, None).unwrap())
    };
    assert_eq!(edit("armor", "\"Left Bracer\"", "\"shield\"", "ARMO", "helm")["data"]["armor_type"], "Shield");
    assert_eq!(edit("doors", "An ID with a space at its end", "Gate", "DOOR", "e ")["name"], "Gate");
    assert_eq!(edit("books", "one[CRLF]two", "1[TAB]\"\"2\"\"", "BOOK", "b")["text"], "<BR>1\t\"2\"\r\nthree");
    assert_eq!(edit("books", "\"26\"\t\"1\"", "\"-1\"\t\"0\"", "BOOK", "b")["data"]["skill"], "None");
    assert_eq!(edit("containers", "\"0\"\t\"1\"", "\"1\"\t\"1\"", "CONT", "crate")["container_flags"], "ORGANIC | RESPAWNS");
    assert_eq!(edit("lights", "\"1\"\t\"2\"\t\"3\"", "\"1\"\t\"250\"\t\"3\"", "LIGH", "l")["data"]["color"], json!([1, 250, 3, 9]));
    assert_eq!(edit("factions", "\"\"\t\r\n", "\"Top\"\t\r\n", "FACT", "f")["rank_names"][9], "Top");
    assert_eq!(edit("skills", "\"0.40\"\t\"0.00\"", "\"0.40\"\t\"1.50\"", "SKIL", "Armorer")["data"]["actions"], json!([0.4, 1.5, 0.0, 0.0]));
    assert_eq!(edit("magiceffects", "\"4\"\t\"2.00\"", "\"5\"\t\"2.00\"", "MGEF", "SwiftSwim")["data"]["school"], "Restoration");
    assert_eq!(edit("creatures", "\"3\"\t\"9\"", "\"3\"\t\"12\"", "CREA", "rat")["data"]["attack2"], json!([3, 12]));
    assert_eq!(edit("cell-interiors", "\"0\"\t\"1\"", "\"1\"\t\"0\"", "CELL", "Inn")["data"]["flags"], "IS_INTERIOR | RESTING_IS_ILLEGAL");
    let ext = edit("cell-exteriors", "\"5\"\t\t\"0\"\t\"0\"\t\"0\"\t\"0\"\t\"0\"", "\"5\"\t\"Fort\"\t\"0\"\t\"1\"\t\"7\"\t\"8\"\t\"9\"", "CELL", "(4, 5)");
    assert_eq!((&ext["name"], &ext["map_color"], &ext["data"]["flags"]), (&json!("Fort"), &json!([7, 8, 9, 0]), &json!("HAS_WATER | 0x40")));
    let off = edit("cell-exteriors", "\"1\"\t\"10\"\t\"20\"\t\"30\"", "\"0\"\t\"0\"\t\"0\"\t\"0\"", "CELL", "(-3, -2)");
    assert_eq!((&off["map_color"], &off["data"]["flags"]), (&Value::Null, &json!("")));
    assert_eq!(edit("gamesettings", "0.3000", "\"0.75\"", "GMST", "fRepairMult")["value"]["data"], 0.75);
    assert_eq!(edit("gamesettings", "\t5\t", "\t6\t", "GMST", "iHelmWeight")["value"]["data"], 6);
}

#[test]
fn what_cannot_be_read_is_named_and_the_rest_goes_on() {
    let ed = editor(everything());
    let messages = |table: &str, text: &str| -> Vec<String> {
        let p = plan(&ed, table, text);
        assert_eq!(p["fields"], 0, "{p}");
        p["problems"].as_array().unwrap().iter().map(|x| format!("{} {} {}", x[0], x[1].as_str().unwrap(), x[2].as_str().unwrap())).collect()
    };
    let m = messages(
        "armor",
        "\"WEAP\"\t\"w\"\t\"x\"\r\n\"ARMO\"\r\n\"ARMO\"\t\"nothing\"\t\"x\"\r\n\"ARMO\"\t\"helm\"\t\"This name is far too long for the game to hold\"\t\"9\"\t\"Hat\"\t\"3x\"\t\"-4\"\r\n\"ARMO\"\t\"helm\"\t\"Helm\"\t\"3\"\t\"Left Bracer\"\r\n",
    );
    assert_eq!(m.len(), 8, "{m:#?}");
    assert!(m[0].starts_with("1  \"WEAP\" is not a type of this table") && m[1].starts_with("2  the row has no ID") && m[2].starts_with("3 nothing the load order has no"));
    assert!(m[3].contains("characters: 32 at most") && m[4].contains("no type \"Hat\"") && m[5].contains("\"3x\" is not a number") && m[6].contains("-4 is outside 0.."));
    assert!(m[7].contains("the name decides"));
    let g = messages("gamesettings", "\"9999\"\t\"sYes\"\t\"x\"\r\n\"65\"\t\"sMaybe\"\t\"x\"\r\n\"65\"\t\"sYes\"\t\t4\t\r\n\"65\"\t\"sYes\"\t\t\t\r\n\"0\"\t\"sMonthMorningstar\"\t\"x\"\r\n");
    assert_eq!(g.len(), 5, "{g:#?}");
    let c = messages("cell-interiors", "\"CELL\"\t\"Inn\"\t\"Tavern\"\t\"0\"\t\"1\"\t\r\n\"CELL\"\t\"Nowhere\"\r\n");
    assert!(c.len() == 2 && c[0].contains("not renamed"), "{c:#?}");
    // A row that stops early leaves the rest alone; the number finds the setting's name wherever it is.
    assert!(messages("weapons", "WEAP\tw\n").is_empty());
    assert!(messages("gamesettings", "\"3\"\t\"syes\"\t\"Yes\"\n").is_empty());
    assert!(ed.table_plan(None, "hello\tthere\r\n").is_err());
}

#[test]
fn dialogue_rows_and_what_is_read_into_a_response() {
    let mut all = everything();
    all.extend(talk());
    let mut ed = with_dialogue(all);
    let t = written_out(&ed, "dialogue");
    let rows: Vec<&str> = t.split_terminator("\r\n").collect();
    assert_eq!(rows.len(), 4);
    let empty = "\t".repeat(24);
    assert_eq!(rows[0], format!("\"\"\t\"30\"\t\"\"\t\"Journal\"\t\"MyQuest\"\t\"My quest\"\t{}{empty}Q100\t", "\t".repeat(12)));
    assert_eq!(rows[1], format!("\"\"\t\"20\"\t\"\"\t\"Voice\"\t\"Hit\"\t\"Ow!\"\t\t\t-1\t{}\"vo\\ow.mp3\"\t{empty}\t", "\t".repeat(8)));
    assert_eq!(
        rows[2],
        format!(
            "\"\"\t\"10\"\t\"11\"\t\"Topic\"\t\"rumors\"\t\"They say \"\"no\"\".\"\t\"Goodbye[CRLF]; end\"\t30\t{}-NO FACTION-\t\t\t\t\t\t\t\tFunction\tPC Long Blade\t>=\t25.00\tNot ID\tguard\t=\t0.00\t{}\t",
            "\t".repeat(6),
            "\t".repeat(12)
        )
    );
    assert!(rows[3].contains("\"Nothing new.\"\t\t\t\tFemale\t\t\"smithy\"\t"));
    // The text and the result are read; what else differs, a new response and a new topic are named.
    let to = t.replacen("Nothing new.", "Plenty.", 1).replacen("Goodbye[CRLF]; end", "Choice 1", 1).replacen("\t30\t", "\t50\t", 1)
        + "\"\"\t\"99\"\t\"\"\t\"Topic\"\t\"rumors\"\t\"New\"\t\r\n\"\"\t\"98\"\t\"\"\t\"Topic\"\t\"gossip\"\t\"New\"\t\r\n";
    let p = ed.table_plan(None, &to).unwrap();
    let v = p.view();
    assert_eq!((v["fields"].as_u64(), v["records"].as_u64(), v["problemCount"].as_u64()), (Some(2), Some(2), Some(3)), "{v}");
    assert!(v["problems"][0][2].as_str().unwrap().contains("disposition left as they are"), "{v}");
    ed.apply_table(p).unwrap();
    assert_eq!(ed.as_written(&ed.find("INFO", "10", None).unwrap())["script_text"], "Choice 1");
    assert_eq!(ed.as_written(&ed.find("INFO", "11", None).unwrap())["text"], "Plenty.");
    assert_eq!(ed.text_table(table_of("dialogue").unwrap(), true).1, 2);
}

#[test]
fn numbers_print_as_c_prints_them() {
    assert_eq!([0.125, 0.375, 1.0, -0.5, 0.0051, 1234567.0].map(|v| fixed(v, 2)), ["0.13", "0.38", "1.00", "-0.50", "0.01", "1234567.00"]);
    assert_eq!(fixed(f64::from(0.00277777f32), 4), "0.0028");
    assert_eq!((wrapped(-1, Width::Byte), wrapped(-1, Width::Word), wrapped(4294967295, Width::Long)), (255, 65535, -1));
}

#[test]
fn files_a_spreadsheet_saved_read_too() {
    assert_eq!(decode("\u{feff}a\tb".as_bytes()).unwrap(), "a\tb");
    assert_eq!(decode(&[b'a', 0xe9]).unwrap(), "a\u{e9}");
    assert_eq!(decode("a\u{e9}".as_bytes()).unwrap(), "a\u{e9}");
    assert!(decode(&[0xff, 0xfe, b'a', 0]).is_err() && decode(b"a\0b").is_err());
    let ed = editor(everything());
    let p = plan(&ed, "books", "BOOK\tb\t\t<BR>one[CRLF]two[CRLF]three\t0\t0\t26\t1\t0\n");
    assert_eq!((p["fields"].as_u64(), p["problemCount"].as_u64()), (Some(0), Some(0)), "{p}");
    assert_eq!(encode("a\u{e9}\u{4e2d}\r\n"), (vec![b'a', 0xe9, b'?', b'\r', b'\n'], 1));
}

#[test]
fn skills_and_effects_are_numbered_in_the_games_order() {
    assert_eq!(effects().len(), 143);
    let all = crate::gmst::by_number();
    let at = |n: &str| all.iter().position(|x| *x == n).unwrap();
    assert_eq!((all[at(FIRST_SKILL) + 26], all[at(FIRST_EFFECT) + 142]), ("sSkillHandtohand", "sEffectSummonCreature05"));
    // The two lists agree in the middle too.
    assert_eq!((effects()[14].as_str(), all[at(FIRST_EFFECT) + 14]), ("FireDamage", "sEffectFireDamage"));
    assert_eq!(FUNCTIONS.len(), crate::fields::filter_choices()["functions"].as_array().unwrap().len());
    assert_eq!((function_name("PcLongBlade"), function_name("WerewolfKills")), ("PC Long Blade", "PC Werewolf Kills"));
}
