//! A Morrowind save (`.ess`) written from Play's session: Play's "Export as Morrowind save"
//! (PLAY_PLAN.md P5, step 1 of the `.ess` plan, Static 2026-12-26 "Go on 77").
//!
//! Step 1 is the player and the globals, so the game can load you where you stand: the header
//! (the masters, `GMDT`), the globals (`GLOB`), the player's base record (`NPC_` named `player`),
//! the player's reference (`REFR` `PlayerSaveGame`: stats, skills, position), what the player
//! carries and wears (`NPCC`), the player record (`PCDT`: flags, bounty, birthsign, factions), the
//! current cell (`GAME`, and an interior's `CELL`). World changes (changed references, containers,
//! dead actors), the journal (`JOUR`, `QUES`, which name info ids that Play does not keep), kills,
//! stolen items, active spells, script locals, made potions and spells, the map and the screenshot
//! are later steps (PLAY_PLAN.md).
//!
//! The layouts are `save_ess`'s reader's and the tes3 fork's `SAVES.md` (format facts); what is not
//! known is left out or zero, and each such guess has a TODO.md line ("Play's .ess export") for the
//! Ghidra pass. The test reads every file back with `save_ess`.
//!
//! The snapshot is JSON (the page builds it, `95_wg_play_save.js` `essSnapshot`):
//! `{masters: [[name, size]], player: {name, race, class, sign, female, level, attributes: [8],
//! skills: [27], health: [cur, max], magicka: [..], fatigue: [..], spells: [id], items: [[id, n]],
//! equipped: [id], factions: [[id, rank]], bounty, suspended}, place: {cell, interior, pos: [3],
//! rot: [3]}, globals: [[name, kind, value]], hour, day}`. Every part may be missing.

use serde_json::Value;

fn sub(out: &mut Vec<u8>, tag: &[u8; 4], data: &[u8]) {
    out.extend_from_slice(tag);
    out.extend_from_slice(&(data.len() as u32).to_le_bytes());
    out.extend_from_slice(data);
}

fn rec(out: &mut Vec<u8>, tag: &[u8; 4], body: &[u8]) {
    out.extend_from_slice(tag);
    out.extend_from_slice(&(body.len() as u32).to_le_bytes());
    out.extend_from_slice(&[0; 8]);
    out.extend_from_slice(body);
}

/// `text` in `n` bytes, NUL-padded (cut to leave one NUL), in Windows-1252 as the game reads it.
fn fixed(text: &str, n: usize) -> Vec<u8> {
    let mut v = latin(text);
    v.truncate(n.saturating_sub(1));
    v.resize(n, 0);
    v
}

/// A string subrecord's bytes: the text and its NUL.
fn zstr(text: &str) -> Vec<u8> {
    let mut v = latin(text);
    v.push(0);
    v
}

/// The text as the game's single-byte strings: a character past U+00FF is `?` (Play's ids and
/// names are the load order's, read as Windows-1252, so this covers them but for 0x80..0x9F).
fn latin(text: &str) -> Vec<u8> {
    text.chars().map(|c| u8::try_from(u32::from(c)).unwrap_or(b'?')).collect()
}

fn floats(v: &[f32]) -> Vec<u8> {
    v.iter().flat_map(|f| f.to_le_bytes()).collect()
}

fn s<'a>(v: &'a Value, k: &str) -> &'a str {
    v.get(k).and_then(Value::as_str).unwrap_or("")
}
fn f(v: &Value, k: &str) -> Option<f32> {
    v.get(k).and_then(Value::as_f64).map(|x| x as f32).filter(|x| x.is_finite())
}
fn list<'a>(v: &'a Value, k: &str) -> &'a [Value] {
    v.get(k).and_then(Value::as_array).map(Vec::as_slice).unwrap_or(&[])
}
fn nums(v: &Value, k: &str) -> Vec<f32> {
    list(v, k).iter().map(|x| x.as_f64().unwrap_or(0.0) as f32).map(|x| if x.is_finite() { x } else { 0.0 }).collect()
}
/// A [current, maximum] pair, a missing maximum the current.
fn pair(v: &Value, k: &str) -> [f32; 2] {
    let n = nums(v, k);
    let cur = n.first().copied().unwrap_or(0.0);
    [cur, n.get(1).copied().unwrap_or(cur)]
}
fn byte(x: f32) -> u8 {
    x.round().clamp(0.0, 255.0) as u8
}

