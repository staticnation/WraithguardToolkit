//! Morrowind saves (`.ess`) for the Save Check and the Preview's "From a save", read with the
//! fork's `tes3::esp::save` (its `SAVES.md` has the format notes).
//!
//! An OpenMW save (`.omwsave`) is `save`'s; this reads the original game's. What the two
//! checks share is the content files (a Morrowind save's masters), what the load order lacks of
//! them, and the game state the dialogue rehearsal reads (the player's name, the globals, the
//! bounty, and, only from a Morrowind save, the player's flag word with the bounty-suspended
//! bit). The OpenMW report's per-mod space and Lua data have no counterpart here: the report is
//! the player, the content files and what the records take.

use std::collections::BTreeMap;
use std::fmt::Write as _;

use tes3::esp::GlobalValue;
use tes3::esp::save::{Owner, PlayerData, SaveFile, SaveRecord};

use crate::save::{GameState, PlayerPlace, PlayerStats, kb};

/// The save, when `data` is a Morrowind one (a `TES3` record whose file type is a save's).
pub fn read(data: &[u8]) -> Option<SaveFile> {
    if data.get(..4) != Some(b"TES3") {
        return None;
    }
    let save = SaveFile::from_bytes(data).ok()?;
    (save.header()?.file_type == tes3::esp::FileType::Ess).then_some(save)
}

/// The masters a save was made with, in its order.
pub fn content_files(save: &SaveFile) -> Vec<String> {
    save.header().map(|h| h.masters.iter().map(|(name, _)| name.clone()).collect()).unwrap_or_default()
}

fn kind_and_value(v: GlobalValue) -> (char, f32) {
    match v {
        GlobalValue::Float(f) => ('f', f),
        GlobalValue::Long(l) => ('l', l as f32),
        GlobalValue::Short(s) => ('s', f32::from(s)),
    }
}

/// What the player carries, (item id, count) one entry an item, and what is equipped, by id: the
/// player's `NPCC` (`PlayerSaveGame`), its `NPCO` stacks and `WIDX` list (the fork's `SAVES.md`).
/// A stack of the same id twice (items with their own data, such as charge or condition, can
/// come apart) is summed; a negative count (a merchant's restock) is never the player's, so it is
/// left out.
pub fn inventory(save: &SaveFile) -> (Vec<(String, i32)>, Vec<String>) {
    let Some(player) = save.player_changes() else { return (vec![], vec![]) };
    let mut items: Vec<(String, i32)> = Vec::new();
    for item in player.items.iter().filter(|i| i.count > 0) {
        let id = item.id();
        match items.iter_mut().find(|(k, _)| k.eq_ignore_ascii_case(&id)) {
            Some(e) => e.1 += item.count,
            None => items.push((id, item.count)),
        }
    }
    let mut equipped: Vec<String> = Vec::new();
    for item in player.equipped_items() {
        let id = item.id();
        if !equipped.iter().any(|k| k.eq_ignore_ascii_case(&id)) {
            equipped.push(id);
        }
    }
    (items, equipped)
}

/// Where the player stands: the player's `REFR` (`DATA`: position, rotation), the cell's name
/// from `GAME` (else the header's `GMDT`), and whether the save's own `CELL` of that name is an
/// interior. `None` without the player's reference.
pub fn place(save: &SaveFile) -> Option<PlayerPlace> {
    let [x, y, z, rx, ry, rz] = save.player_reference()?.position_rotation()?;
    let cell = save
        .game_state()
        .map(|g| g.cell())
        .filter(|c| !c.is_empty())
        .or_else(|| save.game_data().map(|g| g.cell.to_string()))
        .unwrap_or_default();
    let interior = save
        .cells()
        .filter(|c| c.name().is_some_and(|n| !n.is_empty() && n.eq_ignore_ascii_case(&cell)))
        .find_map(|c| c.is_interior());
    Some(PlayerPlace { cell, interior, pos: [x, y, z], rot: [rx, ry, rz] })
}

/// The subrecords of the player's base record as the save changed it (the `NPC_` named `player`), when it has one.
fn player_record(save: &SaveFile) -> Vec<tes3::esp::save::RawSubrecord> {
    save.raw_records()
        .filter(|r| &r.tag == b"NPC_")
        .find_map(|r| {
            let subs = r.subrecords().ok()?;
            subs.iter().any(|s| &s.tag == b"NAME" && s.string().eq_ignore_ascii_case("player")).then_some(subs)
        })
        .unwrap_or_default()
}

/// What the player knows: the `NPCS` ids of its base record (spells, powers, abilities, afflictions).
pub fn spells(save: &SaveFile) -> Vec<String> {
    player_record(save).iter().filter(|s| &s.tag == b"NPCS").map(|s| s.string()).filter(|s| !s.is_empty()).collect()
}

