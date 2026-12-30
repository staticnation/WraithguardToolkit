//! Wraithguard: where things are used - every cell a mesh, a texture or a base record
//! stands in - and how contested each cell's references are, for the cell map.

use std::collections::{HashMap, HashSet};

use crate::esp::{CellRef, RefNum};
use crate::vfs::{norm, Vfs};
use crate::world::{CellHistory, History, World};

/// One cell where something stands: how many times, and the first one's placement.
#[derive(Clone, Debug, PartialEq)]
pub struct Place {
    /// `"x,y"` for an exterior, `"int:<name>"` for a room - the cell viewer's own specs.
    pub spec: String,
    pub label: String,
    pub count: usize,
    pub pos: [f32; 3],
    pub rot: f32,
}

/// A mesh path as a record names it: lower case, forward slashes, no `meshes/`.
pub fn mesh_key(p: &str) -> String {
    let n = norm(p);
    n.strip_prefix("meshes/").unwrap_or(&n).to_string()
}

/// A texture's name without folder or extension: what a NIF and an LTEX both come down to.
pub fn texture_stem(p: &str) -> String {
    let n = norm(p);
    let file = n.rsplit('/').next().unwrap_or(&n).to_string();
    match file.rfind('.') {
        Some(d) => file[..d].to_string(),
        None => file,
    }
}

/// Every base record (lowercased id) drawn with `mesh`.
pub fn ids_using_mesh(w: &World, mesh: &str) -> HashSet<String> {
    let want = mesh_key(mesh);
    let mut out: HashSet<String> = HashSet::new();
    for (id, m) in &w.models {
        if mesh_key(m) == want {
            out.insert(id.clone());
        }
    }
    for (id, m) in &w.indoor_plain {
        if mesh_key(m) == want {
            out.insert(id.clone());
        }
    }
    for (id, a) in &w.actors {
        if mesh_key(&a.model) == want || a.twin.as_deref().map(mesh_key).as_deref() == Some(want.as_str()) {
            out.insert(id.clone());
        }
    }
    out
}

fn tally(refs: &HashMap<RefNum, CellRef>, ids: &HashSet<String>) -> Option<(usize, [f32; 3], f32)> {
    let mut hit: Vec<&CellRef> = refs.values().filter(|r| ids.contains(&r.id.to_ascii_lowercase())).collect();
    if hit.is_empty() {
        return None;
    }
    hit.sort_by_key(|r| (r.num.content_file, r.num.index));
    Some((hit.len(), hit[0].pos, hit[0].rot[2]))
}

/// Every cell and room where a reference to one of `ids` stands, most first.
pub fn places_of(w: &World, ids: &HashSet<String>) -> Vec<Place> {
    let mut out: Vec<Place> = Vec::new();
    for c in w.cells.values() {
        if let Some((count, pos, rot)) = tally(&c.refs, ids) {
            let (x, y) = c.grid;
            let label = if c.name.is_empty() { format!("({x}, {y})") } else { format!("{} ({x}, {y})", c.name) };
            out.push(Place { spec: format!("{x},{y}"), label, count, pos, rot });
        }
    }
    for r in w.interiors.values() {
        if let Some((count, pos, rot)) = tally(&r.refs, ids) {
            out.push(Place { spec: format!("int:{}", r.name), label: r.name.clone(), count, pos, rot });
        }
    }
    out.sort_by(|a, b| b.count.cmp(&a.count).then(a.label.cmp(&b.label)));
    out
}

