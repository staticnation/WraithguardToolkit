//! A placed object's identity and which version of it the load order keeps.
//!
//! A reference is named by the plugin that created it and its index there. A plugin
//! writes that as a master index (`0`: itself; `n`: its `n`th master) and the index; read
//! in another plugin, the same reference has another master index, so the name is
//! resolved through each plugin's own master list ([`origin`]).
//!
//! Which version wins ([`winner`]): the last plugin's, in load order, **unless some plugin
//! deleted the reference: a deletion sticks.** Deletion is a flag the game keeps on the
//! reference, not its removal - the object is still there, hidden - so a later plugin's record
//! for the same reference (an edit, a re-placing, a move) moves or edits a hidden thing and the
//! player still sees nothing (Robin, from the community: "moving it just moves the hidden
//! thing"; his in-game cases, `gardenfell-esp-format.md` §7 and §9.0: the Seyda Neen lighthouse,
//! Wolverine Hall's flag). It is Gardenfell's round 18fc `dead` set. The plugin that deletes
//! first stands, deleted; the plain records after it are ignored ([`Winner::ignored`]); a later
//! deletion of the same reference changes nothing and is neither. A reference nobody deletes:
//! the last record stands, whole.
//!
//! **What this rests on, and what it does not**: Wraithguard put the opposite rule in for a
//! while (Gardenfell patch 0017, "a later record undeletes") on the strength of an in-game test
//! (`tests/ingame/README.md`: five piles) and took it out again (2026-10-31). That test's
//! references are all *persistent* and in an *interior* (no `NAM0` anywhere), where the later
//! record did win; Robin's are *temporary* references in *exteriors*, where the deletion
//! stuck. The two have not been reconciled: `tests/ingame/` Variant T (every reference
//! temporary) is the next check, and if it shows the section matters this rule has to know
//! which section a reference is in (Gardenfell carries `CellRef.temporary`).
//! Cases: `tests/fixtures/ref_cases.json`, run here and by `tests/test_ref_cases.py`.
//!
//! **Where a moved reference stands ([`standing`])**: plugin B moves a reference out of its home
//! cell (MVRF/CNDT) and a later plugin C has a plain record for it in the home cell. The
//! Construction Set and Morrowind.exe find the reference by its index in the home cell and its
//! 3x3 neighbors, apply C's record to it field by field, and carry B's move out after every
//! plugin has loaded (`cs-ghidra/r4.md`, Phase 2b): one reference, in B's cell, with C's fields.
//! Only when the lookup misses (a move to an interior, or to an exterior more than one cell away)
//! does C's record become a second, new reference at home beside B's moved one.

/// The plugin a reference's master index names, read in the plugin it is in: `0` the
/// plugin itself, `n` its `n`th master; `None` for an index its list does not reach.
pub fn origin<'a>(plugin: &'a str, masters: &'a [String], mast_index: i64) -> Option<&'a str> {
    match mast_index {
        0 => Some(plugin),
        n if n > 0 => masters.get(usize::try_from(n - 1).ok()?).map(String::as_str),
        _ => None,
    }
}

/// One plugin's record for a reference, as [`winner`] reads them: the plugin's position in
/// the versions given, and whether this record deletes the reference.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Version {
    pub plugin: usize,
    pub deleted: bool,
}

/// Which version of one reference stands.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Winner {
    /// The version that stands (an index into the versions given).
    pub at: usize,
    /// Whether it is deleted.
    pub deleted: bool,
    /// Versions the game ignores (indices into the versions): the plain records after the
    /// first deletion, which edit a hidden object. Empty when nobody deleted the reference.
    pub ignored: Vec<usize>,
}

/// The version of one reference that stands, from its versions in load order (every
/// record any plugin has for the same origin and index). `None` for no versions.
pub fn winner(versions: &[Version]) -> Option<Winner> {
    if versions.is_empty() {
        return None;
    }
    // A deletion sticks: the first plugin to delete it is the one that stands.
    let Some(first) = versions.iter().position(|v| v.deleted) else {
        return Some(Winner { at: versions.len() - 1, deleted: false, ignored: Vec::new() });
    };
    let ignored = (first + 1..versions.len()).filter(|&i| !versions[i].deleted).collect();
    Some(Winner { at: first, deleted: true, ignored })
}

/// One reference standing in the world: the version whose fields it has, and the exterior grid
/// it stands in (`None`: its home cell).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Standing {
    pub at: usize,
    pub cell: Option<(i64, i64)>,
}

/// Whether the load-time lookup for a record in the cell `home` reaches a reference standing in
/// `at`: the Construction Set and the game search the cell and its 3x3 neighbors.
pub fn in_reach(home: (i64, i64), at: (i64, i64)) -> bool {
    (home.0 - at.0).abs() <= 1 && (home.1 - at.1).abs() <= 1
}