/// The charge left of each carried item that has its own (`XCHG`), the first stack's of an id.
pub fn charges(save: &SaveFile) -> Vec<(String, f32)> {
    let mut out: Vec<(String, f32)> = Vec::new();
    for item in save.player_changes().map(|p| p.items.as_slice()).unwrap_or_default().iter().filter(|i| i.count > 0) {
        let id = item.id();
        let known = out.iter().any(|(k, _)| k.eq_ignore_ascii_case(&id));
        if let Some(left) = item.charge().filter(|c| c.is_finite() && !known) {
            out.push((id, left));
        }
    }
    out
}

/// What the player stole and from whom: (item id, whether the owner is a faction, the owner's id), one entry an owner.
pub fn stolen(save: &SaveFile) -> Vec<(String, bool, String)> {
    save.stolen_items()
        .flat_map(|s| {
            s.owners.iter().map(|o| match o {
                Owner::Npc(id) => (s.item.clone(), false, id.clone()),
                Owner::Faction(id) => (s.item.clone(), true, id.clone()),
            })
        })
        .collect()
}

/// The factions the player has joined, (id, rank): the player record's (`PCDT`) `FNAM`s, 44 bytes
/// each, one a faction: three ints, the rank at +0 (from 0; the game takes one under 0 as 0), the
/// reputation at +4 and the player's flags for that faction at +8 (0x1 joined, 0x2 expelled), then the
/// faction's id in the 32 bytes at +12 (Morrowind.exe 0x4ad8c0 and 0x4ad910; real saves agree). A
/// faction listed without the joined bit (a reputation only) is left out; an expelled member stays in,
/// at its rank.
pub fn factions(save: &SaveFile) -> Vec<(String, i32)> {
    let Some(player) = save.player() else { return vec![] };
    player
        .subrecords
        .iter()
        .filter(|s| &s.tag == b"FNAM" && s.data.len() >= 44 && (s.data[8] & 0x1) != 0)
        .filter_map(|s| {
            let id = tes3::esp::save::RawSubrecord::new(*b"FNAM", s.data[12..44].to_vec()).string();
            (!id.is_empty()).then(|| (id, i32::from_le_bytes([s.data[0], s.data[1], s.data[2], s.data[3]]).max(0)))
        })
        .collect()
}

/// The player's base record as the save changed it (the `NPC_` named `player`, the plugin's
/// layout): level (`NPDT`, its first two bytes), race (`RNAM`), class (`CNAM`) and sex (`FLAG`
/// bit 0x1, female). Each `None` when the save has no such record or it lacks the part.
fn player_base(save: &SaveFile, out: &mut PlayerStats) {
    for sub in player_record(save) {
        let text = || Some(sub.string()).filter(|s| !s.is_empty());
        match &sub.tag {
            b"RNAM" => out.race = text(),
            b"CNAM" => out.class = text(),
            b"NPDT" => out.level = sub.data.get(..2).map(|b| u32::from(u16::from_le_bytes([b[0], b[1]]))).filter(|l| *l > 0),
            b"FLAG" => out.female = sub.data.first().map(|b| b & 0x1 != 0),
            _ => {}
        }
    }
}

/// A (current, maximum) pair of the player's `ACDT`.
fn actor_pair(save: &SaveFile, at: usize) -> Option<(f32, f32)> {
    let acdt = &save.player_reference()?.find(b"ACDT")?.data;
    let float = |o: usize| Some(f32::from_le_bytes(acdt.get(o..o + 4)?.try_into().ok()?));
    Some((float(at)?, float(at + 4)?))
}

/// The player's stats for the walking body and Play's start: the 27 skills and 8 attributes as
/// they are now (current values: `CHRD`, `ACDT` +80), health, fatigue and magicka (current,
/// maximum: `ACDT` +40, +48, +56), from the player's `REFR`; level, race, class and sex from the
/// player's `NPC_` record. Fatigue comes before magicka (Morrowind.exe 0x51ffc0, 0x5213c0; in real
/// saves +52 is strength + willpower + agility + endurance): the fork's `fatigue()` and `magicka()`
/// have the two the wrong way round, so they are read here.
pub fn player_stats(save: &SaveFile) -> Result<PlayerStats, String> {
    let r = save.player_reference().ok_or("the save has no player reference (REFR)")?;
    let (Some(skills), Some(attributes), Some(fatigue)) = (r.skills(), r.attributes(), actor_pair(save, 48)) else {
        return Err("the save's player reference is missing its skills (CHRD) or statistics (ACDT)".into());
    };
    let mut out = PlayerStats {
        name: save.game_data().map(|g| g.player_name.to_string()).unwrap_or_default(),
        skills: skills.iter().map(|s| s.current.max(0) as f32).collect(),
        attributes: attributes.iter().map(|a| a.current.max(0.0)).collect(),
        fatigue,
        health: actor_pair(save, 40),
        magicka: actor_pair(save, 56),
        ..Default::default()
    };
    player_base(save, &mut out);
    Ok(out)
}

