//! The Construction Set's "Test/Fix all path grids" (`cs-ghidra/archive/r3.md` question 5, `cs-ghidra/archive/r2_load_prefs.md`
//! question 6): every cell's path grid in the load order's final state - each cell's winning PGRD, the
//! patch's changes over it - given the Construction Set's "Fix invalid points" (`verify::fix_path_grid`, the
//! rules Verify's report shares), exterior against the winning LAND's heights, interior against its winning
//! CELL's water.
//!
//! Only PGRD, LAND and the cells' water are read: the PGRDs of every plugin (their own type, in parallel,
//! `Session::warm`), one LAND record for each exterior grid that has points, one cell's water fields for
//! each interior (`Session::cell_water`, from the file's framing). No cell's references are parsed.
//!
//! The test touches nothing. The fix queues every changed grid as one change (`Editor::batch`: one undo
//! step), through `set_pathgrid` as a single grid's edit is: a master's grid becomes the patch's. Like the
//! Construction Set's it does not save.

use std::collections::HashMap;

use indexmap::IndexMap;
use serde_json::{json, Value};

use crate::edit::{set_at, EditError, Editor};
use crate::key::{deletes, type_name};
use crate::places::pathgrid_geometry;
use crate::queue::Choice;
use crate::session::PATCH;
use crate::verify::{fix_path_grid, land_heights, FixedGrid, Surface};

/// How many warnings and changed cells the answer lists by name (the counts are always whole).
const LISTED: usize = 200;

/// The queued values of each record: `(record type, key in lower case)` to `(path, value)`.
type Queued = HashMap<(String, String), Vec<(String, Value)>>;

/// One path grid of the final state, and what the fix does to it.
struct Planned {
    /// The cell as `set_pathgrid` and the page name it: an interior's name, an exterior's `(x, y)`.
    cell: String,
    /// The plugin whose PGRD wins (the patch's name for a grid the patch made).
    origin: String,
    fixed: FixedGrid,
    before: usize,
}

impl Editor {
    /// The patch's queued values by record (type, key in lower case), in the order they were made: read once for
    /// a pass over thousands of grids.
    fn queued_values(&self) -> Queued {
        let mut out: Queued = HashMap::new();
        for ((t, k), choices) in self.queue.fields().iter() {
            for c in choices {
                if let Choice::Value { path, value } = c {
                    out.entry((t.clone(), k.to_lowercase())).or_default().push((path.clone(), value.clone()));
                }
            }
        }
        out
    }

    /// Every path grid of the load order's final state with the plugin it comes from: the last plugin's
    /// version of each (a deleting one takes the grid out), the patch's queued values over it, and the grids
    /// the patch makes. In the order each grid is first met.
    fn final_pathgrids(&self, queued: &Queued) -> Vec<(String, Value)> {
        let mut out: IndexMap<String, (String, Value)> = IndexMap::new();
        self.session.warm(&["PGRD"]);
        for name in self.session.order() {
            for (k, r) in self.session.records(name, "PGRD").iter() {
                if type_name(r) != "PathGrid" {
                    continue;
                }
                if deletes(r) {
                    out.shift_remove(k);
                } else {
                    out.insert(k.clone(), (self.session.spelled(name).to_string(), r.clone()));
                }
            }
        }
        for (k, (_, rec)) in out.iter_mut() {
            for (path, value) in queued.get(&("PathGrid".to_string(), k.clone())).into_iter().flatten() {
                let _ = set_at(rec, path, value.clone());
            }
        }
        for made in self.queue.new_records().filter(|m| m.record_type == "PathGrid") {
            out.insert(made.key.to_lowercase(), (PATCH.to_string(), made.record.clone()));
        }
        out.into_values().collect()
    }

    /// An exterior cell's land heights in the final state: the winning plugin's LAND (that one record parsed),
    /// or the patch's own, the patch's queued values over it. `None`: no land, or none that can be read.
    fn final_land_heights(&self, queued: &Queued, x: i64, y: i64) -> Option<Vec<Vec<f64>>> {
        let key = format!("({x}, {y})");
        if let Some(made) = self.queue.new_record("Landscape", &key) {
            return land_heights(&made.record);
        }
        let plugin = self.session.id_holders("LAND", &key).pop()?;
        let mut rec = self.session.land_record(&plugin, (x, y))?;
        for (path, value) in queued.get(&("Landscape".to_string(), key)).into_iter().flatten() {
            let _ = set_at(&mut rec, path, value.clone());
        }
        land_heights(&rec)
    }