/// The save's bytes. Errors only for a snapshot that names no player.
pub fn write(snap: &Value) -> Result<Vec<u8>, String> {
    let p = snap.get("player").filter(|p| p.is_object()).ok_or("the snapshot has no player")?;
    let place = snap.get("place").cloned().unwrap_or(Value::Null);
    let cell = s(&place, "cell");
    let interior = place.get("interior").and_then(Value::as_bool).unwrap_or(false);
    let pos = nums(&place, "pos");
    let rot = nums(&place, "rot");
    let at = |v: &[f32], i| v.get(i).copied().unwrap_or(0.0);
    let health = pair(p, "health");
    let magicka = pair(p, "magicka");
    let fatigue = pair(p, "fatigue");
    let mut attributes = nums(p, "attributes");
    attributes.resize(8, 0.0);
    let mut skills = nums(p, "skills");
    skills.resize(27, 0.0);
    let name = s(p, "name");

    let mut records: Vec<u8> = Vec::new();
    let mut count = 0u32;
    let mut put = |tag: &[u8; 4], body: &[u8]| {
        rec(&mut records, tag, body);
        count += 1;
    };

    // The globals, in the order given, each as the game keeps it: the value as a float.
    for g in list(snap, "globals") {
        let (Some(n), kind, value) = (g.get(0).and_then(Value::as_str), g.get(1).and_then(Value::as_str).unwrap_or("f"), g.get(2).and_then(Value::as_f64).unwrap_or(0.0))
        else {
            continue;
        };
        if n.is_empty() {
            continue;
        }
        let kind = match kind {
            "s" | "short" => "s",
            "l" | "long" => "l",
            _ => "f",
        };
        let mut b = Vec::new();
        sub(&mut b, b"NAME", &zstr(n));
        sub(&mut b, b"FNAM", kind.as_bytes());
        sub(&mut b, b"FLTV", &(value as f32).to_le_bytes());
        put(b"GLOB", &b);
    }

    // The player's base record, in a plugin's layout (the reader's `player_base`): NPDT's level,
    // attributes and skills as bytes, the vitals as shorts.
    {
        let mut b = Vec::new();
        sub(&mut b, b"NAME", b"player\0");
        if !name.is_empty() {
            sub(&mut b, b"FNAM", &zstr(name));
        }
        if !s(p, "race").is_empty() {
            sub(&mut b, b"RNAM", &zstr(s(p, "race")));
        }
        if !s(p, "class").is_empty() {
            sub(&mut b, b"CNAM", &zstr(s(p, "class")));
        }
        let mut npdt = Vec::with_capacity(52);
        let level = f(p, "level").unwrap_or(1.0).round().clamp(1.0, 32767.0) as u16;
        npdt.extend_from_slice(&level.to_le_bytes());
        npdt.extend(attributes.iter().map(|a| byte(*a)));
        npdt.extend(skills.iter().map(|a| byte(*a)));
        npdt.push(0);
        for v in [health[1], magicka[1], fatigue[1]] {
            npdt.extend_from_slice(&(v.round().clamp(0.0, 65535.0) as u16).to_le_bytes());
        }
        npdt.extend_from_slice(&[50, 0, 0, 0]); // disposition, reputation, rank, a byte not read
        npdt.extend_from_slice(&0i32.to_le_bytes()); // gold: the player's is an item
        sub(&mut b, b"NPDT", &npdt);
        // FLAG: 0x1 female (the reader's); 0x8 and 0x10 as the reader's test save has them for the
        // player (TODO.md "Play's .ess export": the player's own flags in a real save).
        let female = p.get("female").and_then(Value::as_bool).unwrap_or(false);
        sub(&mut b, b"FLAG", &(0x18u32 | u32::from(female)).to_le_bytes());
        for sp in list(p, "spells").iter().filter_map(Value::as_str).filter(|x| !x.is_empty()) {
            sub(&mut b, b"NPCS", &fixed(sp, 32));
        }
        put(b"NPC_", &b);
    }

    // The player's reference: ACDT's vitals at +40, +48, +56, the carried weight at +72 and the
    // attributes at +80 (current then base), CHRD's 27 skills (current then base); DATA the place.
    {
        let mut acdt = vec![0u8; 144];
        acdt[40..48].copy_from_slice(&floats(&health));
        acdt[48..56].copy_from_slice(&floats(&magicka));
        acdt[56..64].copy_from_slice(&floats(&fatigue));
        let strength = attributes[0];
        acdt[72..80].copy_from_slice(&floats(&[f(p, "carried").unwrap_or(0.0), strength * 5.0]));
        for (i, a) in attributes.iter().enumerate() {
            acdt[80 + i * 8..88 + i * 8].copy_from_slice(&floats(&[*a, *a]));
        }
        let chrd: Vec<u8> = skills.iter().flat_map(|k| {
            let v = k.round() as i32;
            [v.to_le_bytes(), v.to_le_bytes()].concat()
        }).collect();
        let mut b = Vec::new();
        sub(&mut b, b"FRMR", &[0; 4]);
        sub(&mut b, b"NAME", b"PlayerSaveGame\0");
        sub(&mut b, b"ACDT", &acdt);
        sub(&mut b, b"CHRD", &chrd);
        sub(&mut b, b"DATA", &floats(&[at(&pos, 0), at(&pos, 1), at(&pos, 2), at(&rot, 0), at(&rot, 1), at(&rot, 2)]));
        put(b"REFR", &b);
    }

    // What the player carries (one NPCO a kind) and wears (WIDX: the item's index, no data group).
    {
        let mut b = Vec::new();
        sub(&mut b, b"NAME", b"PlayerSaveGame\0");
        sub(&mut b, b"NPDT", &[0; 8]);
        let mut ids: Vec<String> = Vec::new();
        for it in list(p, "items") {
            let (Some(id), n) = (it.get(0).and_then(Value::as_str), it.get(1).and_then(Value::as_i64).unwrap_or(0)) else { continue };
            if id.is_empty() || n <= 0 {
                continue;
            }
            sub(&mut b, b"NPCO", &[&(n.min(i64::from(i32::MAX)) as i32).to_le_bytes()[..], &fixed(id, 32)].concat());
            ids.push(id.to_ascii_lowercase());
        }
        for e in list(p, "equipped").iter().filter_map(Value::as_str) {
            if let Some(i) = ids.iter().position(|k| k.eq_ignore_ascii_case(e)) {
                sub(&mut b, b"WIDX", &[(i as u32).to_le_bytes(), u32::MAX.to_le_bytes()].concat());
            }
        }
        put(b"NPCC", &b);
    }

    // The player record: the flag word (PNAM, 212 bytes: only bit 0x400, the bounty suspended, is
    // known), the bounty (CNAM, left out at 0 as the game's writer does), the birthsign, the factions.
    {
        let mut b = Vec::new();
        let mut pnam = vec![0u8; 212];
        let flags: u32 = if p.get("suspended").and_then(Value::as_bool).unwrap_or(false) { 0x400 } else { 0 };
        pnam[..4].copy_from_slice(&flags.to_le_bytes());
        sub(&mut b, b"PNAM", &pnam);
        let bounty = f(p, "bounty").unwrap_or(0.0).round() as i32;
        if bounty != 0 {
            sub(&mut b, b"CNAM", &bounty.to_le_bytes());
        }
        if !s(p, "sign").is_empty() {
            sub(&mut b, b"BNAM", &zstr(s(p, "sign")));
        }
        for fa in list(p, "factions") {
            let (Some(id), rank) = (fa.get(0).and_then(Value::as_str), fa.get(1).and_then(Value::as_i64).unwrap_or(0)) else { continue };
            if id.is_empty() {
                continue;
            }
            let mut d = vec![0u8; 12];
            d[0] = rank.clamp(0, 255) as u8;
            d[8] = 0x1; // joined
            d.extend_from_slice(&fixed(id, 32));
            sub(&mut b, b"FNAM", &d);
        }
        put(b"PCDT", &b);
    }

    // An interior's own CELL (flag 0x1), which the reader takes the interior from.
    if interior && !cell.is_empty() {
        let mut b = Vec::new();
        sub(&mut b, b"NAME", &zstr(cell));
        sub(&mut b, b"DATA", &[&1u32.to_le_bytes()[..], &[0; 8]].concat());
        put(b"CELL", &b);
    }

    // The cell the player is in (GAME's GMDT: the name in the first 64 of 96 bytes).
    {
        let mut gmdt = fixed(cell, 64);
        gmdt.resize(96, 0);
        let mut b = Vec::new();
        sub(&mut b, b"GMDT", &gmdt);
        put(b"GAME", &b);
    }

    // The header: HEDR (version 1.3, file type 32, the record count), the masters with their sizes,
    // and GMDT (health, the hour, the cell, the day, the name; the three floats after the hour 0).
    let mut header = Vec::new();
    let hedr = [&1.3f32.to_le_bytes()[..], &32u32.to_le_bytes(), &fixed("", 32), &fixed("", 256), &count.to_le_bytes()].concat();
    sub(&mut header, b"HEDR", &hedr);
    for m in list(snap, "masters") {
        let (Some(n), size) = (m.get(0).and_then(Value::as_str), m.get(1).and_then(Value::as_u64).unwrap_or(0)) else { continue };
        if n.is_empty() {
            continue;
        }
        sub(&mut header, b"MAST", &zstr(n));
        sub(&mut header, b"DATA", &size.to_le_bytes());
    }
    let gmdt = [
        &floats(&[health[0], health[1], f(snap, "hour").unwrap_or(0.0), 0.0, 0.0, 0.0])[..],
        &fixed(cell, 64),
        &f(snap, "day").unwrap_or(0.0).to_le_bytes(),
        &fixed(name, 32),
    ]
    .concat();
    sub(&mut header, b"GMDT", &gmdt);

    let mut out = Vec::with_capacity(16 + header.len() + records.len());
    rec(&mut out, b"TES3", &header);
    out.extend_from_slice(&records);
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn snapshot() -> Value {
        json!({
            "masters": [["Morrowind.esm", 79837557], ["Mine.esp", 1200]],
            "player": {
                "name": "Oden Ilyas", "race": "Khajiit", "class": "Thief", "sign": "The Lady", "female": true, "level": 7,
                "attributes": [44, 50, 40, 60, 55, 45, 35, 30], "skills": (0..27).map(|i| 5 + i).collect::<Vec<_>>(),
                "health": [31.5, 80], "magicka": [12, 90], "fatigue": [150, 200],
                "spells": ["fireball", "Troll Strength"],
                "items": [["common_shirt_01", 1], ["Gold_001", 27], ["iron dagger", 1], ["gone", 0]],
                "equipped": ["common_shirt_01", "iron dagger", "not carried"],
                "factions": [["Fighters Guild", 3]], "bounty": 120, "suspended": true
            },
            "place": {"cell": "Seyda Neen, Census and Excise Office", "interior": true, "pos": [-1200.5, 3400, 512], "rot": [0, 0, 1.5]},
            "globals": [["DaysPassed", "s", 12], ["GameHour", "f", 9.5], ["PCRace", "l", 4], ["", "f", 1]],
            "hour": 9.5, "day": 12
        })
    }

    #[test]
    fn the_export_reads_back_as_the_same_player_globals_and_place() {
        let data = write(&snapshot()).unwrap();
        let save = crate::save_ess::read(&data).expect("an .ess the reader takes");
        assert_eq!(crate::save_ess::content_files(&save), ["Morrowind.esm", "Mine.esp"]);
        assert_eq!(save.header().unwrap().masters.iter().map(|(_, s)| *s).collect::<Vec<_>>(), [79837557, 1200]);
        let g = crate::save::game_state(&data).unwrap();
        assert_eq!(g.name, "Oden Ilyas");
        assert_eq!(g.globals, [("DaysPassed".to_string(), 's', 12.0), ("GameHour".to_string(), 'f', 9.5), ("PCRace".to_string(), 'l', 4.0)]);
        assert_eq!((g.bounty, g.pc_flags), (120, Some(0x400)));
        assert_eq!(g.inventory, [("common_shirt_01".to_string(), 1), ("Gold_001".to_string(), 27), ("iron dagger".to_string(), 1)]);
        assert_eq!(g.equipped, ["common_shirt_01", "iron dagger"]);
        assert_eq!(g.spells, ["fireball", "Troll Strength"]);
        assert_eq!(g.factions, [("Fighters Guild".to_string(), 3)]);
        let at = g.place.expect("a place");
        assert_eq!((at.cell.as_str(), at.interior), ("Seyda Neen, Census and Excise Office", Some(true)));
        assert_eq!((at.pos, at.rot), ([-1200.5, 3400.0, 512.0], [0.0, 0.0, 1.5]));
        let st = crate::save::player_stats(&data).unwrap();
        assert_eq!((st.attributes[3], st.skills[8], st.fatigue), (60.0, 13.0, (150.0, 200.0)));
        assert_eq!((st.health, st.magicka, st.level), (Some((31.5, 80.0)), Some((12.0, 90.0)), Some(7)));
        assert_eq!((st.race.as_deref(), st.class.as_deref(), st.female), (Some("Khajiit"), Some("Thief"), Some(true)));
        let gd = save.game_data().unwrap();
        assert_eq!((gd.current_health, gd.maximum_health, gd.game_hour, gd.day), (31.5, 80.0, 9.5, 12.0));
        // The fork models these records and writes them back as the same bytes.
        assert_eq!(save.to_bytes().unwrap(), data);
        // HEDR's record count is the records after the header.
        assert_eq!(save.header().unwrap().num_objects as usize, save.records.len() - 1);
    }

    #[test]
    fn an_exterior_has_no_cell_record_and_a_bare_player_still_writes() {
        let mut snap = snapshot();
        snap["place"] = json!({"cell": "Bitter Coast Region", "interior": false, "pos": [100, 200, 300]});
        let data = write(&snap).unwrap();
        let g = crate::save::game_state(&data).unwrap();
        let at = g.place.unwrap();
        assert_eq!((at.cell.as_str(), at.interior), ("Bitter Coast Region", None));
        let save = crate::save_ess::read(&data).unwrap();
        assert!(save.cells().next().is_none());
        // A player with nothing given: a level 1 nobody with nothing, nowhere.
        let bare = write(&json!({"player": {}})).unwrap();
        let st = crate::save::player_stats(&bare).unwrap();
        assert_eq!((st.level, st.skills.len()), (Some(1), 27));
        assert!(crate::save::game_state(&bare).unwrap().inventory.is_empty());
        assert!(write(&json!({})).is_err());
    }
}
