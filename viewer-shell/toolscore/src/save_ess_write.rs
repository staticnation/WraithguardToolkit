//! A Morrowind save (`.ess`) written from Play's session: Play's "Export as Morrowind save"
//! (PLAY_PLAN.md P5, step 1 of the `.ess` plan, Static 2026-12-26 "Go on 77").
//!
//! Step 1 is the player and the globals, so the game can load you where you stand: the header
//! (the save's name, the masters, `GMDT`), the globals (`GLOB`), a class made in Play (`CLAS`), the
//! player's base record (`NPC_` named `player`), what the player carries and wears (`NPCC`), the
//! player's reference (`REFR` `PlayerSaveGame`: stats, skills, position), the player record (`PCDT`:
//! the switches, skill and level progress, bounty, birthsign, factions, topics, Mark, quick keys) and
//! the current cell with the weather (`GAME`). World changes (changed references, containers, dead
//! actors), the journal (`JOUR`, `QUES`, which name info ids that Play does not keep), kills, stolen
//! items, active spells, script locals, made potions and spells, the map and the screenshot are later
//! steps (PLAY_PLAN.md).
//!
//! Every layout and the order are read in the unpatched Morrowind.exe, its save writer and its loader
//! (cs-ghidra/records_and_files.md 11, with the addresses). What the order must keep: `NPCC` before
//! `REFR` (the reference takes the object `PlayerSaveGame`, and one with no object crashes the load),
//! `ACDT` before `CHRD` (it makes the player), `REFR` before `PCDT` (skipped with no player yet).
//! The test reads every file back with `save_ess`.
//!
//! The snapshot is JSON (the page builds it, `95_wg_play_save.js` `essSnapshot`):
//! `{name, masters: [[name, size]], player: {name, race, class, classDef: {name, attributes: [2],
//! spec, major: [5], minor: [5], desc}, sign, head, hair, female, level, reputation, attributes: [8],
//! skills: [27], health: [cur, max], magicka: [..], fatigue: [..], magickaMult, resist: [24],
//! progress: [27], levelProgress, attrCount: [8], specCount: [3], spells: [id], items: [[id, n,
//! name]], equipped: [id], factions: [[id, rank, reputation, flags]], topics: [id], quick: [[kind,
//! id]], mark: {cell, grid, pos, rot}, off: [switch], bounty, suspended, third}, place: {cell,
//! interior, grid: [2], known, pos: [3], rot: [3]}, weather: {now, next, blend}, globals: [[name,
//! kind, value]], hour, day, month, year, days}`. Every part may be missing.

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

/// Windows-1252's own characters at 0x80..0x9F (0 where it has none).
const CP1252: [u32; 32] = [
    0x20AC, 0, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030, 0x0160, 0x2039, 0x0152, 0, 0x017D, 0, 0, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022,
    0x2013, 0x2014, 0x02DC, 0x2122, 0x0161, 0x203A, 0x0153, 0, 0x017E, 0x0178,
];