    /// An interior's water height in the final state, when it has water (the cell's winning version, the
    /// patch's changes over it): its `DATA` flags and `WHGT`, nothing else of the cell read.
    fn final_water(&self, queued: &Queued, name: &str) -> Option<f64> {
        let low = name.to_lowercase();
        let mut rec = if let Some(made) = self.queue.new_record("Cell", name) {
            made.record.clone()
        } else {
            let (has, level) = match self.session.cell_holders(&low) {
                Some(holders) => holders.last().and_then(|p| self.session.cell_water(p, &low))?,
                None => {
                    let found = self.find("CELL", name, None)?;
                    let r = found.record();
                    (crate::verify::has_flag(r, "data.flags", "HAS_WATER"), r.get("water_height").and_then(Value::as_f64).unwrap_or(0.0))
                }
            };
            json!({"data": {"flags": if has { "IS_INTERIOR | HAS_WATER" } else { "IS_INTERIOR" }}, "water_height": level})
        };
        for (path, value) in queued.get(&("Cell".to_string(), low)).into_iter().flatten() {
            let _ = set_at(&mut rec, path, value.clone());
        }
        crate::verify::has_flag(&rec, "data.flags", "HAS_WATER").then(|| rec.get("water_height").and_then(Value::as_f64).unwrap_or(0.0))
    }

    /// Every path grid in the final state with its fix.
    fn plan_pathgrids(&self) -> Vec<Planned> {
        let mut plan = Vec::new();
        let queued = self.queued_values();
        for (origin, rec) in self.final_pathgrids(&queued) {
            let (points, links) = pathgrid_geometry(&rec);
            let at = rec.get("data").and_then(|d| d.get("grid")).and_then(Value::as_array).map(|g| g.iter().map(|v| v.as_i64().unwrap_or(0)).collect::<Vec<_>>()).unwrap_or_default();
            let exterior = at.len() == 2 && (at[0] != 0 || at[1] != 0);
            let cell = if exterior {
                format!("({}, {})", at[0], at[1])
            } else {
                let named = rec.get("cell").and_then(Value::as_str).filter(|c| !c.is_empty());
                named.map(str::to_string).unwrap_or_else(|| crate::key::record_key(&rec))
            };
            // An empty or a huge grid is only warned about: no land or water is looked up for it.
            let skipped = points.is_empty() || points.len() > 2000;
            let fixed = if skipped {
                fix_path_grid(&points, &links, Surface::Water(None))
            } else if exterior {
                let heights = self.final_land_heights(&queued, at[0], at[1]);
                fix_path_grid(&points, &links, Surface::Land(heights.as_deref()))
            } else {
                fix_path_grid(&points, &links, Surface::Water(self.final_water(&queued, &cell)))
            };
            plan.push(Planned { cell, origin, fixed, before: points.len() });
        }
        plan
    }