/// What the dialogue rehearsal and Play read: the player's name, every global, the bounty, the
/// flag word, what the player carries and has equipped, and where the player stands. A Morrowind
/// save's journal is the info ids heard, not quest indices (the index is a property of the
/// quest's dialogue, which is in the plugins), so `journal` is empty; the factions joined come
/// from the player record (`factions`); race, class and level are `player_stats`'s.
pub fn game_state(save: &SaveFile) -> GameState {
    let mut g = GameState { sex: "Male".into(), ..Default::default() };
    if let Some(game) = save.game_data() {
        g.name = game.player_name.to_string();
    }
    for global in save.globals() {
        let (kind, value) = kind_and_value(global.value());
        g.globals.push((global.id.clone(), kind, value));
    }
    if let Some(player) = save.player() {
        g.bounty = player.bounty();
        g.pc_flags = player.player_flags();
    }
    (g.inventory, g.equipped) = inventory(save);
    g.place = place(save);
    g.spells = spells(save);
    g.charges = charges(save);
    g.stolen = stolen(save);
    g.factions = factions(save);
    g
}

fn player_line(player: Option<&PlayerData>) -> String {
    let Some(p) = player else { return "Player record: none".into() };
    let flags = p.player_flags().map_or("none".to_string(), |f| format!("0x{f:X}"));
    let suspended = p.bounty_suspended().map_or("unknown", |s| if s { "yes" } else { "no" });
    format!("Player flags: {flags} - bounty {} - bounty suspended: {suspended}", p.bounty())
}

/// Bytes and counts a save's records take, by tag.
fn by_tag(save: &SaveFile) -> BTreeMap<String, (usize, usize, usize)> {
    let mut out: BTreeMap<String, (usize, usize, usize)> = BTreeMap::new();
    for record in &save.records {
        let bytes = SaveFile { records: vec![record.clone()] }.to_bytes().map_or(0, |b| b.len());
        let e = out.entry(String::from_utf8_lossy(&record.tag()).into_owned()).or_default();
        e.0 += 1;
        e.1 += bytes;
        e.2 += usize::from(matches!(record, SaveRecord::Raw(_)));
    }
    out
}

/// The report for one save (Markdown).
pub fn report(name: &str, size: usize, save: &SaveFile) -> String {
    let mut o = format!("# {name}\n\n");
    let game = save.game_data();
    let _ = writeln!(
        o,
        "Player: {} - cell: {} - Morrowind save - {} KB",
        game.map_or("", |g| g.player_name.as_str()),
        game.map_or("", |g| g.cell.as_str()),
        kb(size as f64)
    );
    if let Some(g) = game {
        let _ = writeln!(o, "Health {:.0} of {:.0} - hour {:.2}", g.current_health, g.maximum_health, g.game_hour);
    }
    if let Some(days) = save.global("DaysPassed") {
        let _ = writeln!(o, "Days passed: {}", kind_and_value(days.value()).1);
    }
    let _ = writeln!(o, "{}", player_line(save.player()));
    let files = content_files(save);
    let _ = writeln!(o, "\nContent files ({}): {}", files.len(), files.join(", "));
    let cells: Vec<_> = save.cells().collect();
    let refs: usize = cells.iter().map(|c| c.references.len()).sum();
    let kills: u64 = save.kill_list().map_or(0, |k| k.kills.iter().map(|(_, n)| u64::from(*n)).sum());
    let _ = writeln!(
        o,
        "\n{} globals - {} quests - {} kills - {} cells with changes, {refs} changed references",
        save.globals().count(),
        save.quests().count(),
        kills,
        cells.len()
    );
    let tags = by_tag(save);
    let mut rows: Vec<_> = tags.iter().collect();
    rows.sort_by(|a, b| b.1.1.cmp(&a.1.1).then_with(|| a.0.cmp(b.0)));
    o.push_str("\n## Space per record type\n\n| Record | Count | KB | Kept as bytes |\n|---|---:|---:|---:|\n");
    for (tag, (count, bytes, raw)) in rows {
        let _ = writeln!(o, "| {tag} | {count} | {} | {raw} |", kb(*bytes as f64));
    }
    o
}