/// The text as the game's single-byte strings (Windows-1252, as the load order is read); a character
/// it has not is `?`.
fn latin(text: &str) -> Vec<u8> {
    let one = |c: char| {
        let c = u32::from(c);
        let special = CP1252.iter().position(|k| *k == c && c != 0).and_then(|i| u8::try_from(0x80 + i).ok());
        special.or_else(|| u8::try_from(c).ok()).unwrap_or(b'?')
    };
    text.chars().map(one).collect()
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
/// `n` numbers of a list, a missing one 0.
fn some(v: &Value, k: &str, n: usize) -> Vec<f32> {
    let mut out = nums(v, k);
    out.resize(n, 0.0);
    out
}
fn yes(v: &Value, k: &str) -> bool {
    v.get(k).and_then(Value::as_bool).unwrap_or(false)
}
fn ints(v: &[i32]) -> Vec<u8> {
    v.iter().flat_map(|f| f.to_le_bytes()).collect()
}
/// The two numbers of a grid square.
fn grid(v: &Value) -> [i32; 2] {
    let g = nums(v, "grid");
    [0, 1].map(|i| g.get(i).copied().unwrap_or(0.0) as i32)
}

/// The id the game gives a class made in character creation; the player's record names it.
pub const MADE_CLASS: &str = "NEWCLASSID_CHARGEN";

/// `PCDT`'s flag for each switch a script turns off (`MACP::save` 0x566770).
const SWITCHES: [(&str, u32); 9] = [
    ("viewswitch", 0x1),
    ("controls", 0x4),
    ("jumping", 0x1000),
    ("looking", 0x2000),
    ("vanity", 0x4000),
    ("fighting", 0x8000),
    ("magic", 0x1_0000),
    ("teleport", 0x4_0000),
    ("levitation", 0x8_0000),
];

/// The carried things in the order the game keeps the player's: by name, then by id, compared with no
/// case (`game_inventorySort` 0x5dfc40). The game sorts them as it loads and a `WIDX` counts in that
/// order, so an order of our own would dress the player in the wrong things. A thing given twice is one.
fn carried(p: &Value) -> Vec<(String, i32)> {
    let mut out: Vec<(Vec<u8>, Vec<u8>, String, i32)> = Vec::new();
    for it in list(p, "items") {
        let (Some(id), n) = (it.get(0).and_then(Value::as_str), it.get(1).and_then(Value::as_i64).unwrap_or(0)) else { continue };
        if id.is_empty() || n <= 0 {
            continue;
        }
        let n = n.min(i64::from(i32::MAX)) as i32;
        let key = latin(id).to_ascii_lowercase();
        if let Some(e) = out.iter_mut().find(|e| e.1 == key) {
            e.3 = e.3.saturating_add(n);
            continue;
        }
        let name = it.get(2).and_then(Value::as_str).unwrap_or(id);
        out.push((latin(name).to_ascii_lowercase(), key, id.to_string(), n));
    }
    out.sort();
    out.into_iter().map(|(_, _, id, n)| (id, n)).collect()
}

/// The save's bytes. Errors only for a snapshot that names no player.
pub fn write(snap: &Value) -> Result<Vec<u8>, String> {
    let p = snap.get("player").filter(|p| p.is_object()).ok_or("the snapshot has no player")?;
    let place = snap.get("place").cloned().unwrap_or(Value::Null);
    let cell = s(&place, "cell");
    let interior = yes(&place, "interior");
    let pos = some(&place, "pos", 3);
    let rot = some(&place, "rot", 3);
    // The outside square: the one given, else the one under the position.
    let square = match place.get("grid") {
        Some(g) if g.is_array() => grid(&place),
        _ => [0, 1].map(|i| (pos[i] / 8192.0).floor() as i32),
    };
    let square = if interior { [0, 0] } else { square };
    // Under 1 the game takes the player for dead as it loads.
    let health = pair(p, "health").map(|v| v.max(1.0));
    let magicka = pair(p, "magicka");
    let fatigue = pair(p, "fatigue");
    let attributes = some(p, "attributes", 8);
    let skills = some(p, "skills", 27);
    let name = s(p, "name");
    let made = p.get("classDef").filter(|c| c.is_object());
    let class = if made.is_some() { MADE_CLASS } else { s(p, "class") };
    let hour = f(snap, "hour").unwrap_or(0.0);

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

    // A class made in Play: a plugin's record under the game's own id for one. Without it the player
    // would load as the first class of the load order (0x4d7060).
    if let Some(c) = made {
        let ten = |k: &str| some(c, k, 5);
        let (favored, minor, major) = (some(c, "attributes", 2), ten("minor"), ten("major"));
        let mut cldt = vec![favored[0] as i32, favored[1] as i32, f(c, "spec").unwrap_or(0.0) as i32];
        for (a, b) in minor.iter().zip(&major) {
            cldt.extend([*a as i32, *b as i32]);
        }
        cldt.extend([0, 0]); // playable, auto-calculated services
        let mut b = Vec::new();
        sub(&mut b, b"NAME", &zstr(MADE_CLASS));
        sub(&mut b, b"FNAM", &zstr(Some(s(c, "name")).filter(|n| !n.is_empty()).unwrap_or("Custom")));
        sub(&mut b, b"CLDT", &ints(&cldt));
        if !s(c, "desc").is_empty() {
            sub(&mut b, b"DESC", &latin(s(c, "desc")));
        }
        put(b"CLAS", &b);
    }

    // The player's base record, in a plugin's layout: NPDT's level, attributes and skills as bytes, the
    // vitals as shorts. It takes the place of the load order's, so its head and hair must be in it.
    {
        let mut b = Vec::new();
        sub(&mut b, b"NAME", b"player\0");
        if !name.is_empty() {
            sub(&mut b, b"FNAM", &zstr(name));
        }
        if !s(p, "race").is_empty() {
            sub(&mut b, b"RNAM", &zstr(s(p, "race")));
        }
        if !class.is_empty() {
            sub(&mut b, b"CNAM", &zstr(class));
        }
        sub(&mut b, b"ANAM", b"\0"); // no faction
        for (tag, key) in [(b"BNAM", "head"), (b"KNAM", "hair")] {
            if !s(p, key).is_empty() {
                sub(&mut b, tag, &zstr(s(p, key)));
            }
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
        // FLAG: 0x8 a base record (not a clone) and 0x1 female, as the game's own saves have it. The
        // loader drops auto-calculate (0x10) from the player's.
        sub(&mut b, b"FLAG", &(0x8u32 | u32::from(yes(p, "female"))).to_le_bytes());
        for sp in list(p, "spells").iter().filter_map(Value::as_str).filter(|x| !x.is_empty()) {
            sub(&mut b, b"NPCS", &fixed(sp, 32));
        }
        put(b"NPC_", &b);
    }

    // What the player carries (one NPCO a kind) and wears (WIDX: the item's place, no data of its own:
    // the game gives a worn thing new data). NPDT: disposition, reputation, the clone's number.
    {
        let mut b = Vec::new();
        sub(&mut b, b"NAME", b"PlayerSaveGame\0");
        sub(&mut b, b"NPDT", &[50, 0, byte(f(p, "reputation").unwrap_or(0.0)), 0, 0, 0, 0, 0]);
        let items = carried(p);
        for (id, n) in &items {
            sub(&mut b, b"NPCO", &[&n.to_le_bytes()[..], &fixed(id, 32)].concat());
        }
        for e in list(p, "equipped").iter().filter_map(Value::as_str) {
            if let Some(i) = items.iter().position(|(k, _)| k.eq_ignore_ascii_case(e)) {
                sub(&mut b, b"WIDX", &[(i as u32).to_le_bytes(), u32::MAX.to_le_bytes()].concat());
            }
        }
        put(b"NPCC", &b);
    }

    // An outside square with no record in the load order gets one here, as the game's own save of it has:
    // the loader makes the cell (0x4bd670).
    if !interior && !place.get("known").and_then(Value::as_bool).unwrap_or(true) {
        let mut b = Vec::new();
        sub(&mut b, b"NAME", b"\0");
        sub(&mut b, b"DATA", &ints(&[0, square[0], square[1]]));
        put(b"CELL", &b);
    }

    // The player's reference. ACDT, 264 bytes (`MACT::save` 0x51ffc0, read back by 0x5213c0).
    {
        let mut acdt = vec![0u8; 264];
        let mut at = |o: usize, v: &[u8]| acdt[o..o + v.len()].copy_from_slice(v);
        at(12, &0x200u32.to_le_bytes()); // standing, nothing drawn
        // With no breath held this goes into the whole game's step-down height, which is 64.
        at(16, &64.0f32.to_le_bytes());
        at(36, &(-1i32).to_le_bytes()); // no reason to fight
        at(40, &floats(&health));
        at(48, &floats(&fatigue));
        at(56, &floats(&magicka));
        // The most magicka is worked out again at the load: intelligence x this.
        let mult = f(p, "magickaMult").filter(|m| *m > 0.0).unwrap_or_else(|| if attributes[1] > 0.0 && magicka[1] > 0.0 { magicka[1] / attributes[1] } else { 1.0 });
        at(64, &floats(&[mult, mult]));
        at(72, &floats(&[f(p, "carried").unwrap_or(0.0), attributes[0] * 5.0]));
        for (i, a) in attributes.iter().enumerate() {
            at(80 + i * 8, &floats(&[*a, *a]));
        }
        // The 24 effect slots (resistances and the rest), then fight, flee, hello and alarm.
        let mut effects: Vec<i32> = some(p, "resist", 24).iter().map(|v| v.round() as i32).collect();
        effects.extend([30, 30, 30, 0]);
        at(144, &ints(&effects));
        let chrd: Vec<i32> = skills.iter().flat_map(|k| [k.round() as i32; 2]).collect();
        let mut b = Vec::new();
        sub(&mut b, b"FRMR", &[0; 4]); // read and not used
        sub(&mut b, b"NAME", b"PlayerSaveGame\0");
        sub(&mut b, b"ACDT", &acdt);
        sub(&mut b, b"CHRD", &ints(&chrd));
        sub(&mut b, b"ND3D", &[0]);
        sub(&mut b, b"DATA", &floats(&[pos[0], pos[1], pos[2], rot[0], rot[1], rot[2]]));
        put(b"REFR", &b);
    }

    // The player record (`MACP::save` 0x566770, `MACP::load` 0x567040).
    {
        let mut b = Vec::new();
        for t in list(p, "topics").iter().filter_map(Value::as_str).filter(|x| !x.is_empty()) {
            sub(&mut b, b"DNAM", &zstr(t));
        }
        // The Mark: its cell before PNAM, which holds the place.
        let mark = p.get("mark").filter(|m| m.is_object() && !s(m, "cell").is_empty());
        if let Some(m) = mark {
            sub(&mut b, b"MNAM", &zstr(s(m, "cell")));
        }
        let mut pnam = vec![0u8; 212];
        let mut at = |o: usize, v: &[u8]| pnam[o..o + v.len()].copy_from_slice(v);
        let mut flags = 0u32;
        for name in list(p, "off").iter().filter_map(Value::as_str) {
            flags |= SWITCHES.iter().find(|(k, _)| *k == name).map_or(0, |(_, bit)| *bit);
        }
        if yes(p, "suspended") {
            flags |= 0x400;
        }
        if yes(p, "third") {
            flags |= 0x2_0000;
        }
        at(0, &flags.to_le_bytes());
        at(4, &[byte(f(p, "levelProgress").unwrap_or(0.0))]);
        at(8, &floats(&some(p, "progress", 27)));
        at(116, &some(p, "attrCount", 8).iter().map(|v| byte(*v)).collect::<Vec<_>>());
        if let Some(m) = mark {
            let (mp, g) = (some(m, "pos", 3), grid(m));
            at(144, &floats(&[mp[0], mp[1], mp[2], f(m, "rot").unwrap_or(0.0)]));
            at(160, &ints(&g));
        }
        // The look up and down, a rotation: level. All zero would leave the camera none.
        at(172, &floats(&[1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0]));
        at(208, &some(p, "specCount", 3).iter().map(|v| byte(*v)).collect::<Vec<_>>());
        sub(&mut b, b"PNAM", &pnam);
        // Where the player last stood, 30 places (the first of them the one now), and the last one used.
        let mut snam = floats(&pos);
        snam.resize(360, 0);
        sub(&mut b, b"SNAM", &snam);
        sub(&mut b, b"NAM9", &[0; 4]);
        let bounty = f(p, "bounty").unwrap_or(0.0).round() as i32;
        if bounty != 0 {
            sub(&mut b, b"CNAM", &bounty.to_le_bytes());
        }
        if !s(p, "sign").is_empty() {
            sub(&mut b, b"BNAM", &zstr(s(p, "sign")));
        }
        // The outside square stood in and the one the land is loaded round; a room's are not known.
        if !interior {
            sub(&mut b, b"ENAM", &ints(&square));
            sub(&mut b, b"LNAM", &ints(&square));
        }
        // Each faction that knows the player: rank, reputation, flags (0x1 joined, 0x2 expelled), id.
        for fa in list(p, "factions") {
            let Some(id) = fa.get(0).and_then(Value::as_str).filter(|x| !x.is_empty()) else { continue };
            let n = |i: usize, d: i64| fa.get(i).and_then(Value::as_i64).unwrap_or(d).clamp(i64::from(i32::MIN), i64::from(i32::MAX)) as i32;
            let mut d = ints(&[n(1, 0).max(0), n(2, 0), n(3, 1) & 3]);
            d.extend_from_slice(&fixed(id, 32));
            sub(&mut b, b"FNAM", &d);
        }
        // The ten quick keys: the kind (1 an item, 2 magic, an enchanted item's too), the id, no item data.
        let mut keys = vec![0u8; 400];
        for (i, slot) in keys.as_chunks_mut::<40>().0.iter_mut().enumerate() {
            slot[36..40].copy_from_slice(&u32::MAX.to_le_bytes());
            let q = list(p, "quick").get(i);
            let (Some(kind), Some(id)) = (q.and_then(|q| q.get(0)).and_then(Value::as_u64), q.and_then(|q| q.get(1)).and_then(Value::as_str)) else { continue };
            if !id.is_empty() {
                slot[0] = kind as u8;
                slot[1..33].copy_from_slice(&fixed(id, 32));
            }
        }
        sub(&mut b, b"KNAM", &keys);
        put(b"PCDT", &b);
    }

    // The cell the player is in and the weather (`saveGame2` 0x4bbc30, read at 0x4bd670). The name must be
    // one the game gives a cell of the load order, or the player is put at a Divine Intervention marker;
    // outside, the square then says which.
    {
        let w = snap.get("weather").cloned().unwrap_or(Value::Null);
        let kind = |k: &str| f(&w, k).filter(|v| (0.0..10.0).contains(v)).map_or(-1, |v| v as i32);
        let mut gmdt = fixed(cell, 64);
        gmdt.extend(ints(&[square[0], square[1], kind("now"), kind("next")]));
        gmdt.extend([(f(&w, "blend").unwrap_or(0.0) * 100.0).clamp(1.0, 99.0) as u8, 0, 0, 0]);
        // When the weather next changes: the hour, and the midnights before it. Play does not keep its
        // own, so twelve hours on.
        let change = hour + 12.0;
        gmdt.extend(floats(&[change % 24.0]));
        gmdt.extend(ints(&[i32::from(change >= 24.0)]));
        gmdt.extend([0; 4]); // the red moon
        let mut b = Vec::new();
        sub(&mut b, b"GMDT", &gmdt);
        put(b"GAME", &b);
    }

    // The header (`TES3File::writeSaveHeader` 0x4b54a0): HEDR (version 1.3, file type 32, the name the load
    // menu lists, the record count), the masters with their sizes, and GMDT (health, the hour, day, month
    // and year, the cell, the days passed, the name).
    let mut header = Vec::new();
    let title = Some(s(snap, "name")).filter(|n| !n.is_empty()).unwrap_or(name);
    let hedr = [&1.3f32.to_le_bytes()[..], &32u32.to_le_bytes(), &fixed("", 32), &fixed(title, 256), &count.to_le_bytes()].concat();
    sub(&mut header, b"HEDR", &hedr);
    for m in list(snap, "masters") {
        let (Some(n), size) = (m.get(0).and_then(Value::as_str), m.get(1).and_then(Value::as_u64).unwrap_or(0)) else { continue };
        if n.is_empty() {
            continue;
        }
        sub(&mut header, b"MAST", &zstr(n));
        sub(&mut header, b"DATA", &size.to_le_bytes());
    }
    let date = |k: &str| f(snap, k).unwrap_or(0.0);
    let gmdt = [&floats(&[health[0], health[1], hour, date("day"), date("month"), date("year")])[..], &fixed(cell, 64), &date("days").to_le_bytes(), &fixed(name, 32)].concat();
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
    use tes3::esp::save::{RawSubrecord, SaveFile};

    fn snapshot() -> Value {
        json!({
            "name": "Before the guild",
            "masters": [["Morrowind.esm", 79837557], ["Mine.esp", 1200]],
            "player": {
                "name": "Oden Ilyas", "race": "Khajiit", "class": "Thief", "sign": "The Lady", "female": true, "level": 7, "reputation": 4,
                "head": "b_n_khajiit_f_head_01", "hair": "b_n_khajiit_f_hair01",
                "attributes": [44, 50, 40, 60, 55, 45, 35, 30], "skills": (0..27).map(|i| 5 + i).collect::<Vec<_>>(),
                "health": [31.5, 80], "magicka": [12, 75], "fatigue": [150, 189],
                "resist": [0, 0, 0, 75], "progress": [1.5, 0, 12], "levelProgress": 6, "attrCount": [2, 0, 0, 4], "specCount": [1, 0, 5],
                "spells": ["fireball", "Troll Strength"],
                "items": [["iron dagger", 1, "Iron Dagger"], ["Gold_001", 27, "Gold"], ["common_shirt_01", 1, "Common Shirt"], ["gone", 0, "Gone"], ["key_b", 1, "gold"]],
                "equipped": ["common_shirt_01", "iron dagger", "not carried"],
                "factions": [["Fighters Guild", 3, 12, 1], ["Mages Guild", 0, 2, 3], ["Temple", 0, -5, 0]],
                "topics": ["background", "latest rumors"], "quick": [null, [1, "iron dagger"], [2, "fireball"]],
                "mark": {"cell": "Balmora", "grid": [-3, -2], "pos": [-20000, -15000, 900], "rot": 0.5},
                "off": ["jumping", "teleport", "rest"], "third": true, "bounty": 120, "suspended": true
            },
            "place": {"cell": "Seyda Neen, Census and Excise Office", "interior": true, "pos": [-1200.5, 3400, 512], "rot": [0, 0, 1.5]},
            "weather": {"now": 4, "next": 5, "blend": 0.25},
            "globals": [["DaysPassed", "s", 12], ["GameHour", "f", 9.5], ["PCRace", "l", 4], ["", "f", 1]],
            "hour": 9.5, "day": 28, "month": 7, "year": 427, "days": 12
        })
    }

    fn open(data: &[u8]) -> SaveFile {
        crate::save_ess::read(data).expect("an .ess the reader takes")
    }
    /// The subrecords of the first record of a tag, and all the tags in order.
    fn subs(save: &SaveFile, tag: &[u8; 4]) -> Vec<RawSubrecord> {
        let data = save.to_bytes().unwrap();
        let mut at = 0;
        while at < data.len() {
            let n = u32::from_le_bytes(data[at + 4..at + 8].try_into().unwrap()) as usize;
            if &data[at..at + 4] == tag {
                let (mut out, mut i, body) = (vec![], 0, &data[at + 16..at + 16 + n]);
                while i < n {
                    let m = u32::from_le_bytes(body[i + 4..i + 8].try_into().unwrap()) as usize;
                    out.push(RawSubrecord::new(body[i..i + 4].try_into().unwrap(), body[i + 8..i + 8 + m].to_vec()));
                    i += 8 + m;
                }
                return out;
            }
            at += 16 + n;
        }
        vec![]
    }
    fn part<'a>(subs: &'a [RawSubrecord], tag: &[u8; 4]) -> &'a [u8] {
        &subs.iter().find(|s| &s.tag == tag).unwrap_or_else(|| panic!("no {}", String::from_utf8_lossy(tag))).data
    }
    fn fl(b: &[u8], at: usize) -> f32 {
        f32::from_le_bytes(b[at..at + 4].try_into().unwrap())
    }
    fn int(b: &[u8], at: usize) -> i32 {
        i32::from_le_bytes(b[at..at + 4].try_into().unwrap())
    }

    #[test]
    fn the_export_reads_back_as_the_same_player_globals_and_place() {
        let data = write(&snapshot()).unwrap();
        let save = open(&data);
        assert_eq!(crate::save_ess::content_files(&save), ["Morrowind.esm", "Mine.esp"]);
        assert_eq!(save.header().unwrap().masters.iter().map(|(_, s)| *s).collect::<Vec<_>>(), [79837557, 1200]);
        let g = crate::save::game_state(&data).unwrap();
        assert_eq!(g.name, "Oden Ilyas");
        assert_eq!(g.globals, [("DaysPassed".to_string(), 's', 12.0), ("GameHour".to_string(), 'f', 9.5), ("PCRace".to_string(), 'l', 4.0)]);
        assert_eq!((g.bounty, g.pc_flags), (120, Some(0x400 | 0x1000 | 0x2_0000 | 0x4_0000)));
        // The game's order: by name with no case, then by id; what is worn counts in it.
        assert_eq!(g.inventory, [("common_shirt_01".to_string(), 1), ("Gold_001".to_string(), 27), ("key_b".to_string(), 1), ("iron dagger".to_string(), 1)]);
        assert_eq!(g.equipped, ["common_shirt_01", "iron dagger"]);
        assert_eq!(g.spells, ["fireball", "Troll Strength"]);
        assert_eq!(g.factions, [("Fighters Guild".to_string(), 3), ("Mages Guild".to_string(), 0)]);
        let at = g.place.expect("a place");
        // No CELL of a room: the loader would take its flags for the room's (the water, no sleeping).
        assert_eq!((at.cell.as_str(), at.interior), ("Seyda Neen, Census and Excise Office", None));
        assert_eq!((at.pos, at.rot), ([-1200.5, 3400.0, 512.0], [0.0, 0.0, 1.5]));
        let st = crate::save::player_stats(&data).unwrap();
        assert_eq!((st.attributes[3], st.skills[8], st.fatigue), (60.0, 13.0, (150.0, 189.0)));
        assert_eq!((st.health, st.magicka, st.level), (Some((31.5, 80.0)), Some((12.0, 75.0)), Some(7)));
        assert_eq!((st.race.as_deref(), st.class.as_deref(), st.female), (Some("Khajiit"), Some("Thief"), Some(true)));
        // The header's GMDT: health, hour, day, month, year, cell, days passed, name.
        let head = subs(&save, b"TES3");
        let gmdt = part(&head, b"GMDT");
        assert_eq!([0, 4, 8, 12, 16, 20, 88].map(|o| fl(gmdt, o)), [31.5, 80.0, 9.5, 28.0, 7.0, 427.0, 12.0]);
        assert!(part(&head, b"HEDR")[40..].starts_with(b"Before the guild\0"));
        // The fork models these records and writes them back as the same bytes.
        assert_eq!(save.to_bytes().unwrap(), data);
        // HEDR's record count is the records after the header.
        assert_eq!(save.header().unwrap().num_objects as usize, save.records.len() - 1);
    }

    #[test]
    fn the_records_come_in_the_order_the_loader_needs() {
        let mut snap = snapshot();
        snap["player"]["classDef"] = json!({"name": "Freeloader", "attributes": [0, 4], "spec": 2, "major": [23, 1, 8, 15, 5], "minor": [12, 13, 14, 9, 16], "desc": "Takes it easy."});
        let save = open(&write(&snap).unwrap());
        let tags: Vec<String> = save.records.iter().map(|r| String::from_utf8_lossy(&r.tag()).into_owned()).filter(|t| t != "GLOB").collect();
        assert_eq!(tags, ["TES3", "CLAS", "NPC_", "NPCC", "REFR", "PCDT", "GAME"]);
        let tag = |t: &[u8; 4]| subs(&save, t).iter().map(|s| String::from_utf8_lossy(&s.tag).into_owned()).collect::<Vec<_>>();
        assert_eq!(tag(b"REFR"), ["FRMR", "NAME", "ACDT", "CHRD", "ND3D", "DATA"]);
        assert_eq!(tag(b"PCDT"), ["DNAM", "DNAM", "MNAM", "PNAM", "SNAM", "NAM9", "CNAM", "BNAM", "FNAM", "FNAM", "FNAM", "KNAM"]);
        // The class made in Play: the game's own id for one, in CLAS and in the player's record.
        let class = subs(&save, b"CLAS");
        assert_eq!(part(&class, b"NAME"), b"NEWCLASSID_CHARGEN\0");
        let cldt: Vec<i32> = (0..15).map(|i| int(part(&class, b"CLDT"), i * 4)).collect();
        assert_eq!(cldt, [0, 4, 2, 12, 23, 13, 1, 14, 8, 9, 15, 16, 5, 0, 0]);
        let npc = subs(&save, b"NPC_");
        assert_eq!((part(&npc, b"CNAM"), int(part(&npc, b"FLAG"), 0)), (&b"NEWCLASSID_CHARGEN\0"[..], 0x9));
        assert_eq!(part(&npc, b"BNAM"), b"b_n_khajiit_f_head_01\0");
    }

    #[test]
    fn the_player_s_numbers_stand_where_the_game_reads_them() {
        let save = open(&write(&snapshot()).unwrap());
        let refr = subs(&save, b"REFR");
        let acdt = part(&refr, b"ACDT");
        assert_eq!((acdt.len(), part(&refr, b"CHRD").len()), (264, 216));
        // Health, fatigue, magicka; the step-down height; magicka's multiplier (75 of 50 intelligence); the weight.
        assert_eq!([40, 44, 48, 52, 56, 60, 16, 64, 68, 76].map(|o| fl(acdt, o)), [31.5, 80.0, 150.0, 189.0, 12.0, 75.0, 64.0, 1.5, 1.5, 220.0]);
        assert_eq!([12, 36, 156, 240, 244, 248, 252].map(|o| int(acdt, o)), [0x200, -1, 75, 30, 30, 30, 0]);
        let pcdt = subs(&save, b"PCDT");
        let pnam = part(&pcdt, b"PNAM");
        assert_eq!((pnam.len(), pnam[4], fl(pnam, 8), fl(pnam, 16)), (212, 6, 1.5, 12.0));
        assert_eq!((&pnam[116..124], &pnam[208..211]), (&[2, 0, 0, 4, 0, 0, 0, 0][..], &[1, 0, 5][..]));
        assert_eq!(([144, 148, 152, 156].map(|o| fl(pnam, o)), int(pnam, 160), int(pnam, 164)), ([-20000.0, -15000.0, 900.0, 0.5], -3, -2));
        assert_eq!([172, 188, 192, 204].map(|o| fl(pnam, o)), [1.0, 1.0, 0.0, 1.0]);
        assert_eq!(fl(part(&pcdt, b"SNAM"), 0), -1200.5);
        let keys = part(&pcdt, b"KNAM");
        assert_eq!((keys.len(), keys[0], keys[40], &keys[41..53], keys[80], int(keys, 36)), (400, 0, 1, &b"iron dagger\0"[..], 2, -1));
        let ranks: Vec<[i32; 3]> = pcdt.iter().filter(|s| &s.tag == b"FNAM").map(|s| [0, 4, 8].map(|o| int(&s.data, o))).collect();
        assert_eq!(ranks, [[3, 12, 1], [0, 2, 3], [0, -5, 0]]);
        assert_eq!(part(&subs(&save, b"NPCC"), b"NPDT"), [50, 0, 4, 0, 0, 0, 0, 0]);
        // The weather: rain going to thunder, and the next change at half past nine in the evening.
        let game = subs(&save, b"GAME");
        let gmdt = part(&game, b"GMDT");
        assert_eq!((gmdt.len(), [64, 68, 72, 76, 88].map(|o| int(gmdt, o)), gmdt[80], fl(gmdt, 84)), (96, [0, 0, 4, 5, 0], 25, 21.5));
    }

    #[test]
    fn an_exterior_names_its_square_and_a_bare_player_still_writes() {
        let mut snap = snapshot();
        snap["place"] = json!({"cell": "Bitter Coast Region", "interior": false, "pos": [-9000, 70000, 300]});
        snap["hour"] = json!(20);
        let data = write(&snap).unwrap();
        let at = crate::save::game_state(&data).unwrap().place.unwrap();
        assert_eq!((at.cell.as_str(), at.interior), ("Bitter Coast Region", None));
        let save = open(&data);
        assert!(save.cells().next().is_none());
        let game = subs(&save, b"GAME");
        let gmdt = part(&game, b"GMDT");
        assert_eq!(([64, 68, 88].map(|o| int(gmdt, o)), fl(gmdt, 84)), ([-2, 8, 1], 8.0));
        let pcdt = subs(&save, b"PCDT");
        assert_eq!((int(part(&pcdt, b"ENAM"), 0), int(part(&pcdt, b"LNAM"), 4)), (-2, 8));
        // A square the load order has no record of: the save brings one.
        snap["place"]["known"] = json!(false);
        let save = open(&write(&snap).unwrap());
        let cell = subs(&save, b"CELL");
        assert_eq!((part(&cell, b"NAME"), [0, 4, 8].map(|o| int(part(&cell, b"DATA"), o))), (&b"\0"[..], [0, -2, 8]));
        // A player with nothing given: a level 1 nobody with nothing, nowhere, and not dead.
        let bare = write(&json!({"player": {}})).unwrap();
        let st = crate::save::player_stats(&bare).unwrap();
        assert_eq!((st.level, st.skills.len(), st.health), (Some(1), 27, Some((1.0, 1.0))));
        assert!(crate::save::game_state(&bare).unwrap().inventory.is_empty());
        assert!(write(&json!({})).is_err());
    }

    #[test]
    fn text_is_the_game_s_code_page() {
        assert_eq!(latin("L\u{2019}\u{e9}t\u{e9} \u{20ac} \u{416}"), b"L\x92\xe9t\xe9 \x80 ?");
    }

    /// The writer's layouts against a real save (not in the repository): `WG_ESS_SAMPLE=path`.
    #[test]
    fn a_real_save_has_the_same_shapes() {
        let Ok(path) = std::env::var("WG_ESS_SAMPLE") else { return };
        let data = std::fs::read(path).unwrap();
        let (real, ours) = (open(&data), open(&write(&snapshot()).unwrap()));
        for (rec, tags) in [
            (b"REFR", &[b"FRMR", b"NAME", b"ACDT", b"CHRD", b"ND3D", b"DATA"][..]),
            (b"PCDT", &[b"PNAM", b"SNAM", b"NAM9", b"KNAM"][..]),
            (b"GAME", &[b"GMDT"][..]),
        ] {
            let (a, b) = (subs(&real, rec), subs(&ours, rec));
            for tag in tags {
                assert_eq!(part(&a, tag).len(), part(&b, tag).len(), "{}", String::from_utf8_lossy(*tag));
            }
        }
        // The game's own order of the player's things is by name, so only the worn things' count is checked here.
        let st = crate::save::player_stats(&data).unwrap();
        let a = subs(&real, b"REFR");
        let acdt = part(&a, b"ACDT");
        let now = |i: usize| fl(acdt, 80 + i * 8);
        assert!((st.fatigue.1 - (now(0) + now(2) + now(3) + now(5))).abs() < 0.01, "fatigue is the four attributes");
        assert!((st.magicka.unwrap().1 - now(1) * fl(acdt, 64)).abs() < 0.01, "magicka is intelligence x its multiplier");
    }
}