    /// The answer both links give: what the fix does to the load order's path grids, or has done.
    /// `{grids, changed, points, removed, raised, empty, over2000, plugins: [{plugin, grids}], cells: [...],
    /// warnings: [...], message}`.
    fn pathgrid_report(&self, plan: &[Planned], done: bool) -> Value {
        let changed: Vec<&Planned> = plan.iter().filter(|p| p.fixed.count() > 0).collect();
        let (removed, raised): (usize, usize) = changed.iter().fold((0, 0), |a, p| (a.0 + p.fixed.removed, a.1 + p.fixed.raised));
        let mut plugins: IndexMap<String, usize> = IndexMap::new();
        for p in &changed {
            *plugins.entry(p.origin.clone()).or_default() += 1;
        }
        let warned: Vec<&Planned> = plan.iter().filter(|p| p.fixed.warning.is_some()).collect();
        let empty = warned.iter().filter(|p| p.fixed.warning == Some("empty")).count();
        let n = changed.len();
        let message = if n == 0 {
            "PathGrid test complete. All PathGrid points valid.".to_string()
        } else if done {
            format!("Fixed {n} path grids with invalid points")
        } else {
            format!("{n} path grids have invalid points")
        };
        json!({
            "grids": plan.len(), "changed": n, "points": removed + raised, "removed": removed, "raised": raised,
            "empty": empty, "over2000": warned.len() - empty,
            "plugins": plugins.iter().map(|(plugin, grids)| json!({"plugin": plugin, "grids": grids})).collect::<Vec<_>>(),
            "cells": changed.iter().take(LISTED).map(|p| json!({"cell": p.cell, "plugin": p.origin, "removed": p.fixed.removed, "raised": p.fixed.raised, "points": p.before})).collect::<Vec<_>>(),
            "warnings": warned.iter().take(LISTED).map(|p| json!({"cell": p.cell, "plugin": p.origin, "points": p.before, "warning": match p.fixed.warning {
                Some("empty") => "PathGrid now EMPTY!!".to_string(),
                _ => format!("PathGrid contains {} points!!", p.before),
            }})).collect::<Vec<_>>(),
            "message": message, "done": done,
        })
    }

    /// "Test all path grids": what [`Editor::fix_all_pathgrids`] would do, touching nothing.
    pub fn test_all_pathgrids(&self) -> Value {
        self.pathgrid_report(&self.plan_pathgrids(), false)
    }