/// The reference to `id` the game's teleports go to: the first Divine or Temple marker for an Intervention, the prison
/// marker for jail (`findClosestReferenceOfObject` 0x4b96f0, `...2` 0x4b93f0; cs-ghidra/archive/r67_teleports.md 2). Outside, the
/// marker is looked for square by square: the player's own cell, then ring after ring round it, each from its south-west
/// corner east, north, west and south again; it ends at a ring with no cell in it. From a room, that room and the rooms its doors
/// lead to, door by door, are searched first; with none there, the squares round where the first door outside comes out.
pub fn nearest_marker<'a>(w: &'a World, id: &str, room: Option<&str>, pos: [f32; 2]) -> Option<(String, &'a CellRef)> {
    let id = id.to_ascii_lowercase();
    let grid = |p: [f32; 2]| ((p[0].round() as i32) >> 13, (p[1].round() as i32) >> 13);
    let Some(room) = room else { return marker_round(w, &id, grid(pos)) };
    let mut seen: HashSet<String> = HashSet::new();
    let mut out: Option<[f32; 2]> = None;
    // The rooms still to look into, the next one last: each room's doors come before those of the room it was reached from.
    let mut next = vec![crate::world::room_key(room)];
    while let Some(key) = next.pop() {
        if !seen.insert(key.clone()) {
            continue;
        }
        let Some(r) = w.interiors.get(&key) else { continue };
        let refs = in_order(&r.refs);
        if let Some(hit) = refs.iter().find(|r| r.id.eq_ignore_ascii_case(&id)) {
            return Some((r.name.clone(), hit));
        }
        let mut rooms = Vec::new();
        for d in refs.iter().filter_map(|r| r.door.as_ref()) {
            if d.cell.is_empty() {
                out.get_or_insert([d.pos[0], d.pos[1]]);
            } else {
                rooms.push(crate::world::room_key(&d.cell));
            }
        }
        next.extend(rooms.into_iter().rev());
    }
    marker_round(w, &id, grid(out?))
}

/// The chest confiscated goods go to (`crimePayFine` 0x56ae70, `crimePrisonTime` 0x56a620, the marker from 0x48ee30;
/// cs-ghidra/archive/r73_reading_list.md 2.6): the `PrisonMarker` that `nearest_marker` finds must lead somewhere, and the
/// chest is the first `stolen_goods` not deleted in the cell its door goes to, in the game's order (`in_order`). None
/// when the marker has no destination, the cell is not in the world or holds no such chest.
pub fn prison_chest<'a>(w: &'a World, marker: &CellRef) -> Option<&'a CellRef> {
    let d = marker.door.as_ref()?;
    let refs = if d.cell.is_empty() {
        let g = ((d.pos[0].round() as i32) >> 13, (d.pos[1].round() as i32) >> 13);
        &w.cells.get(&g)?.refs
    } else {
        &w.interiors.get(&crate::world::room_key(&d.cell))?.refs
    };
    in_order(refs).into_iter().find(|r| r.id.eq_ignore_ascii_case("stolen_goods"))
}

/// A cell's references as the game lists them: the persistent ones first, each lot in the order they were made.
fn in_order(refs: &HashMap<RefNum, CellRef>) -> Vec<&CellRef> {
    let mut v: Vec<&CellRef> = refs.values().filter(|r| !r.deleted).collect();
    v.sort_by_key(|r| (r.temporary && r.door.is_none(), r.num.content_file, r.num.index));
    v
}

fn marker_round<'a>(w: &'a World, id: &str, at: (i32, i32)) -> Option<(String, &'a CellRef)> {
    let found = |g: (i32, i32)| w.cells.get(&g).and_then(|c| in_order(&c.refs).into_iter().find(|r| r.id.eq_ignore_ascii_case(id)));
    w.cells.get(&at)?;
    if let Some(r) = found(at) {
        return Some((String::new(), r));
    }
    for n in 1.. {
        let (mut x, mut y, mut any) = (at.0 - n, at.1 - n, false);
        for (dx, dy) in [(1, 0), (0, 1), (-1, 0), (0, -1)] {
            for _ in 0..2 * n {
                any |= w.cells.contains_key(&(x, y));
                if let Some(r) = found((x, y)) {
                    return Some((String::new(), r));
                }
                x += dx;
                y += dy;
            }
        }
        if !any {
            return None;
        }
    }
    None
}

/// The meshes (as records name them) whose file names the texture `tex` - read from the
/// files, every distinct mesh in the load order once, in parallel. A NIF names its
/// textures as plain strings, so a case-blind search for the name is the answer without
/// a parse.
pub fn meshes_naming_texture(w: &World, vfs: &Vfs, tex: &str) -> Vec<String> {
    let stem = texture_stem(tex);
    if stem.is_empty() {
        return Vec::new();
    }
    let mut meshes: Vec<String> = w.models.values().chain(w.indoor_plain.values()).map(|m| mesh_key(m)).collect();
    meshes.extend(w.actors.values().filter(|a| !a.model.is_empty()).map(|a| mesh_key(&a.model)));
    meshes.sort();
    meshes.dedup();
    let needle = stem.as_bytes().to_vec();
    let hits = crate::pool::par_map(&meshes, |_, m| {
        let Some(loc) = vfs.resolve_mesh(m) else { return false };
        let Some(bytes) = vfs.load(&loc) else { return false };
        names(&bytes, &needle)
    });
    meshes.into_iter().zip(hits).filter(|(_, h)| *h).map(|(m, _)| m).collect()
}