/// What changed from an older save to a newer (Markdown): the content files, the globals that
/// differ, and the record types that grew or shrank.
pub fn report_diff(a_name: &str, a: &SaveFile, b_name: &str, b: &SaveFile) -> String {
    let mut o = format!("# {a_name} -> {b_name}\n\n");
    let (fa, fb) = (content_files(a), content_files(b));
    let added: Vec<_> = fb.iter().filter(|f| !fa.iter().any(|x| x.eq_ignore_ascii_case(f))).collect();
    let removed: Vec<_> = fa.iter().filter(|f| !fb.iter().any(|x| x.eq_ignore_ascii_case(f))).collect();
    let list = |v: &[&String]| if v.is_empty() { "(none)".to_string() } else { v.iter().map(|s| s.as_str()).collect::<Vec<_>>().join(", ") };
    let _ = writeln!(o, "Content files added: {}\nContent files removed: {}\n", list(&added), list(&removed));
    let (pa, pb) = (player_line(a.player()), player_line(b.player()));
    let _ = writeln!(o, "Before: {pa}\nAfter: {pb}\n");
    let value = |s: &SaveFile, id: &str| s.global(id).map(|g| kind_and_value(g.value()).1);
    let mut changed = Vec::new();
    for g in b.globals() {
        let (old, new) = (value(a, &g.id), kind_and_value(g.value()).1);
        if old != Some(new) {
            changed.push(format!("  {}: {} -> {new}", g.id, old.map_or("(new)".to_string(), |v| v.to_string())));
        }
    }
    let _ = writeln!(o, "Globals that changed: {}", changed.len());
    for line in changed.iter().take(30) {
        let _ = writeln!(o, "{line}");
    }
    let (ta, tb) = (by_tag(a), by_tag(b));
    let mut deltas: Vec<(String, i64)> = Vec::new();
    for tag in ta.keys().chain(tb.keys()).collect::<std::collections::BTreeSet<_>>() {
        let d = tb.get(tag).map_or(0, |t| t.1) as i64 - ta.get(tag).map_or(0, |t| t.1) as i64;
        if d != 0 {
            deltas.push((tag.clone(), d));
        }
    }
    deltas.sort_by(|x, y| y.1.abs().cmp(&x.1.abs()).then_with(|| x.0.cmp(&y.0)));
    o.push_str("\n## Space per record type, change\n\n");
    if deltas.is_empty() {
        o.push_str("(none)\n");
    }
    for (tag, d) in deltas.iter().take(30) {
        let _ = writeln!(o, "  {tag}: {}{} KB", if *d >= 0 { "+" } else { "-" }, kb(d.unsigned_abs() as f64));
    }
    o
}

/// A script's header as a save holds it (`SCPT`'s `SCHD`, 0x34 bytes: the name, the three local counts, the code size
/// and the size of the local names; `cs-ghidra/archive/r107_script_runtime_leftovers.md` 1), and whether it runs as a
/// global script (an `RNAM` beside it).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SavedScript {
    pub id: String,
    pub counts: [u32; 3],
    pub code: u32,
    pub global: bool,
}

/// A script's header as the load order has it: the last plugin's record that defines it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PluginScript {
    pub counts: [u32; 3],
    pub code: u32,
    pub plugin: String,
}

/// The script headers a save holds (its raw `SCPT` records), in its order. A record whose `SCHD` is too short is left out.
pub fn scripts(save: &SaveFile) -> Vec<SavedScript> {
    let mut out = Vec::new();
    for raw in save.raw_records().filter(|r| &r.tag == b"SCPT") {
        let Ok(subs) = raw.subrecords() else { continue };
        let Some(h) = subs.iter().find(|s| &s.tag == b"SCHD").map(|s| &s.data) else { continue };
        if h.len() < 0x30 {
            continue;
        }
        let word = |at: usize| u32::from_le_bytes([h[at], h[at + 1], h[at + 2], h[at + 3]]);
        let end = h[..32].iter().position(|b| *b == 0).unwrap_or(32);
        out.push(SavedScript {
            id: String::from_utf8_lossy(&h[..end]).into_owned(),
            counts: [word(32), word(36), word(40)],
            code: word(44),
            global: subs.iter().any(|s| &s.tag == b"RNAM"),
        });
    }
    out
}

/// The load order's script headers by lower-cased id, `plugins` in load order (name, path): the last definition wins, a
/// deletion takes it out. A plugin that is not found (no path) or cannot be read is skipped and named in the second list,
/// so a script only it defines is not reported as gone without a word.
pub fn plugin_scripts(plugins: &[(String, Option<std::path::PathBuf>)]) -> (BTreeMap<String, PluginScript>, Vec<String>) {
    let mut out: BTreeMap<String, PluginScript> = BTreeMap::new();
    let mut unread = Vec::new();
    for (name, path) in plugins {
        let Some(Ok(plugin)) = path.as_ref().map(|path| tes3::esp::Plugin::from_path_filtered(path, |tag| &tag == b"SCPT")) else {
            unread.push(name.clone());
            continue;
        };
        for obj in &plugin.objects {
            let tes3::esp::TES3Object::Script(sc) = obj else { continue };
            let k = sc.id.to_ascii_lowercase();
            if sc.flags.contains(tes3::esp::ObjectFlags::DELETED) {
                out.remove(&k);
                continue;
            }
            let h = &sc.header;
            out.insert(k, PluginScript { counts: [h.num_shorts, h.num_longs, h.num_floats], code: h.bytecode_length, plugin: name.clone() });
        }
    }
    (out, unread)
}