    /// "Fix all path grids": every changed grid queued into the patch, as one change (one undo step), each
    /// the way a single grid's edit is queued - a master's grid becomes the patch's. Nothing is saved.
    pub fn fix_all_pathgrids(&mut self) -> Result<Value, EditError> {
        let plan = self.plan_pathgrids();
        let report = self.pathgrid_report(&plan, true);
        let changed: Vec<&Planned> = plan.iter().filter(|p| p.fixed.count() > 0).collect();
        if changed.is_empty() {
            return Ok(report);
        }
        self.batch(|ed| {
            for p in &changed {
                let points: Vec<Value> = p.fixed.points.iter().map(|l| json!(l)).collect();
                let edges: Vec<Value> = p.fixed.edges.iter().filter(|e| e[0] != e[1]).map(|e| json!(e)).collect();
                ed.set_pathgrid(&p.cell, &points, &edges)?;
            }
            Ok(())
        })?;
        Ok(report)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::places::flat_land;
    use crate::queue::PatchQueue;
    use crate::session::Session;
    use std::path::PathBuf;

    /// A path grid record: points `[x, y, z]` and links `[from, to]`, one way each.
    fn grid(at: (i32, i32), cell: &str, pts: &[[i64; 3]], edges: &[[usize; 2]]) -> Value {
        let mut links: Vec<Vec<i64>> = vec![Vec::new(); pts.len()];
        for e in edges {
            links[e[0]].push(e[1] as i64);
        }
        json!({
            "type": "PathGrid", "flags": "", "cell": cell,
            "data": {"grid": [at.0, at.1], "granularity": 1024, "point_count": pts.len()},
            "points": pts.iter().enumerate().map(|(i, p)| json!({"location": p, "auto_generated": 0, "connection_count": links[i].len()})).collect::<Vec<_>>(),
            "connections": links.concat(),
        })
    }

    /// A ring of links through every point (so none is unconnected).
    fn ring(n: usize) -> Vec<[usize; 2]> {
        (0..n).flat_map(|i| [[i, (i + 1) % n], [(i + 1) % n, i]]).collect()
    }

    fn cell(name: &str, water: Option<f64>) -> Value {
        json!({"type": "Cell", "flags": "", "name": name, "data": {"flags": if water.is_some() { "IS_INTERIOR | HAS_WATER" } else { "IS_INTERIOR" }, "grid": [0, 0]},
            "water_height": water.unwrap_or(0.0), "references": []})
    }

    /// `Base.esm` (the lands, the cells, and the grids `base`), `Mod.esp` over it (`modd`).
    fn editor(base: Vec<Value>, modd: Vec<Value>) -> Editor {
        let header = json!({"type": "Header", "flags": "", "version": 1.3, "file_type": "Esm", "author": "", "description": "", "num_objects": 0, "masters": []});
        let lands = vec![flat_land((1, 1), 100.0, 0).unwrap(), flat_land((2, 2), -50.0, 0).unwrap()];
        let session = Session::with_reader(
            vec![("Base.esm".into(), PathBuf::from("Base.esm")), ("Mod.esp".into(), PathBuf::from("Mod.esp"))],
            Box::new(move |path, tag| {
                let base_file = path.to_string_lossy() == "Base.esm";
                let mine = if base_file { &base } else { &modd };
                let of = |t: &str| mine.iter().filter(|r| r["type"] == t).cloned().collect::<Vec<_>>();
                Ok(match tag {
                    "TES3" => vec![header.clone()],
                    "LAND" if base_file => lands.clone(),
                    "PGRD" => of("PathGrid"),
                    "CELL" => of("Cell"),
                    _ => Vec::new(),
                })
            }),
        );
        Editor::new(session, PatchQueue::new(), None)
    }

    /// The load order the tests share: an exterior hill (1, 1), an exterior sea floor (2, 2), a flooded interior.
    fn world() -> Editor {
        let hill = grid(
            (1, 1),
            "",
            &[[100, 100, 50], [200, 200, 150], [300, 300, 150], [200, 200, 150], [900, 900, 400], [400, 400, 150]],
            // point 4 has no link; point 3 is a duplicate of 1; point 0 is under the land (raised to 105)
            &[[0, 1], [1, 0], [1, 2], [2, 1], [2, 5], [5, 2], [3, 2], [2, 3]],
        );
        let sea = grid((2, 2), "", &[[100, 100, -10], [200, 200, 10], [300, 300, -80], [400, 400, 20]], &[ring(4), vec![[1, 3], [3, 1]]].concat());
        let vault = grid((0, 0), "Vault", &[[0, 0, -30], [10, 10, 5], [20, 20, 10], [30, 30, -10]], &ring(4));
        let dry = grid((0, 0), "Dry", &[[0, 0, -30], [10, 10, 5]], &ring(2));
        editor(vec![hill, sea, vault, dry, cell("Vault", Some(-20.0)), cell("Dry", None)], Vec::new())
    }

    #[test]
    fn the_dry_run_counts_and_touches_nothing() {
        let ed = world();
        let r = ed.test_all_pathgrids();
        // hill: point 4 (no links) and 3 (duplicate) go, 0 is raised; sea: points 0 (sea) and 2 (under sea-floor
        // land) go; vault: point 0 (-30) is under the water at -20 (3 at -10 is not); dry: no water, nothing.
        assert_eq!((r["grids"].as_u64(), r["changed"].as_u64()), (Some(4), Some(3)), "{r}");
        assert_eq!((r["removed"].as_u64(), r["raised"].as_u64(), r["points"].as_u64()), (Some(5), Some(1), Some(6)), "{r}");
        assert_eq!(r["plugins"], json!([{"plugin": "Base.esm", "grids": 3}]));
        assert_eq!(r["message"], "3 path grids have invalid points");
        assert!(ed.queue.fields().is_empty() && ed.queue.new_records().next().is_none());
        assert_eq!(ed.queue.revision, 0);
        assert_eq!(ed.can_undo(), json!({"undo": 0, "redo": 0}));
    }

    #[test]
    fn a_fixed_master_grid_goes_into_the_patch_as_one_undo_step() {
        let mut ed = world();
        let r = ed.fix_all_pathgrids().unwrap();
        assert_eq!(r["message"], "Fixed 3 path grids with invalid points");
        assert_eq!(ed.can_undo(), json!({"undo": 1, "redo": 0}));
        // The master's grid is the patch's now: its changed points and links queued, based on the master's.
        let hill = ed.pathgrid_view("(1, 1)");
        assert_eq!(hill["queued"], true);
        assert_eq!(hill["points"], json!([[100, 100, 105], [200, 200, 150], [300, 300, 150], [400, 400, 150]]));
        assert_eq!(hill["edges"], json!([[0, 1], [1, 0], [1, 2], [2, 1], [2, 3], [3, 2]]));
        assert!(ed.queue.fields().contains(&("PathGrid".to_string(), "(1, 1)".to_string())));
        // Vault went through the interior's water, Dry (no water flag) did not.
        assert_eq!(ed.pathgrid_view("Vault")["points"], json!([[10, 10, 5], [20, 20, 10], [30, 30, -10]]));
        assert_eq!(ed.pathgrid_view("Dry")["queued"], false);
        // Fixed means fixed: the grids are valid now, and a second run changes nothing and adds no step.
        assert_eq!(ed.test_all_pathgrids()["changed"], 0);
        let again = ed.fix_all_pathgrids().unwrap();
        assert_eq!(again["message"], "PathGrid test complete. All PathGrid points valid.");
        assert_eq!(ed.can_undo()["undo"], 1);
        // One undo takes every grid back.
        assert_eq!(ed.undo()["done"], true);
        assert!(ed.queue.fields().is_empty(), "{:?}", ed.queue.fields());
        assert_eq!(ed.test_all_pathgrids()["changed"], 3);
        assert_eq!(ed.can_undo(), json!({"undo": 0, "redo": 1}));
    }

    #[test]
    fn the_winning_grid_and_the_patchs_own_are_the_ones_fixed() {
        // Mod.esp's grid for (1, 1) is valid and wins over the master's invalid one; the master's alone is not looked at.
        let good = grid((1, 1), "", &[[100, 100, 150], [200, 200, 150]], &ring(2));
        let mut ed = editor(vec![grid((1, 1), "", &[[100, 100, 5], [200, 200, -9]], &ring(2))], vec![good]);
        assert_eq!(ed.test_all_pathgrids()["changed"], 0);
        // A grid the patch already changed counts as the patch has it, and is named as the patch's.
        let pts: Vec<Value> = vec![json!([100, 100, 5]), json!([200, 200, 150])];
        ed.set_pathgrid("(1, 1)", &pts, &[json!([0, 1]), json!([1, 0])]).unwrap();
        let r = ed.test_all_pathgrids();
        assert_eq!((r["changed"].as_u64(), r["raised"].as_u64()), (Some(1), Some(1)), "{r}");
        assert_eq!(r["plugins"], json!([{"plugin": "Mod.esp", "grids": 1}]));
        // A grid the patch made.
        let made = ed.set_pathgrid("(2, 2)", &[json!([1, 1, -5]), json!([2, 2, 5])], &[json!([0, 1]), json!([1, 0])]).unwrap();
        assert_eq!(made["new"], true);
        let r = ed.test_all_pathgrids();
        assert_eq!(r["changed"], 2, "{r}");
        ed.fix_all_pathgrids().unwrap();
        assert_eq!(ed.pathgrid_view("(1, 1)")["points"], json!([[100, 100, 105], [200, 200, 150]]));
        assert_eq!(ed.test_all_pathgrids()["changed"], 0);
    }

    #[test]
    fn empty_and_huge_grids_only_warn() {
        let big: Vec<[i64; 3]> = (0..2001).map(|i| [i, 0, -5000]).collect();
        let mut ed = editor(vec![grid((1, 1), "", &[], &[]), grid((2, 2), "", &big, &ring(2001)), grid((0, 0), "Vault", &[[0, 0, -30]], &[])], Vec::new());
        let r = ed.test_all_pathgrids();
        assert_eq!((r["empty"].as_u64(), r["over2000"].as_u64(), r["changed"].as_u64()), (Some(1), Some(1), Some(1)), "{r}");
        assert_eq!(r["warnings"][0]["warning"], "PathGrid now EMPTY!!");
        assert_eq!(r["warnings"][1]["warning"], "PathGrid contains 2001 points!!");
        // The lone point of the unflooded interior, with no link: removed (a cell without water is only unconnected).
        ed.fix_all_pathgrids().unwrap();
        assert_eq!(ed.pathgrid_view("(2, 2)")["queued"], false);
        assert_eq!(ed.pathgrid_view("Vault")["points"], json!([]));
    }
}
