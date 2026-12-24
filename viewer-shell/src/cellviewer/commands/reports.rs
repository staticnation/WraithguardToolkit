// The Editor's reports and its use count, as the Construction Set makes them (cs-ghidra/archive/r49_cs_compare.md 4.1,
// cs-ghidra/archive/r52_cs.md 6), from the loaded world: the patch pool's changes are not in it.

use super::*;
use viewcore::land::{Land, VERTS};

/// How often each record is used (r52 6): `objects` counts a placed reference and a leveled list's entry as one each, and
/// what a container, NPC or creature carries as its stack times the holder's own count; `spells` an NPC's or creature's
/// spells as the holder's count. By lower-case id.
#[derive(Default)]
pub(super) struct Uses {
    pub(super) objects: HashMap<String, u32>,
    pub(super) spells: HashMap<String, u32>,
}

pub(super) fn uses_of(w: &World, placed: &HashMap<String, u32>) -> Uses {
    let mut own = placed.clone();
    let add = |n: &mut HashMap<String, u32>, id: &str, by: u32| {
        let c = n.entry(id.to_ascii_lowercase()).or_default();
        *c = c.saturating_add(by);
    };
    // Each list is one of its type's: an id that is also another type's is not placed as this one, but its entries count.
    for e in w.npc.levi.values().flatten() {
        add(&mut own, &e.1, 1);
    }
    for e in w.npc.levc.values().flatten() {
        add(&mut own, e, 1);
    }
    let mut out = Uses { objects: own.clone(), spells: HashMap::new() };
    for (holder, items) in &w.inventories {
        let times = own.get(holder).copied().unwrap_or(0);
        if times > 0 {
            for (id, n) in items {
                add(&mut out.objects, id, n.unsigned_abs().saturating_mul(times));
            }
        }
    }
    let known = w.npc.npcs.iter().map(|(k, n)| (k, &n.spells)).chain(w.npc.creature_spells.iter());
    for (holder, spells) in known {
        let times = own.get(holder).copied().unwrap_or(0);
        if times > 0 {
            for s in spells {
                add(&mut out.spells, s, times);
            }
        }
    }
    out
}

/// `uses_of`, made once for each loaded world.
pub(super) fn use_counts(w: &World, rev: u64) -> std::sync::Arc<Uses> {
    type Kept = (u64, std::sync::Arc<Uses>);
    static KEPT: std::sync::Mutex<Option<Kept>> = std::sync::Mutex::new(None);
    if let Some((r, n)) = KEPT.lock().ok().and_then(|k| k.clone()) {
        if r == rev {
            return n;
        }
    }
    let n = std::sync::Arc::new(uses_of(w, &placed_counts(w, rev)));
    if let Ok(mut k) = KEPT.lock() {
        *k = Some((rev, n.clone()));
    }
    n
}

/// One row: the cell as the page goes to it (`x,y` or `int:<name>`), its name, the reference or record, what is said of it
/// and where it stands.
#[derive(Debug, Default, PartialEq)]
pub(super) struct ReportRow {
    pub(super) cell: String,
    pub(super) name: String,
    pub(super) id: String,
    pub(super) key: String,
    pub(super) what: String,
    pub(super) pos: [f32; 3],
}

/// The rows of one report, or an error for a name that is none.
pub(super) fn report_rows(w: &World, kind: &str) -> Result<Vec<ReportRow>, String> {
    let mut out = match kind {
        "exterior_doors" => exterior_doors(w),
        "interior_doors" => rooms_without(w, |r| r.door.is_some() && w.doors.contains_key(&r.id.to_ascii_lowercase())),
        "north_marker" => rooms_without(w, |r| r.id.eq_ignore_ascii_case("NorthMarker")),
        "dialogue_names" => dialogue_names(w),
        "bad_land" => bad_land(w),
        _ => return Err(format!("{kind} is not a report")),
    };
    out.sort_by_cached_key(|r| (r.name.to_ascii_lowercase(), r.cell.clone(), r.id.to_ascii_lowercase(), r.key.clone()));
    Ok(out)
}

/// Doors outside that lead nowhere: a row a reference.
fn exterior_doors(w: &World) -> Vec<ReportRow> {
    let mut out = Vec::new();
    for ((x, y), c) in &w.cells {
        for r in c.refs.values() {
            if !r.deleted && r.door.is_none() && w.doors.contains_key(&r.id.to_ascii_lowercase()) {
                let key = viewcore::refkey::RefKey::of(r.num, &w.plugins).map(|k| viewcore::refkey::key_text(&k)).unwrap_or_default();
                out.push(ReportRow { cell: format!("{x},{y}"), name: c.name.clone(), id: r.id.clone(), key, what: String::new(), pos: r.pos });
            }
        }
    }
    out
}

/// Interiors with no reference that `has` it.
fn rooms_without(w: &World, has: impl Fn(&viewcore::esp::CellRef) -> bool) -> Vec<ReportRow> {
    w.interiors
        .values()
        .filter(|c| !c.refs.values().any(|r| !r.deleted && has(r)))
        .map(|c| ReportRow { cell: format!("int:{}", c.name), name: c.name.clone(), ..Default::default() })
        .collect()
}

/// Topics whose ID is an object's too.
fn dialogue_names(w: &World) -> Vec<ReportRow> {
    let object = |t: &viewcore::esp::Tag| viewcore::ordercore::records::is_object_type(t) || matches!(t, b"SPEL" | b"ENCH");
    w.records
        .iter()
        .filter(|(tag, _, _)| *tag == b"DIAL")
        .filter_map(|(_, id, v)| {
            let mut types: Vec<String> = w.records.types(id).iter().filter(|t| object(t)).map(|t| String::from_utf8_lossy(t).into_owned()).collect();
            types.sort();
            (!types.is_empty()).then(|| ReportRow { id: v.id.clone(), what: types.join(" "), ..Default::default() })
        })
        .collect()
}