/// What the game will make of a save's script headers on this load order (Markdown; `cs-ghidra/archive/r107_script_runtime_leftovers.md` 1).
/// A load copies the save's `SCHD` over the plugin's script, so a script killed by an error is saved with code size 0
/// and stays dead in that save, and a script changed in its plugin after the save runs with the save's code size and
/// local counts: cut short when the new code is longer, read past its end when shorter, and "only %d local" errors when
/// it now has more locals. Neither the game nor the Construction Set says so. A script the plugins no longer have is
/// skipped as the save loads.
pub fn script_report(saved: &[SavedScript], plugins: &BTreeMap<String, PluginScript>, unread: &[String]) -> String {
    let mut o = String::from("\n## Scripts in the save\n\n");
    let kind = |s: &SavedScript| if s.global { "global script" } else { "stopped script" };
    let (mut dead, mut changed, mut gone) = (Vec::new(), Vec::new(), Vec::new());
    for s in saved {
        let Some(p) = plugins.get(&s.id.to_ascii_lowercase()) else {
            gone.push(format!("- **{}**: no plugin of this load order has it; the game skips it as the save loads.", s.id));
            continue;
        };
        if s.code == 0 && p.code > 0 {
            dead.push(format!(
                "- **{}** ({}): its code size is 0 in this save, so it stopped for good with an error. It stays dead in this save; a save made while it ran gives it back.",
                s.id,
                kind(s)
            ));
            continue;
        }
        if s.code != p.code || s.counts != p.counts {
            let mut why = Vec::new();
            if s.code != p.code {
                why.push(if p.code > s.code {
                    format!("its code is {} bytes in {} and {} in the save, so it runs cut short at byte {}", p.code, p.plugin, s.code, s.code)
                } else {
                    format!("its code is {} bytes in {} and {} in the save, so it reads past its end", p.code, p.plugin, s.code)
                });
            }
            if s.counts != p.counts {
                let more = (0..3).any(|k| p.counts[k] > s.counts[k]);
                why.push(format!(
                    "its locals (shorts, longs, floats) are {:?} in {} and {:?} in the save{}",
                    p.counts,
                    p.plugin,
                    s.counts,
                    if more { ", so a new local gives \"Trying to access ... only %d local\" errors" } else { "" }
                ));
            }
            changed.push(format!("- **{}** ({}): changed after the save: {}.", s.id, kind(s), why.join("; ")));
        }
    }
    let _ = writeln!(o, "{} script headers saved: {} stopped for good, {} changed since, {} no longer in the load order.", saved.len(), dead.len(), changed.len(), gone.len());
    for l in dead.iter().chain(&changed).chain(&gone) {
        let _ = writeln!(o, "{l}");
    }
    if !unread.is_empty() {
        let _ = writeln!(o, "\nNot found or not read (their scripts are not compared, so a script only they define shows as gone): {}", unread.join(", "));
    }
    o
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sub(tag: &[u8; 4], data: &[u8]) -> Vec<u8> {
        [&tag[..], &(data.len() as u32).to_le_bytes(), data].concat()
    }
    fn rec(tag: &[u8; 4], body: &[u8]) -> Vec<u8> {
        [&tag[..], &(body.len() as u32).to_le_bytes(), &[0; 8], body].concat()
    }
    fn fixed(text: &str, n: usize) -> Vec<u8> {
        let mut v = text.as_bytes().to_vec();
        v.resize(n, 0);
        v
    }

    /// A save's `SCPT`: its `SCHD` (name, the counts, code size, names' size), `RNAM` when it runs.
    fn scpt(id: &str, counts: [u32; 3], code: u32, running: bool) -> Vec<u8> {
        let schd = [fixed(id, 32), counts.iter().chain(&[code, 0]).flat_map(|v| v.to_le_bytes()).collect()].concat();
        let mut subs = vec![sub(b"SCHD", &schd)];
        if running {
            subs.push(sub(b"RNAM", &[0; 4]));
        }
        rec(b"SCPT", &subs.concat())
    }

    /// r107 1: the save's script headers against the load order's: dead (size 0), changed since, gone.
    #[test]
    fn a_saves_script_headers_are_checked_against_the_load_order() {
        let data = [ess(&["Morrowind.esm"], 0, 0, 1), scpt("TribunalMain", [0, 0, 0], 99, true), scpt("DeadOne", [1, 0, 0], 0, false), scpt("Same", [1, 2, 3], 40, true), scpt("Gone", [0, 0, 0], 10, false)].concat();
        let save = read(&data).unwrap();
        let saved = scripts(&save);
        assert_eq!(saved.len(), 4);
        assert_eq!(saved[0], SavedScript { id: "TribunalMain".into(), counts: [0, 0, 0], code: 99, global: true });
        let p = |c: [u32; 3], code: u32| PluginScript { counts: c, code, plugin: "Tribunal.esm".into() };
        let plugins: BTreeMap<String, PluginScript> =
            [("tribunalmain".into(), p([2, 0, 0], 170)), ("deadone".into(), p([1, 0, 0], 50)), ("same".into(), p([1, 2, 3], 40))].into_iter().collect();
        let r = script_report(&saved, &plugins, &[]);
        assert!(r.contains("4 script headers saved: 1 stopped for good, 1 changed since, 1 no longer in the load order."), "{r}");
        assert!(r.contains("**TribunalMain** (global script): changed after the save: its code is 170 bytes in Tribunal.esm and 99 in the save, so it runs cut short at byte 99"), "{r}");
        assert!(r.contains("Trying to access ... only %d local"), "{r}");
        assert!(r.contains("**DeadOne** (stopped script): its code size is 0"), "{r}");
        assert!(r.contains("**Gone**: no plugin"), "{r}");
        assert!(!r.contains("**Same**"), "{r}");
        let r = script_report(&saved, &plugins, &["Missing.esp".into()]);
        assert!(r.contains("Not found or not read (their scripts are not compared, so a script only they define shows as gone): Missing.esp"), "{r}");
    }

    /// The load order's last definition wins and a deletion takes it out; a file that cannot be read is named.
    #[test]
    fn the_load_orders_script_headers_are_the_last_plugins() {
        use tes3::esp::{Header, ObjectFlags, Plugin, Script, ScriptHeader, TES3Object};
        let dir = std::env::temp_dir().join(format!("wg-scpt-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let write = |name: &str, scripts: Vec<Script>| {
            let mut objects = vec![TES3Object::Header(Header::default())];
            objects.extend(scripts.into_iter().map(TES3Object::Script));
            let path = dir.join(name);
            Plugin { objects }.save_path(&path).unwrap();
            (name.to_string(), Some(path))
        };
        let sc = |id: &str, code: u32, deleted: bool| Script {
            id: id.into(),
            header: ScriptHeader { num_shorts: 1, bytecode_length: code, ..Default::default() },
            flags: if deleted { ObjectFlags::DELETED } else { ObjectFlags::default() },
            ..Default::default()
        };
        let a = write("A.esm", vec![sc("Main", 10, false), sc("Old", 5, false)]);
        let b = write("B.esp", vec![sc("main", 20, false), sc("Old", 5, true)]);
        let (got, unread) = plugin_scripts(&[a, b, ("C.esp".into(), Some(dir.join("C.esp"))), ("D.esp".into(), None)]);
        assert_eq!(got.len(), 1);
        assert_eq!(got["main"], PluginScript { counts: [1, 0, 0], code: 20, plugin: "B.esp".into() });
        assert_eq!(unread, vec!["C.esp".to_string(), "D.esp".to_string()]);
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// A save: masters, the player in Balmora, a global, the player record, an unmodeled record.
    fn ess(masters: &[&str], flags: u32, bounty: i32, days: i16) -> Vec<u8> {
        let hedr = [&1.3f32.to_le_bytes()[..], &32u32.to_le_bytes(), &fixed("", 32), &fixed("", 256), &5u32.to_le_bytes()].concat();
        let mut header = vec![sub(b"HEDR", &hedr)];
        for m in masters {
            header.push(sub(b"MAST", format!("{m}\0").as_bytes()));
            header.push(sub(b"DATA", &[0; 8]));
        }
        let gmdt = [&[0u8; 24][..], &fixed("Balmora", 64), &[0u8; 4], &fixed("Oden Ilyas", 32)].concat();
        header.push(sub(b"GMDT", &gmdt));
        let mut pnam = vec![0u8; 212];
        pnam[..4].copy_from_slice(&flags.to_le_bytes());
        let mut player = vec![sub(b"PNAM", &pnam)];
        if bounty != 0 {
            player.push(sub(b"CNAM", &bounty.to_le_bytes()));
        }
        [
            rec(b"TES3", &header.concat()),
            rec(b"GLOB", &[sub(b"NAME", b"DaysPassed\0"), sub(b"FNAM", b"s"), sub(b"FLTV", &f32::from(days).to_le_bytes())].concat()),
            rec(b"PCDT", &player.concat()),
            rec(b"ZZZZ", &[0; 100]),
        ]
        .concat()
    }

    #[test]
    fn a_morrowind_save_is_read_for_its_content_files_state_and_flag_word() {
        let data = ess(&["Morrowind.esm", "Tribunal.esm"], 0x404, 120, 12);
        let save = read(&data).expect("an .ess");
        assert_eq!(content_files(&save), ["Morrowind.esm", "Tribunal.esm"]);
        // The shared entry points route to it.
        assert_eq!(crate::save::content_files(&data).unwrap(), ["Morrowind.esm", "Tribunal.esm"]);
        let g = crate::save::game_state(&data).unwrap();
        assert_eq!((g.name.as_str(), g.bounty, g.pc_flags), ("Oden Ilyas", 120, Some(0x404)));
        assert_eq!(g.globals, [("DaysPassed".to_string(), 's', 12.0)]);
        assert!(g.journal.is_empty());
        // No bounty record: 0; the flag word still comes.
        let quiet = crate::save::game_state(&ess(&["Morrowind.esm"], 0x4, 0, 1)).unwrap();
        assert_eq!((quiet.bounty, quiet.pc_flags), (0, Some(0x4)));
    }

    fn floats(v: &[f32]) -> Vec<u8> {
        v.iter().flat_map(|f| f.to_le_bytes()).collect()
    }

    /// The player's records: the reference (position, stats, skills), the inventory with two
    /// stacks of one id, a merchant-style negative count and two equipped items, the current cell
    /// in `GAME`, and the save's own record of that cell as an interior.
    fn player_records() -> Vec<u8> {
        let mut acdt = vec![0u8; 144];
        acdt[40..48].copy_from_slice(&floats(&[31.5, 80.0]));
        acdt[48..56].copy_from_slice(&floats(&[150.0, 200.0]));
        acdt[56..64].copy_from_slice(&floats(&[12.0, 90.0]));
        for i in 0..8 {
            let at = 80 + i * 8;
            acdt[at..at + 8].copy_from_slice(&floats(&[40.0 + i as f32, 30.0]));
        }
        let chrd: Vec<u8> = (0..27).flat_map(|i: i32| [(i + 5).to_le_bytes(), 5i32.to_le_bytes()].concat()).collect();
        let refr = [
            sub(b"FRMR", &[0; 4]),
            sub(b"NAME", b"PlayerSaveGame\0"),
            sub(b"ACDT", &acdt),
            sub(b"CHRD", &chrd),
            sub(b"DATA", &floats(&[-1200.5, 3400.0, 512.0, 0.0, 0.0, 1.5])),
        ]
        .concat();
        let npco = |n: i32, id: &str| sub(b"NPCO", &[&n.to_le_bytes()[..], &fixed(id, 32)].concat());
        let widx = |item: u32, data: u32| sub(b"WIDX", &[item.to_le_bytes(), data.to_le_bytes()].concat());
        let npcc = [
            sub(b"NAME", b"PlayerSaveGame\0"),
            sub(b"NPDT", &[0; 8]),
            npco(1, "common_shirt_01"),
            npco(25, "Gold_001"),
            npco(-3, "restock_only"),
            npco(1, "iron dagger"),
            sub(b"XIDX", &1u32.to_le_bytes()),
            sub(b"XCHG", &12.5f32.to_le_bytes()),
            sub(b"XHLT", &300u32.to_le_bytes()),
            npco(2, "gold_001"),
            widx(0, u32::MAX),
            widx(3, 0),
        ]
        .concat();
        let mut gmdt = fixed("Seyda Neen, Census and Excise Office", 64);
        gmdt.resize(96, 0);
        let cell = [sub(b"NAME", b"Seyda Neen, Census and Excise Office\0"), sub(b"DATA", &[&1u32.to_le_bytes()[..], &[0; 8]].concat())].concat();
        let stln = [sub(b"NAME", b"iron dagger\0"), sub(b"ONAM", b"arrille\0"), sub(b"FNAM", b"Fighters Guild\0")].concat();
        let mut npdt = vec![0u8; 52];
        npdt[..2].copy_from_slice(&7u16.to_le_bytes());
        let base = [sub(b"NAME", b"player\0"), sub(b"RNAM", b"Khajiit\0"), sub(b"CNAM", b"Thief\0"), sub(b"NPDT", &npdt), sub(b"FLAG", &0x9u32.to_le_bytes()), sub(b"NPCS", &fixed("fireball", 32)), sub(b"NPCS", &fixed("Troll Strength", 32))].concat();
        [rec(b"NPC_", &base), rec(b"REFR", &refr), rec(b"NPCC", &npcc), rec(b"GAME", &sub(b"GMDT", &gmdt)), rec(b"CELL", &cell), rec(b"STLN", &stln)].concat()
    }

    #[test]
    fn a_morrowind_save_gives_the_players_place_inventory_equipped_items_and_stats() {
        let data = [ess(&["Morrowind.esm"], 0x4, 0, 1), player_records()].concat();
        let g = crate::save::game_state(&data).unwrap();
        // Two stacks of one id summed (ids compared without case), the restock left out, in the inventory's order.
        assert_eq!(g.inventory, [("common_shirt_01".to_string(), 1), ("Gold_001".to_string(), 27), ("iron dagger".to_string(), 1)]);
        assert_eq!(g.equipped, ["common_shirt_01", "iron dagger"]);
        assert_eq!(g.spells, ["fireball", "Troll Strength"]);
        assert_eq!(g.charges, [("iron dagger".to_string(), 12.5)]);
        assert_eq!(g.stolen, [("iron dagger".to_string(), false, "arrille".to_string()), ("iron dagger".to_string(), true, "Fighters Guild".to_string())]);
        let p = g.place.expect("a place");
        assert_eq!((p.cell.as_str(), p.interior), ("Seyda Neen, Census and Excise Office", Some(true)));
        assert_eq!((p.pos, p.rot), ([-1200.5, 3400.0, 512.0], [0.0, 0.0, 1.5]));
        let s = crate::save::player_stats(&data).unwrap();
        assert_eq!(s.name, "Oden Ilyas");
        assert_eq!((s.attributes[4], s.skills[8], s.skills[20], s.fatigue), (44.0, 13.0, 25.0, (150.0, 200.0)));
        assert_eq!((s.health, s.magicka, s.level), (Some((31.5, 80.0)), Some((12.0, 90.0)), Some(7)));
        assert_eq!((s.race.as_deref(), s.class.as_deref(), s.female), (Some("Khajiit"), Some("Thief"), Some(true)));
        // No player reference: no place, and no stats to read.
        let bare = ess(&["Morrowind.esm"], 0x4, 0, 1);
        let g = crate::save::game_state(&bare).unwrap();
        assert!(g.place.is_none() && g.inventory.is_empty() && g.equipped.is_empty());
        assert!(crate::save::player_stats(&bare).is_err());
    }

    /// One `FNAM` of the player record: rank, reputation, the player's flags, the faction's id.
    fn fnam(id: &str, rank: u8, reputation: i32, flags: u8) -> Vec<u8> {
        let mut d = vec![0u8; 12];
        d[0] = rank;
        d[4..8].copy_from_slice(&reputation.to_le_bytes());
        d[8] = flags;
        sub(b"FNAM", &[d, fixed(id, 32)].concat())
    }

    #[test]
    fn a_morrowind_save_gives_the_factions_joined_with_their_ranks() {
        let data = ess(&["Morrowind.esm"], 0x4, 0, 1);
        // The same save with three factions in its player record: joined, expelled but a member, a reputation only.
        let at = data.windows(4).position(|w| w == b"PCDT").expect("the player record");
        let body_len = u32::from_le_bytes(data[at + 4..at + 8].try_into().unwrap()) as usize;
        let more = [fnam("Fighters Guild", 3, 12, 0x1), fnam("Mages Guild", 0, 2, 0x3), fnam("Thieves Guild", 0, 5, 0x0)].concat();
        let mut grown = data[..at + 16 + body_len].to_vec();
        grown.extend_from_slice(&more);
        grown[at + 4..at + 8].copy_from_slice(&((body_len + more.len()) as u32).to_le_bytes());
        grown.extend_from_slice(&data[at + 16 + body_len..]);
        let g = crate::save::game_state(&grown).unwrap();
        assert_eq!(g.factions, [("Fighters Guild".to_string(), 3), ("Mages Guild".to_string(), 0)]);
        assert_eq!(g.pc_flags, Some(0x4), "the rest of the player record still reads");
        // None in the record: none.
        assert!(crate::save::game_state(&data).unwrap().factions.is_empty());
    }

    #[test]
    fn an_openmw_save_or_a_plugin_is_not_a_morrowind_save() {
        let esp = rec(b"TES3", &sub(b"HEDR", &[0; 300]));
        assert!(read(&esp).is_none());
        assert!(read(b"nope").is_none());
    }

    #[test]
    fn the_report_names_the_player_the_flags_and_the_space_and_a_diff_the_change() {
        let a = ess(&["Morrowind.esm"], 0x4, 0, 3);
        let b = ess(&["Morrowind.esm", "Mine.esp"], 0x404, 250, 9);
        let (sa, sb) = (read(&a).unwrap(), read(&b).unwrap());
        let text = report("a.ess", a.len(), &sa);
        assert!(text.starts_with("# a.ess\n\nPlayer: Oden Ilyas - cell: Balmora - Morrowind save - "), "{text}");
        assert!(text.contains("Player flags: 0x4 - bounty 0 - bounty suspended: no"), "{text}");
        assert!(text.contains("Days passed: 3") && text.contains("| ZZZZ | 1 |"), "{text}");
        let d = report_diff("a.ess", &sa, "b.ess", &sb);
        assert!(d.contains("Content files added: Mine.esp"), "{d}");
        assert!(d.contains("DaysPassed: 3 -> 9") && d.contains("bounty suspended: yes"), "{d}");
    }
}