/// Whether `hay` holds `needle` as a file name: case-blind, with no name character just
/// before it and a `.` just after, so `tx_rock` matches neither `tx_rock_02` nor
/// `mytx_rock`.
fn names(hay: &[u8], needle: &[u8]) -> bool {
    let n = needle.len();
    if n == 0 || hay.len() < n {
        return false;
    }
    'outer: for i in 0..=hay.len() - n {
        for k in 0..n {
            if hay[i + k].to_ascii_lowercase() != needle[k] {
                continue 'outer;
            }
        }
        let before = if i == 0 { b'\\' } else { hay[i - 1] };
        let after = hay.get(i + n).copied().unwrap_or(b'.');
        if !(before.is_ascii_alphanumeric() || before == b'_' || before == b'-') && after == b'.' {
            return true;
        }
    }
    false
}

/// The exterior cells whose ground paints the texture `tex`.
pub fn land_places(w: &World, tex: &str) -> Vec<Place> {
    let stem = texture_stem(tex);
    let ids: HashSet<String> = w
        .ltex_file
        .iter()
        .filter(|(_, f)| texture_stem(f) == stem)
        .map(|(id, _)| id.clone())
        .collect();
    let mut out: Vec<Place> = Vec::new();
    for (grid, land) in &w.lands {
        let n = land
            .vtex
            .iter()
            .filter(|&&v| w.ltex_for(v, land.plugin).map(|t| ids.contains(&t.to_ascii_lowercase())).unwrap_or(false))
            .count();
        if n == 0 {
            continue;
        }
        let (x, y) = *grid;
        let name = w.cells.get(grid).map(|c| c.name.clone()).unwrap_or_default();
        let label = if name.is_empty() { format!("({x}, {y})") } else { format!("{name} ({x}, {y})") };
        let pos = [x as f32 * 8192.0 + 4096.0, y as f32 * 8192.0 + 4096.0, 0.0];
        out.push(Place { spec: format!("{x},{y}"), label, count: n, pos, rot: 0.0 });
    }
    out.sort_by(|a, b| b.count.cmp(&a.count).then(a.label.cmp(&b.label)));
    out
}