/// The eight neighbors: which way, and the name of the side.
const SIDES: [(i32, i32, &str); 8] =
    [(0, 1, "N"), (1, 1, "NE"), (1, 0, "E"), (1, -1, "SE"), (0, -1, "S"), (-1, -1, "SW"), (-1, 0, "W"), (-1, 1, "NW")];

/// The greatest difference of height along the side two lands share (a corner: its one vertex).
fn edge_gap(a: &Land, b: &Land, dx: i32, dy: i32) -> f32 {
    let last = VERTS - 1;
    let along = |d: i32, i: usize| match d {
        1 => (last, 0),
        -1 => (0, last),
        _ => (i, i),
    };
    let n = if dx != 0 && dy != 0 { 1 } else { VERTS };
    (0..n)
        .map(|i| {
            let ((ax, bx), (ay, by)) = (along(dx, i), along(dy, i));
            (a.heights[ay * VERTS + ax] - b.heights[by * VERTS + bx]).abs()
        })
        .fold(0.0, f32::max)
}

/// Cells whose land does not meet a neighbor's: the height of every vertex on the shared sides and corners compared. The
/// game's own numbers are sums of floats, so under a hundredth of a unit is the same height.
fn bad_land(w: &World) -> Vec<ReportRow> {
    // A record without heights stands flat at the default: it states none.
    let states = |l: &Land| l.heights.iter().any(|h| *h != viewcore::land::DEFAULT_HEIGHT);
    let lands: HashMap<(i32, i32), &Land> = w.real_lands().filter(|(_, l)| states(l)).map(|(g, l)| (*g, l)).collect();
    let grids: Vec<(i32, i32)> = lands.keys().copied().collect();
    let found = viewcore::pool::par_map(&grids, |_, g| {
        let gaps: Vec<(&str, f32)> = SIDES
            .iter()
            .filter_map(|(dx, dy, name)| {
                let gap = edge_gap(lands[g], lands.get(&(g.0 + dx, g.1 + dy))?, *dx, *dy);
                (gap > 0.01).then_some((*name, gap))
            })
            .collect();
        (!gaps.is_empty()).then(|| gaps.iter().map(|(s, d)| format!("{s} {d:.0}")).collect::<Vec<_>>().join(", "))
    });
    grids
        .iter()
        .zip(found)
        .filter_map(|(g, what)| {
            let name = w.cells.get(g).map(|c| c.name.clone()).unwrap_or_default();
            Some(ReportRow { cell: format!("{},{}", g.0, g.1), name, what: what?, ..Default::default() })
        })
        .collect()
}

/// One of the Editor's reports, as bytes (`WGTB`): `rows` (`sssssddd`: cell, its name, ID, reference key, what, x, y, z).
#[tauri::command(async)]
pub(super) fn editor_report(kind: String, state: State) -> Result<tauri::ipc::Response, String> {
    let (w, _) = world_and_rev(&state)?;
    let rows = report_rows(&w, &kind)?;
    let mut t = Tables::new();
    t.table("rows", "sssssddd", rows.len());
    for r in &rows {
        t.s(&r.cell).s(&r.name).s(&r.id).s(&r.key).s(&r.what);
        for v in r.pos {
            t.d(v as f64);
        }
    }
    Ok(tauri::ipc::Response::new(t.done()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_use_is_a_placing_a_list_entry_or_a_carried_stack() {
        let mut w = World::default();
        w.npc.levi.insert("loot".into(), vec![(1, "Ring".into()), (5, "ring".into())]);
        w.npc.levc.insert("beasts".into(), vec!["Rat".into()]);
        w.inventories.insert("chest".into(), vec![("ring".into(), -3), ("loot".into(), 1)]);
        w.inventories.insert("rat".into(), vec![("meat".into(), 2)]);
        w.inventories.insert("unused".into(), vec![("ring".into(), 9)]);
        w.npc.creature_spells.insert("rat".into(), vec!["Bite".into()]);
        let placed = HashMap::from([("chest".to_string(), 2), ("rat".to_string(), 1)]);
        let u = uses_of(&w, &placed);
        assert_eq!(u.objects["ring"], 2 + 3 * 2);
        assert_eq!((u.objects["rat"], u.objects["meat"], u.objects["loot"]), (2, 4, 2));
        assert_eq!(u.spells["bite"], 2);
    }

    fn land(grid: (i32, i32), h: f32) -> Land {
        Land {
            grid,
            heights: Box::new([h; VERTS * VERTS]),
            normals: None,
            colours: None,
            vtex: Box::new([0; viewcore::land::SUBDIV * viewcore::land::SUBDIV]),
            plugin: 0,
        }
    }

    #[test]
    fn land_that_does_not_meet_is_listed_from_both_sides() {
        let mut w = World::default();
        let mut a = land((0, 0), 8.0);
        a.heights[VERTS - 1] = 24.0; // the south-east corner
        w.lands.insert((0, 0), a);
        w.lands.insert((1, 0), land((1, 0), 8.0));
        w.lands.insert((0, 1), land((0, 1), 8.0));
        w.lands.insert((5, 5), land((5, 5), 99.0));
        let rows = report_rows(&w, "bad_land").unwrap();
        let got: Vec<(&str, &str)> = rows.iter().map(|r| (r.cell.as_str(), r.what.as_str())).collect();
        assert_eq!(got, vec![("0,0", "E 16"), ("1,0", "W 16")]);
        assert!(report_rows(&w, "nothing").is_err());
    }
}
