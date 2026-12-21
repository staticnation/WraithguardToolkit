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
use tes3::esp::save::{PlayerData, SaveFile, SaveRecord};

use crate::save::{GameState, kb};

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

/// What the dialogue rehearsal reads: the player's name, every global, the bounty and the flag
/// word. A Morrowind save's journal is the info ids heard, not quest indices (the index is a
/// property of the quest's dialogue, which is in the plugins), so `journal` is empty; the player's
/// race, class, level, factions and items are in records not modeled yet (`SAVES.md`).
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