/// The references that stand for one reference's versions (all in its home cell's records, in
/// load order), each version `(deleted, move)` with `move` the exterior grid its MVRF/CNDT sends
/// it to. `home` is the home cell's grid, `None` for an interior (no neighbors are searched
/// there). Usually one, sorted by version. A deletion sticks and leaves none. A move takes the
/// reference out of the cell it stood in (a move to its own home cell is home). A plain record
/// edits the reference where it stands when the lookup reaches it ([`in_reach`]); otherwise it is
/// a new reference at home, beside the moved one.
pub fn standing(home: Option<(i64, i64)>, versions: &[(bool, Option<(i64, i64)>)]) -> Vec<Standing> {
    let mut at_home: Option<usize> = None;
    let mut away: Option<Standing> = None;
    for (i, (deleted, to)) in versions.iter().enumerate() {
        if *deleted {
            return Vec::new();
        }
        match to {
            Some(t) if Some(*t) == home => {
                away = None;
                at_home = Some(i);
            }
            Some(t) => {
                at_home = None;
                away = Some(Standing { at: i, cell: Some(*t) });
            }
            None => match &away {
                Some(m) if at_home.is_none() && matches!((home, m.cell), (Some(h), Some(c)) if in_reach(h, c)) => {
                    away = Some(Standing { at: i, cell: m.cell });
                }
                _ => at_home = Some(i),
            },
        }
    }
    let mut out: Vec<Standing> = away.into_iter().collect();
    out.extend(at_home.map(|at| Standing { at, cell: None }));
    out.sort_by_key(|s| s.at);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_plain_record_edits_a_moved_reference_where_it_stands() {
        let h = Some((1, 1));
        // Moved next door, then a plain record at home: one reference, there, C's fields.
        let got = standing(h, &[(false, None), (false, Some((2, 1))), (false, None)]);
        assert_eq!(got, vec![Standing { at: 2, cell: Some((2, 1)) }]);
        // Moved far: the lookup misses, two references.
        let got = standing(h, &[(false, None), (false, Some((4, 1))), (false, None)]);
        assert_eq!(got, vec![Standing { at: 1, cell: Some((4, 1)) }, Standing { at: 2, cell: None }]);
        // An interior home searches no neighbors.
        assert_eq!(standing(None, &[(false, None), (false, Some((2, 1))), (false, None)]).len(), 2);
        // A later plain record then edits the new reference at home, not the moved one.
        let got = standing(h, &[(false, None), (false, Some((4, 1))), (false, None), (false, None)]);
        assert_eq!(got, vec![Standing { at: 1, cell: Some((4, 1)) }, Standing { at: 3, cell: None }]);
        // A later move takes both; moved back home it stands at home; a deletion leaves none.
        assert_eq!(standing(h, &[(false, None), (false, Some((4, 1))), (false, None), (false, Some((3, 1)))]), vec![Standing { at: 3, cell: Some((3, 1)) }]);
        assert_eq!(standing(h, &[(false, None), (false, Some((2, 1))), (false, Some((1, 1))), (false, None)]), vec![Standing { at: 3, cell: None }]);
        assert!(standing(h, &[(false, None), (false, Some((2, 1))), (true, None)]).is_empty());
        assert!(standing(h, &[(false, None), (true, None), (false, Some((2, 1)))]).is_empty());
    }

    #[test]
    fn master_indices_name_plugins() {
        let m = vec!["Morrowind.esm".to_string(), "Tribunal.esm".to_string()];
        assert_eq!(origin("Mod.esp", &m, 0), Some("Mod.esp"));
        assert_eq!(origin("Mod.esp", &m, 2), Some("Tribunal.esm"));
        assert_eq!(origin("Mod.esp", &m, 3), None);
        assert_eq!(origin("Mod.esp", &m, -1), None);
    }

    #[test]
    fn with_no_deletion_the_last_version_stands() {
        let v = |plugin, deleted| Version { plugin, deleted };
        let w = winner(&[v(0, false), v(1, false)]).unwrap();
        assert_eq!((w.at, w.deleted, w.ignored), (1, false, vec![]));
        assert!(winner(&[]).is_none());
    }

    #[test]
    fn a_deletion_sticks() {
        let v = |plugin, deleted| Version { plugin, deleted };
        // an edit after the deletion is ignored
        let w = winner(&[v(0, false), v(1, true), v(2, false)]).unwrap();
        assert_eq!((w.at, w.deleted, w.ignored), (1, true, vec![2]));
        // a deletion after it changes nothing: the first stands, only the plain record is ignored
        let w = winner(&[v(0, false), v(1, true), v(2, false), v(3, true)]).unwrap();
        assert_eq!((w.at, w.deleted, w.ignored), (1, true, vec![2]));
        // a deletion that is the last version
        let w = winner(&[v(0, false), v(1, false), v(2, true)]).unwrap();
        assert_eq!((w.at, w.deleted, w.ignored), (2, true, vec![]));
    }
}