/// How contested a cell's references are: those two or more plugins supplied a version
/// of, and those a plugin deleted or moved away.
pub fn conflicts(refs: &HashMap<RefNum, CellRef>, hist: &History, cell: &CellHistory) -> usize {
    refs.values()
        .filter(|r| {
            let t = &hist.of(&r.num).touched;
            t.iter().any(|x| Some(x) != t.first())
        })
        .count()
        + cell.gone.len()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_marker_is_found_ring_by_ring_and_through_doors() {
        use crate::esp::DoorDest;
        let mk = |i: u32, id: &str, x: f32, y: f32, door: Option<(&str, f32, f32)>| {
            let num = RefNum { content_file: 0, index: i };
            let door = door.map(|(c, x, y)| DoorDest { pos: [x, y, 0.0], rot: [0.0; 3], cell: c.to_string() });
            (num, CellRef { num, id: id.to_string(), pos: [x, y, 0.0], door, ..Default::default() })
        };
        let mut w = World::default();
        for x in -3..=3 {
            for y in -3..=3 {
                let cell = gardenfell_world::world::Cell { name: String::new(), grid: (x, y), region: String::new(), water: None, refs: HashMap::new(), prov: Default::default() };
                w.cells.insert((x, y), cell);
            }
        }
        let mut put = |g: (i32, i32), r: (RefNum, CellRef)| {
            w.cells.get_mut(&g).unwrap().refs.insert(r.0, r.1);
        };
        // Both one ring off: the south side is walked before the north, whichever is nearer in units.
        put((0, 1), mk(1, "DivineMarker", 10.0, 8200.0, None));
        put((1, -1), mk(2, "divinemarker", 16000.0, -8000.0, None));
        put((3, 3), mk(3, "TempleMarker", 25000.0, 25000.0, None));
        let hit = |w: &World, id: &str, room: Option<&str>, p: [f32; 2]| nearest_marker(w, id, room, p).map(|(c, r)| (c, r.num.index));
        assert_eq!(hit(&w, "DivineMarker", None, [4096.0, 8000.0]), Some((String::new(), 2)));
        assert_eq!(hit(&w, "DivineMarker", None, [4096.0, 9000.0]), Some((String::new(), 1)));
        assert_eq!(hit(&w, "TempleMarker", None, [-20000.0, -20000.0]), Some((String::new(), 3)));
        assert_eq!(hit(&w, "PrisonMarker", None, [0.0, 0.0]), None);
        assert_eq!(hit(&w, "DivineMarker", None, [900_000.0, 0.0]), None);
        // From a room: a marker behind its doors wins; else the square of the first door outside.
        for (name, refs) in [
            ("Cellar", vec![mk(10, "door", 0.0, 0.0, Some(("Hall", 0.0, 0.0)))]),
            ("Hall", vec![mk(11, "door", 0.0, 0.0, Some(("cellar", 0.0, 0.0))), mk(12, "door", 0.0, 0.0, Some(("", 25000.0, 24000.0))), mk(13, "door", 0.0, 0.0, Some(("Shrine", 0.0, 0.0)))]),
            ("Shrine", vec![mk(14, "DivineMarker", 5.0, 5.0, None)]),
        ] {
            let r = w.interiors.entry(crate::world::room_key(name)).or_default();
            r.name = name.to_string();
            r.refs = refs.into_iter().collect();
        }
        assert_eq!(hit(&w, "DivineMarker", Some("cellar"), [0.0, 0.0]), Some(("Shrine".to_string(), 14)));
        assert_eq!(hit(&w, "TempleMarker", Some("Cellar"), [0.0, 0.0]), Some((String::new(), 3)));
        assert_eq!(hit(&w, "TempleMarker", Some("Shrine"), [0.0, 0.0]), None);
    }

    #[test]
    fn the_confiscation_chest_is_the_first_in_the_cell_the_marker_leads_to() {
        use crate::esp::DoorDest;
        let mk = |i: u32, id: &str, door: Option<(&str, f32, f32)>| {
            let num = RefNum { content_file: 0, index: i };
            let door = door.map(|(c, x, y)| DoorDest { pos: [x, y, 0.0], rot: [0.0; 3], cell: c.to_string() });
            (num, CellRef { num, id: id.to_string(), door, ..Default::default() })
        };
        let mut w = World::default();
        let mut gone = mk(1, "stolen_goods", None);
        gone.1.deleted = true;
        let mut later = mk(2, "Stolen_Goods", None);
        later.1.temporary = true;
        let first = mk(3, "stolen_goods", None);
        let room = w.interiors.entry(crate::world::room_key("Jail")).or_default();
        room.name = "Jail".to_string();
        room.refs = [gone, later, first, mk(4, "chest_small_01", None)].into_iter().collect();
        let chest = |w: &World, m: &(RefNum, CellRef)| prison_chest(w, &m.1).map(|r| r.num.index);
        // Deleted ones skipped, the persistent before the temporary.
        assert_eq!(chest(&w, &mk(9, "PrisonMarker", Some(("jail", 0.0, 0.0)))), Some(3));
        // No destination, or a cell with none: no chest.
        assert_eq!(chest(&w, &mk(9, "PrisonMarker", None)), None);
        assert_eq!(chest(&w, &mk(9, "PrisonMarker", Some(("Elsewhere", 0.0, 0.0)))), None);
        let cell = gardenfell_world::world::Cell { name: String::new(), grid: (1, -1), region: String::new(), water: None, refs: [mk(5, "stolen_goods", None)].into_iter().collect(), prov: Default::default() };
        w.cells.insert((1, -1), cell);
        assert_eq!(chest(&w, &mk(9, "PrisonMarker", Some(("", 9000.0, -100.0)))), Some(5));
    }

    #[test]
    fn a_texture_is_matched_by_its_whole_name() {
        assert!(names(b"\x00\x00textures\\TX_Rock_01.dds\x00", b"tx_rock_01"));
        assert!(names(b"\x10\x00\x00\x00tx_rock_01.tga", b"tx_rock_01"));
        assert!(!names(b"textures\\tx_rock_01b.dds", b"tx_rock_01"));
        assert!(!names(b"textures\\mytx_rock_01.dds", b"tx_rock_01"));
        assert_eq!(texture_stem("Textures\\TX_Rock_01.DDS"), "tx_rock_01");
        assert_eq!(mesh_key("Meshes\\x\\Rock.NIF"), "x/rock.nif");
    }
}
