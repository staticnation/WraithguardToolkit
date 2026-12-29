//! Gardenfell's `world`: Robin Hjelte's, from `gardenfell-world` (viewer-shell/gardenfell,
//! vendored; carried patches 0006, 0007 and 0009), re-exported so viewcore's callers keep
//! their paths - with Wraithguard's [`World`] around his.
//!
//! The wrapper derefs to his `World`, so `w.cells`, `w.models` and the rest are his; what
//! it adds is what the Editor and the inspector read and his world does not keep: the game
//! settings, each actor's AI Hello, the path grids, where each plugin's LAND records sit,
//! the NPC assembly tables, which plugins are groundcover, and every live record per type
//! (`ordercore::records`), from one more pass over the plugins' records.
//!
//! The world is loaded with OpenMW's rule for an id defined as two kinds
//! (`LoadOpts::openmw_kinds`, patch 0007), and Greatness7's `tes3` crate types the records
//! (`gardenfell_g7`, through patch 0001's hook).

pub use gardenfell_world::world::*;

use std::collections::{HashMap, HashSet};
use std::ops::{Deref, DerefMut};
use std::path::{Path, PathBuf};

use crate::esp::{cstring, i32le, u32le, Records, Subs, Tag};
use crate::vfs::Vfs;

/// Gardenfell's world, and what Wraithguard keeps beside it.
#[derive(Default)]
pub struct World {
    pub base: gardenfell_world::world::World,
    /// Every live record per type (`ordercore::records`): an id defined as two types is
    /// both, as OpenMW keeps them. The Object Window's tabs read this.
    pub records: ordercore::records::Index,
    /// Every id-bearing record, by lowercased id: the plugins whose version is live and
    /// the tag each used, ordered so the **last** entry is what the id resolves to (for
    /// an object, the type OpenMW places, its winning plugin; else the last loaded).
    pub record_where: HashMap<String, Vec<(usize, Tag)>>,
    /// Numeric game settings, by lowercased name (the last plugin's).
    pub gmst: HashMap<String, f32>,
    /// The text game settings (STRV), lower-case names: `core.getGMST('sFatigue')`.
    pub gmst_text: HashMap<String, String>,
    /// Each NPC's and creature's AI Hello, by lowercased id.
    pub hello: HashMap<String, u8>,
    /// Wraithguard: an NPC's or creature's AI ratings from its AIDT, `[hello, fight, flee,
    /// alarm]` (0-100), for the Preview's AI (77_wg_ai.js: greeting distance, fleeing).
    pub ai_rates: HashMap<String, [u8; 4]>,
    /// Wraithguard: an NPC's or creature's own AI packages, in order, each `(kind, args)` with
    /// the args as MWScript's Ai* functions take them, the Reset flag last (`actor_packages`).
    pub ai_packages: HashMap<String, Vec<(String, String)>>,
    /// Sound records (SOUN) by lowercased id: the file and DATA's volume and ranges.
    pub sounds: HashMap<String, SoundDef>,
    /// A light's (LIGH SNAM) looped sound, by the light's lowercased id: the SOUN id.
    /// Each door record's name and its open and close sounds (`FNAM`, `SNAM`, `ANAM`; any may be empty), by lowercased id.
    pub doors: HashMap<String, DoorRecord>,
    /// Each misc item's name, by lowercased id: a lock's key is one.
    pub misc_names: HashMap<String, String>,
    pub light_sounds: HashMap<String, String>,
    /// A creature's own sound for each SNDG type (0 Left ... 7 Land, `anim::SOUND_GEN_NAMES`),
    /// by (the creature's lowercased id, type): the SOUN id (SNDG CNAM, DATA, SNAM).
    pub sound_gens: HashMap<(String, u8), String>,
    /// The creature whose SNDG records a creature uses (CREA CNAM), by lowercased id.
    pub sound_gen_of: HashMap<String, String>,
    /// A region's ambient sounds (REGN SNAM), by lowercased region id: (SOUN id, chance).
    pub region_sounds: HashMap<String, Vec<(String, u8)>>,
    /// Each region (REGN): its id as written, its name (FNAM) and map color (CNAM), by
    /// lowercased id - the cell map's regions.
    pub region_defs: HashMap<String, RegionDef>,
    /// The sound a script loops on its own object (`PlayLoopSound3D "id"`, or
    /// `PlayLoopSound3DVP "id", volume, pitch`), by lowercased script id: (SOUN id, volume).
    pub script_loops: HashMap<String, (String, f32)>,
    /// An object's script (SCRI), by the object's lowercased id: every type that can carry
    /// one (activators, doors, containers, lights, actors and items).
    pub object_scripts: HashMap<String, String>,
    /// Each script's source (SCPT SCTX), by lowercased id: (its id as written, its text) -
    /// for the scene's script interpreter (`ui/src/73_wg_scripts.js`).
    pub script_texts: HashMap<String, (String, String)>,
    /// The start scripts (SSCR): the global scripts the game runs from the start.
    pub start_scripts: Vec<String>,
    /// The start scripts by their record's id, in the order they were met (for the above).
    start_scripts_by: Vec<(String, String)>,
    /// The global variables (GLOB), by lowercased name: (name as written, `s`/`l`/`f`, value).
    pub globals: HashMap<String, (String, char, f32)>,
    /// What an NPC, creature or container carries (NPCO), by lowercased id: (item id
    /// lowercased, count; negative for an item that restocks) - the scripts' `GetItemCount`.
    pub inventories: HashMap<String, Vec<(String, i32)>>,
    /// An NPC's or creature's health, magicka and fatigue (NPDT), by lowercased id; an NPC
    /// whose stats the game works out (auto-calculated, the short NPDT) has none.
    pub actor_stats: HashMap<String, [i32; 10]>,
    /// What an NPC or creature fights with beyond `actor_stats` (NPDT; cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md), by lowercased id.
    pub actor_fight: HashMap<String, FightDef>,
    /// What an item weighs (the weight in its own data block: WPDT, AODT, CTDT, LHDT, MCDT,
    /// BKDT, ALDT, AADT, IRDT, LKDT, PBDT, RIDT), by lowercased id - an actor's burden
    /// (`scene_scripts`' `item_weights`; cs-ghidra/archive/r16.md 4).
    pub item_weights: HashMap<String, f32>,
    /// The creatures whose record has the Flies flag (CREA FLAG 0x20), lowercased
    /// (`scene_scripts`' `actor_flies`; the fight score's vertical term, cs-ghidra/archive/r16.md 1c).
    pub flyers: std::collections::HashSet<String>,
    /// The creatures whose record has the Biped or the Weapon and Shield flag (CREA FLAG 0x1, 0x4), lowercased (`scene_scripts`'
    /// `actor_bipeds`): they open swinging doors they walk into, as NPCs do (`WalkingVsActivator` 0x550df0,
    /// cs-ghidra/world_and_cells.md 8.3).
    pub bipeds: std::collections::HashSet<String>,
    /// The containers and creatures (`FLAG` 0x2) and NPCs (0x4) with the Respawns flag, by lowercased id (`scene_scripts`' `actor_respawns`).
    pub respawning: std::collections::HashSet<String>,
    /// The containers with the Organic flag (CONT `FLAG` 0x1), by lowercased id (`scene_scripts`' `actor_organic`): the Lock
    /// spell leaves them alone (cs-ghidra/archive/r69_open_rows.md).
    pub organic: std::collections::HashSet<String>,
    /// The path grids: exteriors by grid, rooms by `room_key`.
    pub pathgrids_ext: HashMap<(i32, i32), Pathgrid>,
    pub pathgrids_int: HashMap<String, Pathgrid>,
    /// Per exterior grid, every plugin's LAND record: (plugin, byte offset, length).
    pub land_edits: HashMap<(i32, i32), Vec<(usize, u64, u32)>>,
    /// The races, body parts, NPCs and worn items an NPC is assembled from.
    pub npc: crate::npc::NpcTables,
    /// Which plugins (load-order indices) are `groundcover=` ones.
    pub groundcover: HashSet<usize>,
}

impl Deref for World {
    type Target = gardenfell_world::world::World;
    fn deref(&self) -> &Self::Target {
        &self.base
    }
}

impl DerefMut for World {
    fn deref_mut(&mut self) -> &mut Self::Target {
        &mut self.base
    }
}

/// Every placed reference's scale as Morrowind.exe keeps it ([`crate::rawrec::game_scale`]:
/// two decimals, 0.5-2.0). Gardenfell's reader keeps the XSCL float as written; each plugin's
/// version in the history stays so, as the plugin has it.
fn game_scales(w: &mut gardenfell_world::world::World) {
    let cells = w.cells.values_mut().map(|c| &mut c.refs);
    let rooms = w.interiors.values_mut().map(|r| &mut r.refs);
    for refs in cells.chain(rooms) {
        for r in refs.values_mut() {
            r.scale = crate::rawrec::game_scale(r.scale);
        }
    }
}

impl World {
    /// Robin's `World::load_with` with OpenMW's kind rule and G7's reader, then
    /// Wraithguard's pass over the same plugins.
    pub fn load_with(paths: &[PathBuf], vfs: &Vfs, want_land: bool, opts: &LoadOpts) -> World {
        crate::init(); // already done at startup in the apps; tests start here
        /* `geometry: false`: nothing in Wraithguard reads the world's collision geometry
           (`World::geom` is for Gardenfell's grass, which Wraithguard does not grow; the
           collision overlay and the meshes read their files themselves), and reading it
           was 39-43 s of every connect on a big setup. */
        let opts = LoadOpts { openmw_kinds: true, geometry: false, ..opts.clone() };
        let mut base = gardenfell_world::world::World::load_with(paths, vfs, want_land, &opts);
        game_scales(&mut base);
        let mut w = World { base, ..Default::default() };
        w.add_extras(paths);
        w
    }

    /// The records' extras, every plugin read once more (in parallel), then merged in
    /// load order: the later plugin wins.
    fn add_extras(&mut self, paths: &[PathBuf]) {
        let per: Vec<Extras> = crate::pool::par_map(paths, |_, p| std::fs::read(p).map(|b| extras_of(&b)).unwrap_or_default());
        self.records = ordercore::records::Index::build(per.iter().map(|e| e.ids.iter().cloned()));
        for (pi, e) in per.into_iter().enumerate() {
            self.npc.merge(e.npc);
            for (k, v) in e.gmst {
                self.gmst.insert(k, v);
            }
            for (k, v) in e.gmst_text {
                self.gmst_text.insert(k, v);
            }
            for (k, v) in e.hello {
                self.hello.insert(k, v);
            }
            for (k, v) in e.ai_rates {
                self.ai_rates.insert(k, v);
            }
            for (k, v) in e.ai_packages {
                self.ai_packages.insert(k, v);
            }
            // The later plugin wins; a deleting one takes the record away.
            for (k, v) in e.sounds {
                match v {
                    Some(d) => self.sounds.insert(k, d),
                    None => self.sounds.remove(&k),
                };
            }
            for (k, v) in e.doors {
                match v {
                    Some(d) => self.doors.insert(k, d),
                    None => self.doors.remove(&k),
                };
            }
            for (k, v) in e.misc_names {
                match v {
                    Some(d) => self.misc_names.insert(k, d),
                    None => self.misc_names.remove(&k),
                };
            }
            for (k, v) in e.light_sounds {
                match v {
                    Some(d) => self.light_sounds.insert(k, d),
                    None => self.light_sounds.remove(&k),
                };
            }
            for (k, v) in e.sound_gens {
                match v {
                    Some(d) => self.sound_gens.insert(k, d),
                    None => self.sound_gens.remove(&k),
                };
            }
            for (k, v) in e.sound_gen_of {
                match v {
                    Some(d) => self.sound_gen_of.insert(k, d),
                    None => self.sound_gen_of.remove(&k),
                };
            }
            for (k, v) in e.region_sounds {
                match v {
                    Some(d) => self.region_sounds.insert(k, d),
                    None => self.region_sounds.remove(&k),
                };
            }
            for (k, v) in e.region_defs {
                match v {
                    Some(d) => self.region_defs.insert(k, d),
                    None => self.region_defs.remove(&k),
                };
            }
            for (k, v) in e.script_loops {
                match v {
                    Some(d) => self.script_loops.insert(k, d),
                    None => self.script_loops.remove(&k),
                };
            }
            for (k, v) in e.inventories {
                match v {
                    Some(d) => self.inventories.insert(k, d),
                    None => self.inventories.remove(&k),
                };
            }
            for (k, v) in e.actor_stats {
                match v {
                    Some(d) => self.actor_stats.insert(k, d),
                    None => self.actor_stats.remove(&k),
                };
            }
            for (k, v) in e.actor_fight {
                match v {
                    Some(d) => self.actor_fight.insert(k, d),
                    None => self.actor_fight.remove(&k),
                };
            }
            for (k, v) in e.item_weights {
                match v {
                    Some(d) => self.item_weights.insert(k, d),
                    None => self.item_weights.remove(&k),
                };
            }
            for (k, v) in e.respawning {
                if v {
                    self.respawning.insert(k);
                } else {
                    self.respawning.remove(&k);
                }
            }
            for (k, v) in e.flyers {
                if v {
                    self.flyers.insert(k);
                } else {
                    self.flyers.remove(&k);
                }
            }
            for (k, v) in e.bipeds {
                if v {
                    self.bipeds.insert(k);
                } else {
                    self.bipeds.remove(&k);
                }
            }
            for (k, v) in e.organic {
                if v {
                    self.organic.insert(k);
                } else {
                    self.organic.remove(&k);
                }
            }
            for (k, v) in e.object_scripts {
                match v {
                    Some(d) => self.object_scripts.insert(k, d),
                    None => self.object_scripts.remove(&k),
                };
            }
            for (k, v) in e.script_texts {
                match v {
                    Some(d) => self.script_texts.insert(k, d),
                    None => self.script_texts.remove(&k),
                };
            }
            // A start script is keyed by its record's id (DATA); the later plugin replaces it.
            for (k, v) in e.start_scripts {
                self.start_scripts_by.retain(|(id, _)| *id != k);
                if let Some(script) = v {
                    self.start_scripts_by.push((k, script));
                }
                self.start_scripts = self.start_scripts_by.iter().map(|(_, s)| s.clone()).collect();
            }
            for (k, v) in e.globals {
                match v {
                    Some(d) => self.globals.insert(k, d),
                    None => self.globals.remove(&k),
                };
            }
            for mut p in e.pathgrids {
                p.plugin = pi as i32;
                if p.grid == (0, 0) && !p.cell.is_empty() {
                    self.pathgrids_int.insert(room_key(&p.cell), p.clone());
                }
                self.pathgrids_ext.insert(p.grid, p);
            }
            for (g, at, len) in e.land_at {
                self.land_edits.entry(g).or_default().push((pi, at, len));
            }
        }
        self.work_out_auto_npcs();
        for (tag, id, v) in self.records.iter() {
            self.record_where.entry(id.to_string()).or_default().extend(v.plugins.iter().map(|&p| (p, *tag)));
        }
        for (id, defs) in self.record_where.iter_mut() {
            let wins = self.records.placed_type(id);
            // The placed type last; otherwise load order, then the tag, for a stable order.
            defs.sort_by_key(|(p, t)| (wins == Some(*t), *p, ordercore::records::placed_rank(t)));
        }
    }
}

impl World {
    /// The auto-calculated NPCs' numbers (the short NPDT stores none), worked out from race,
    /// sex, class and level once every record is in (`ordercore::autocalc`, the Editor's too),
    /// and put where a full NPDT's go: `npc.skills` (the auto-equip pass), `actor_stats` and
    /// `actor_fight` (the fight, the AI, the scripts). One without its race or class record
    /// keeps none.
    fn work_out_auto_npcs(&mut self) {
        use ordercore::autocalc;
        let mut skills = autocalc::default_skills();
        for (i, s) in &self.npc.skill_defs {
            if let Some(out) = skills.get_mut(*i) {
                *out = *s;
            }
        }
        let magicka = self.gmst.get("fnpcbasemagickamult").copied().unwrap_or(2.0) as f64;
        let auto: Vec<(String, autocalc::Sheet, i32)> = self
            .npc
            .npcs
            .iter()
            .filter(|(_, n)| n.skills.is_none())
            .filter_map(|(k, n)| {
                let race = self.npc.races.get(&n.race.to_ascii_lowercase())?;
                let class = self.npc.classes.get(&n.class.to_ascii_lowercase())?;
                let race = autocalc::Race {
                    attributes: std::array::from_fn(|i| race.attributes[i][usize::from(n.female)] as f64),
                    bonuses: race.bonuses.iter().map(|&(s, b)| (s as usize, b as f64)).collect(),
                };
                Some((k.clone(), autocalc::sheet(&race, class, n.level as i64, &skills, magicka), n.level))
            })
            .collect();
        // The spells the game picks for each, which take the place of its record's.
        let rules = autocalc::SpellRules::read(|k| self.gmst.get(k).map(|v| f64::from(*v)));
        let t = &self.npc;
        let listed: Vec<(&String, &crate::npc::SpellDef)> = t.spell_order.iter().filter_map(|k| t.spells.get(k).map(|d| (k, d))).filter(|(_, d)| d.kind == 0 && d.flags & 1 != 0).collect();
        let list: Vec<autocalc::Spell> = listed.iter().map(|(_, d)| autocalc::Spell { kind: d.kind, cost: d.cost, flags: d.flags, effects: &d.effects }).collect();
        let school = |id: i32| t.mgef.get(&id).and_then(|m| usize::try_from(m.school).ok().map(|s| (s, f64::from(m.base_cost))));
        let known: Vec<Vec<String>> = auto
            .iter()
            .map(|(k, s, _)| {
                let race = t.npcs.get(k).and_then(|n| t.races.get(&n.race.to_ascii_lowercase()));
                let has = |at: usize| race.is_some_and(|r| r.spells.iter().any(|x| x.eq_ignore_ascii_case(listed[at].0)));
                autocalc::spells(s, &list, school, has, &rules).into_iter().map(|at| listed[at].0.clone()).collect()
            })
            .collect();
        for ((k, s, level), spells) in auto.into_iter().zip(known) {
            if let Some(n) = self.npc.npcs.get_mut(&k) {
                n.skills = Some(s.skills);
                n.spells = spells;
            }
            let attrs = s.attributes.map(i32::from);
            // As `actor_stats` takes a full NPDT: the best of the weapon skills and hand-to-hand.
            let attack = [5usize, 4, 6, 7, 22, 23, 26].iter().map(|&i| i32::from(s.skills[i])).max().unwrap_or(0);
            self.actor_stats.insert(k.clone(), [s.health, s.magicka, s.fatigue, level, attrs[0], attrs[3], attack, 0, attrs[4], i32::from(s.skills[8])]);
            self.actor_fight.insert(k, FightDef { attrs, skills: Some(s.skills), kind: -1, ..Default::default() });
        }
    }
}

/// What one plugin adds beside Robin's world.
#[derive(Default)]
struct Extras {
    ids: Vec<ordercore::records::Entry>,
    npc: crate::npc::NpcRaw,
    gmst: Vec<(String, f32)>,
    gmst_text: Vec<(String, String)>,
    hello: Vec<(String, u8)>,
    ai_rates: Vec<(String, [u8; 4])>,
    ai_packages: Vec<(String, Vec<(String, String)>)>,
    sounds: Vec<(String, Option<SoundDef>)>,
    doors: Vec<(String, Option<DoorRecord>)>,
    misc_names: Vec<(String, Option<String>)>,
    light_sounds: Vec<(String, Option<String>)>,
    region_sounds: Vec<(String, Option<Vec<(String, u8)>>)>,
    sound_gens: Vec<((String, u8), Option<String>)>,
    sound_gen_of: Vec<(String, Option<String>)>,
    region_defs: Vec<(String, Option<RegionDef>)>,
    script_loops: Vec<(String, Option<(String, f32)>)>,
    object_scripts: Vec<(String, Option<String>)>,
    script_texts: Vec<(String, Option<(String, String)>)>,
    start_scripts: Vec<(String, Option<String>)>,
    globals: Vec<(String, Option<(String, char, f32)>)>,
    inventories: Vec<(String, Option<Vec<(String, i32)>>)>,
    actor_stats: Vec<(String, Option<[i32; 10]>)>,
    actor_fight: Vec<(String, Option<FightDef>)>,
    item_weights: Vec<(String, Option<f32>)>,
    flyers: Vec<(String, bool)>,
    bipeds: Vec<(String, bool)>,
    respawning: Vec<(String, bool)>,
    organic: Vec<(String, bool)>,
    pathgrids: Vec<Pathgrid>,
    land_at: Vec<((i32, i32), u64, u32)>,
}

/// The record types an object of which may carry a script.
const SCRIPTED: [&[u8; 4]; 17] = [b"ACTI", b"DOOR", b"CONT", b"LIGH", b"NPC_", b"CREA", b"MISC", b"WEAP", b"ARMO", b"CLOT", b"BOOK", b"ALCH", b"APPA", b"INGR", b"LOCK", b"PROB", b"REPA"];

fn extras_of(buf: &[u8]) -> Extras {
    let mut e = Extras::default();
    let mut recs = Records::new(buf);
    while let Some(rec) = recs.next_filtered(&|_| true) {
        if rec.tag != *b"TES3" {
            if let Some(id) = crate::objects::record_id(rec.tag, rec.body) {
                let deleted = Subs::new(rec.body).any(|s| &s.tag == b"DELE");
                e.ids.push(ordercore::records::Entry { tag: rec.tag, id, deleted });
            }
        }
        crate::npc::collect(&mut e.npc, rec.tag, rec.body);
        // Every type that can carry a script (SCRI).
        if SCRIPTED.contains(&&rec.tag) {
            if let Some(x) = object_script(rec.body) {
                e.object_scripts.push(x);
            }
        }
        if let Some(x) = item_weight(rec.tag, rec.body) {
            e.item_weights.push(x);
        }
        match &rec.tag {
            b"LAND" => {
                let at = rec.body.as_ptr() as usize - buf.as_ptr() as usize - 16;
                for s in Subs::new(rec.body) {
                    if &s.tag == b"INTV" && s.data.len() >= 8 {
                        e.land_at.push(((i32le(s.data, 0), i32le(s.data, 4)), at as u64, (16 + rec.body.len()) as u32));
                        break;
                    }
                }
            }
            b"PGRD" => {
                if let Some(p) = decode_pgrd(rec.body, -1) {
                    e.pathgrids.push(p);
                }
            }
            b"GMST" => {
                if let Some(g) = gmst_text(rec.body) {
                    e.gmst_text.push(g);
                }
                if let Some(g) = gmst_number(rec.body) {
                    e.gmst.push(g);
                }
            }
            b"NPC_" | b"CREA" => {
                if rec.tag == *b"CREA" {
                    if let Some(x) = sound_gen_of(rec.body) {
                        e.sound_gen_of.push(x);
                    }
                    if let Some(x) = creature_flies(rec.body) {
                        e.flyers.push(x);
                    }
                    if let Some(x) = flagged(rec.body, 0x1 | 0x4) {
                        e.bipeds.push(x);
                    }
                }
                // The Respawns flag: bit 0x2 of a creature's FLAG, 0x4 of an NPC's (0x2 is Essential there).
                if let Some(x) = flagged(rec.body, if rec.tag == *b"CREA" { 0x2 } else { 0x4 }) {
                    e.respawning.push(x);
                }
                if let Some((id, r)) = actor_ai(rec.body) {
                    e.hello.push((id.clone(), r[0]));
                    e.ai_rates.push((id, r));
                }
                if let Some(x) = ai_packages(rec.body) {
                    e.ai_packages.push(x);
                }
                if let Some(x) = carried(rec.body) {
                    e.inventories.push(x);
                }
                if let Some(x) = actor_stats(rec.tag, rec.body) {
                    e.actor_stats.push(x);
                }
                if let Some(x) = actor_fight(rec.tag, rec.body) {
                    e.actor_fight.push(x);
                }
            }
            b"CONT" => {
                if let Some(x) = flagged(rec.body, 0x2) {
                    e.respawning.push(x);
                }
                if let Some(x) = flagged(rec.body, 0x1) {
                    e.organic.push(x);
                }
                if let Some(x) = carried(rec.body) {
                    e.inventories.push(x);
                }
            }
            b"SOUN" => {
                if let Some(x) = sound_def(rec.body) {
                    e.sounds.push(x);
                }
            }
            b"SNDG" => {
                if let Some(x) = sound_gen(rec.body) {
                    e.sound_gens.push(x);
                }
            }
            b"DOOR" => {
                if let Some(x) = door_record(rec.body) {
                    e.doors.push(x);
                }
            }
            b"MISC" => {
                if let Some(x) = misc_name(rec.body) {
                    e.misc_names.push(x);
                }
            }
            b"LIGH" => {
                if let Some(x) = light_sound(rec.body) {
                    e.light_sounds.push(x);
                }
            }
            b"REGN" => {
                if let Some(x) = region_sounds(rec.body) {
                    e.region_sounds.push(x);
                }
                if let Some(x) = region_def(rec.body) {
                    e.region_defs.push(x);
                }
            }
            b"SCPT" => {
                if let Some(x) = script_loop(rec.body) {
                    e.script_loops.push(x);
                }
                if let Some(x) = script_text(rec.body) {
                    e.script_texts.push(x);
                }
            }
            b"SSCR" => {
                if let Some(x) = start_script(rec.body) {
                    e.start_scripts.push(x);
                }
            }
            b"GLOB" => {
                if let Some(x) = global_var(rec.body) {
                    e.globals.push(x);
                }
            }
            _ => {}
        }
    }
    e
}

/// The plugins an openmw.cfg (and the cfgs it chains) loads on `groundcover=` lines, in
/// order: Robin's chain reader's answer.
pub fn read_groundcover(cfg: &Path) -> Vec<String> {
    gardenfell_bytes::openmwcfg::read(cfg).groundcover.into_iter().filter(|n| is_plugin_name(n)).collect()
}

/// Wraithguard: a path grid (PGRD) - its points, in the cell's own space for an exterior
/// (the game adds the cell's corner) and the world's for a room, and the edges between.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Pathgrid {
    pub grid: (i32, i32),
    pub cell: String,
    pub points: Vec<[i32; 3]>,
    pub edges: Vec<(u32, u32)>,
    pub plugin: i32,
}

/// A PGRD record's body.
pub fn decode_pgrd(body: &[u8], plugin_idx: i32) -> Option<Pathgrid> {
    let mut p = Pathgrid { plugin: plugin_idx, ..Default::default() };
    let mut conns: Vec<u8> = Vec::new();
    let mut targets: Vec<u32> = Vec::new();
    let mut deleted = false;
    for s in Subs::new(body) {
        match &s.tag {
            b"DATA" if s.data.len() >= 8 => p.grid = (i32le(s.data, 0), i32le(s.data, 4)),
            b"NAME" => p.cell = cstring(s.data),
            b"DELE" => deleted = true,
            b"PGRP" => {
                for c in s.data.chunks_exact(16) {
                    p.points.push([i32le(c, 0), i32le(c, 4), i32le(c, 8)]);
                    conns.push(c[13]);
                }
            }
            b"PGRC" => {
                for c in s.data.chunks_exact(4) {
                    targets.push(u32le(c, 0));
                }
            }
            _ => {}
        }
    }
    if deleted {
        return None;
    }
    let mut at = 0usize;
    let mut seen: std::collections::HashSet<(u32, u32)> = std::collections::HashSet::new();
    for (i, n) in conns.iter().enumerate() {
        for _ in 0..*n {
            // Each connection is listed from both ends; kept once, low index first.
            if let Some(&t) = targets.get(at) {
                let i = i as u32;
                if (t as usize) < p.points.len() && t != i {
                    let e = (i.min(t), i.max(t));
                    if seen.insert(e) {
                        p.edges.push(e);
                    }
                }
            }
            at += 1;
        }
    }
    Some(p)
}

/// A Sound record: its file (relative to `Sound/`) and DATA's volume (0-255) and its
/// minimum and maximum ranges (0-255, scaled by the `fAudio*` settings as OpenMW does).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct SoundDef {
    pub file: String,
    pub volume: u8,
    pub min: u8,
    pub max: u8,
}

fn deleted_of(body: &[u8]) -> bool {
    Subs::new(body).any(|s| &s.tag == b"DELE")
}

/// A SOUN record's id and what it is (`None` when it is deleted).
fn sound_def(body: &[u8]) -> Option<(String, Option<SoundDef>)> {
    let mut id = String::new();
    let mut d = SoundDef::default();
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => id = cstring(s.data),
            b"FNAM" => d.file = cstring(s.data),
            b"DATA" if s.data.len() >= 3 => (d.volume, d.min, d.max) = (s.data[0], s.data[1], s.data[2]),
            _ => {}
        }
    }
    if id.is_empty() {
        return None;
    }
    Some((id.to_ascii_lowercase(), (!deleted_of(body)).then_some(d)))
}

/// A LIGH record's id and the Sound it loops (`None`: deleted, or no sound).
fn light_sound(body: &[u8]) -> Option<(String, Option<String>)> {
    let mut id = String::new();
    let mut snd = String::new();
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => id = cstring(s.data),
            b"SNAM" => snd = cstring(s.data),
            _ => {}
        }
    }
    if id.is_empty() {
        return None;
    }
    Some((id.to_ascii_lowercase(), (!deleted_of(body) && !snd.is_empty()).then(|| snd.to_ascii_lowercase())))
}

/// What Play reads of a DOOR record.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct DoorRecord {
    pub name: String,
    pub open: String,
    pub close: String,
}

/// A DOOR record's name and its opening (`SNAM`) and closing (`ANAM`) sounds; a deleting one: the id with none.
fn door_record(body: &[u8]) -> Option<(String, Option<DoorRecord>)> {
    let mut id = String::new();
    let mut d = DoorRecord::default();
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => id = cstring(s.data),
            b"FNAM" => d.name = cstring(s.data),
            b"SNAM" => d.open = cstring(s.data),
            b"ANAM" => d.close = cstring(s.data),
            _ => {}
        }
    }
    (!id.is_empty()).then(|| (id.to_ascii_lowercase(), (!deleted_of(body)).then_some(d)))
}

/// A MISC record's name (`FNAM`).
fn misc_name(body: &[u8]) -> Option<(String, Option<String>)> {
    let (mut id, mut name) = (String::new(), String::new());
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => id = cstring(s.data),
            b"FNAM" => name = cstring(s.data),
            _ => {}
        }
    }
    (!id.is_empty()).then(|| (id.to_ascii_lowercase(), (!deleted_of(body) && !name.is_empty()).then_some(name)))
}

/// A SNDG record: the creature it is for (CNAM), its type (DATA) and sound (SNAM), keyed so;
/// one with no creature, the default of its type, under "". `None` for no type in range.
/// Deleted: the key with no sound.
fn sound_gen(body: &[u8]) -> Option<((String, u8), Option<String>)> {
    let (mut creature, mut snd, mut ty) = (String::new(), String::new(), None);
    for s in Subs::new(body) {
        match &s.tag {
            b"CNAM" => creature = cstring(s.data),
            b"SNAM" => snd = cstring(s.data),
            b"DATA" if s.data.len() >= 4 => ty = Some(u32::from_le_bytes([s.data[0], s.data[1], s.data[2], s.data[3]])),
            _ => {}
        }
    }
    let ty = u8::try_from(ty?).ok().filter(|t| *t < 8)?;
    Some(((creature.to_ascii_lowercase(), ty), (!deleted_of(body) && !snd.is_empty()).then(|| snd.to_ascii_lowercase())))
}

/// A CREA record's id and the creature whose sounds it uses (CNAM).
fn sound_gen_of(body: &[u8]) -> Option<(String, Option<String>)> {
    let (mut id, mut other) = (String::new(), String::new());
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => id = cstring(s.data),
            b"CNAM" => other = cstring(s.data),
            _ => {}
        }
    }
    if id.is_empty() {
        return None;
    }
    Some((id.to_ascii_lowercase(), (!deleted_of(body) && !other.is_empty()).then(|| other.to_ascii_lowercase())))
}

impl World {
    /// The eight sounds (SOUN ids, "" for none) a creature plays for each SNDG type: its own
    /// records, else those of the creature its CREA names (CNAM), one step as the game takes it,
    /// else the default of the type (the record with no creature; cs-ghidra/archive/r58_open.md 27).
    pub fn creature_sound_gens(&self, creature: &str) -> [String; 8] {
        let id = creature.to_ascii_lowercase();
        let from = self.sound_gen_of.get(&id).cloned().unwrap_or_else(|| id.clone());
        std::array::from_fn(|t| {
            let t = t as u8;
            self.sound_gens
                .get(&(id.clone(), t))
                .or_else(|| self.sound_gens.get(&(from.clone(), t)))
                .or_else(|| self.sound_gens.get(&(String::new(), t)))
                .cloned()
                .unwrap_or_default()
        })
    }
}

/// A region as the cell map shows it.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct RegionDef {
    pub id: String,
    pub name: String,
    pub color: [u8; 3],
    /// WEAT: the weather chances as written, one byte each in the game's order (Clear,
    /// Cloudy, Foggy, Overcast, Rain, Thunder, Ash, Blight, then Snow and Blizzard where the
    /// record has ten); the game reads them as signed bytes (cs-ghidra/archive/r43_sky.md 1).
    pub weather: Vec<u8>,
}

/// A REGN record's id, name and map color (`None` when it is deleted).
fn region_def(body: &[u8]) -> Option<(String, Option<RegionDef>)> {
    let mut d = RegionDef::default();
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => d.id = cstring(s.data),
            b"FNAM" => d.name = cstring(s.data),
            b"CNAM" if s.data.len() >= 3 => d.color = [s.data[0], s.data[1], s.data[2]],
            b"WEAT" => d.weather = s.data.iter().take(10).copied().collect(),
            _ => {}
        }
    }
    if d.id.is_empty() {
        return None;
    }
    Some((d.id.to_ascii_lowercase(), (!deleted_of(body)).then_some(d)))
}

/// A REGN record's id and its ambient sounds: SNAM is 32 bytes of name and a chance (0-100).
fn region_sounds(body: &[u8]) -> Option<(String, Option<Vec<(String, u8)>>)> {
    let mut id = String::new();
    let mut list = Vec::new();
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => id = cstring(s.data),
            b"SNAM" if s.data.len() >= 33 => {
                let n = cstring(&s.data[..32]);
                if !n.is_empty() {
                    list.push((n.to_ascii_lowercase(), s.data[32]));
                }
            }
            _ => {}
        }
    }
    if id.is_empty() {
        return None;
    }
    Some((id.to_ascii_lowercase(), (!deleted_of(body)).then_some(list)))
}

/// A SCPT record's id and the sound it loops on its own object (`None`: deleted, or none).
fn script_loop(body: &[u8]) -> Option<(String, Option<(String, f32)>)> {
    let mut id = String::new();
    let mut text = String::new();
    for s in Subs::new(body) {
        match &s.tag {
            b"SCHD" if s.data.len() >= 32 => id = cstring(&s.data[..32]),
            b"SCTX" => text = String::from_utf8_lossy(s.data).into_owned(),
            _ => {}
        }
    }
    if id.is_empty() {
        return None;
    }
    let found = if deleted_of(body) { None } else { loop_in_script(&text) };
    Some((id.to_ascii_lowercase(), found))
}

/// The first `PlayLoopSound3D` (or `...VP`) a script's text calls on its own object: not
/// on a line that names another (`x->PlayLoopSound3D`), not in a `;` comment. The id quoted
/// or bare; VP's volume when it is a number (else 1).
pub fn loop_in_script(text: &str) -> Option<(String, f32)> {
    for raw in text.lines() {
        let line = raw.split(';').next().unwrap_or("");
        let low = line.to_ascii_lowercase();
        let Some(at) = low.find("playloopsound3d") else { continue };
        if low[..at].contains("->") {
            continue;
        }
        let mut rest = &line[at + "playloopsound3d".len()..];
        let vp = rest.len() >= 2 && rest[..2].eq_ignore_ascii_case("vp");
        if vp {
            rest = &rest[2..];
        }
        if !rest.starts_with(|c: char| c.is_whitespace() || c == ',' || c == '"') {
            continue;
        }
        let rest = rest.trim_start_matches(|c: char| c.is_whitespace() || c == ',');
        let (sound, after) = if let Some(q) = rest.strip_prefix('"') {
            let end = q.find('"')?;
            (&q[..end], &q[end + 1..])
        } else {
            let end = rest.find(|c: char| c.is_whitespace() || c == ',').unwrap_or(rest.len());
            (&rest[..end], &rest[end..])
        };
        if sound.is_empty() {
            continue;
        }
        let vol = if vp {
            after
                .split(|c: char| c.is_whitespace() || c == ',')
                .find(|t| !t.is_empty())
                .and_then(|t| t.parse::<f32>().ok())
                .unwrap_or(1.0)
        } else {
            1.0
        };
        return Some((sound.to_ascii_lowercase(), vol));
    }
    None
}

/// A SCPT record's id and its source (`None`: deleted).
fn script_text(body: &[u8]) -> Option<(String, Option<(String, String)>)> {
    let mut id = String::new();
    let mut text = String::new();
    for s in Subs::new(body) {
        match &s.tag {
            b"SCHD" if s.data.len() >= 32 => id = cstring(&s.data[..32]),
            b"SCTX" => text = String::from_utf8_lossy(s.data).into_owned(),
            _ => {}
        }
    }
    if id.is_empty() {
        return None;
    }
    Some((id.to_ascii_lowercase(), (!deleted_of(body)).then(|| (id.clone(), text))))
}

/// A start script record (SSCR): its id (DATA) and the script it starts (NAME).
fn start_script(body: &[u8]) -> Option<(String, Option<String>)> {
    let (mut key, mut name) = (String::new(), String::new());
    for s in Subs::new(body) {
        match &s.tag {
            b"DATA" => key = cstring(s.data),
            b"NAME" => name = cstring(s.data),
            _ => {}
        }
    }
    if key.is_empty() && name.is_empty() {
        return None;
    }
    let key = if key.is_empty() { name.to_ascii_lowercase() } else { key.to_ascii_lowercase() };
    Some((key, (!deleted_of(body) && !name.is_empty()).then_some(name)))
}

/// A global variable (GLOB): its name, its type (`s`hort, `l`ong, `f`loat) and value.
fn global_var(body: &[u8]) -> Option<(String, Option<(String, char, f32)>)> {
    let (mut name, mut kind, mut value) = (String::new(), 'f', 0.0f32);
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => name = cstring(s.data),
            b"FNAM" if !s.data.is_empty() => kind = (s.data[0] as char).to_ascii_lowercase(),
            b"FLTV" if s.data.len() >= 4 => value = f32::from_le_bytes([s.data[0], s.data[1], s.data[2], s.data[3]]),
            _ => {}
        }
    }
    if name.is_empty() {
        return None;
    }
    Some((name.to_ascii_lowercase(), (!deleted_of(body)).then(|| (name.clone(), kind, value))))
}

/// An object's id and its script (`None`: deleted, or no script).
fn object_script(body: &[u8]) -> Option<(String, Option<String>)> {
    let mut id = String::new();
    let mut scri = String::new();
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => id = cstring(s.data),
            b"SCRI" => scri = cstring(s.data),
            _ => {}
        }
    }
    if id.is_empty() {
        return None;
    }
    Some((id.to_ascii_lowercase(), (!deleted_of(body) && !scri.is_empty()).then(|| scri.to_ascii_lowercase())))
}

/// What a record carries (NPCO: a count, then a 32-byte item id), by its lowercased id;
/// `None` for a deleted record.
fn carried(body: &[u8]) -> Option<(String, Option<Vec<(String, i32)>>)> {
    let mut id = String::new();
    let mut items = Vec::new();
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => id = cstring(s.data),
            b"NPCO" if s.data.len() >= 36 => items.push((cstring(&s.data[4..36]).to_ascii_lowercase(), i32le(s.data, 0))),
            _ => {}
        }
    }
    if id.is_empty() {
        return None;
    }
    Some((id.to_ascii_lowercase(), (!deleted_of(body)).then_some(items)))
}

/// An item's weight: the f32 in its data block (WEAP WPDT, ARMO AODT and CLOT CTDT after the
/// type, LIGH LHDT, MISC MCDT, BOOK BKDT, ALCH ALDT, APPA AADT after type and quality, INGR
/// IRDT, LOCK LKDT, PROB PBDT, REPA RIDT). `None` for any other record and for one with no
/// name; a deleted record takes its weight away (`Some(None)`).
fn item_weight(tag: [u8; 4], body: &[u8]) -> Option<(String, Option<f32>)> {
    let (data, at): (&[u8; 4], usize) = match &tag {
        b"WEAP" => (b"WPDT", 0),
        b"ARMO" => (b"AODT", 4),
        b"CLOT" => (b"CTDT", 4),
        b"LIGH" => (b"LHDT", 0),
        b"MISC" => (b"MCDT", 0),
        b"BOOK" => (b"BKDT", 0),
        b"ALCH" => (b"ALDT", 0),
        b"APPA" => (b"AADT", 8),
        b"INGR" => (b"IRDT", 0),
        b"LOCK" => (b"LKDT", 0),
        b"PROB" => (b"PBDT", 0),
        b"REPA" => (b"RIDT", 0),
        _ => return None,
    };
    let mut id = String::new();
    let mut w = None;
    for s in Subs::new(body) {
        if &s.tag == b"NAME" {
            id = cstring(s.data);
        } else if &s.tag == data && s.data.len() >= at + 4 {
            let b = &s.data[at..at + 4];
            w = Some(f32::from_le_bytes([b[0], b[1], b[2], b[3]]));
        }
    }
    if id.is_empty() {
        return None;
    }
    let deleted = deleted_of(body);
    Some((id.to_ascii_lowercase(), if deleted { None } else { w.filter(|x| x.is_finite() && *x >= 0.0) }))
}

/// Whether a creature's record has the Flies flag (FLAG 0x20): its lowercased id and the answer;
/// `None` for one with no name.
fn creature_flies(body: &[u8]) -> Option<(String, bool)> {
    flagged(body, 0x20)
}

/// A record's id and whether `bit` of its `FLAG` is set (never for a deleted one).
fn flagged(body: &[u8], bit: u32) -> Option<(String, bool)> {
    let mut id = String::new();
    let mut flag = 0u32;
    for s in Subs::new(body) {
        if &s.tag == b"NAME" {
            id = cstring(s.data);
        } else if &s.tag == b"FLAG" && s.data.len() >= 4 {
            flag = i32le(s.data, 0) as u32;
        }
    }
    if id.is_empty() {
        return None;
    }
    Some((id.to_ascii_lowercase(), flag & bit != 0 && !deleted_of(body)))
}

/// An NPC's or creature's fighting numbers from its NPDT: `[health, magicka, fatigue,
/// level, strength, agility, attack, most damage, speed, athletics]` - the last two for how
/// fast it walks and runs (a creature has no Athletics: -1). An NPC's long form (52 bytes: level, 8
/// attributes, 27 skills, a byte, then the three as u16): its attack the best of its weapon
/// and hand-to-hand skills, its damage what its strength gives a blow (0: worked out by the
/// page). A creature's (type, level, 8 attributes as i32, the three, soul, combat, magic,
/// stealth, then three attacks' least and most): its combat skill and its strongest attack.
/// An auto-calculated NPC has none.
fn actor_stats(tag: [u8; 4], body: &[u8]) -> Option<(String, Option<[i32; 10]>)> {
    let mut id = String::new();
    let mut st = None;
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => id = cstring(s.data),
            b"NPDT" if &tag == b"NPC_" && s.data.len() >= 52 => {
                let u = |o: usize| u16::from_le_bytes([s.data[o], s.data[o + 1]]) as i32;
                let d = s.data;
                // Long blade, blunt, axe, spear, short blade, marksman, hand-to-hand.
                let attack = [5usize, 4, 6, 7, 22, 23, 26].iter().map(|k| d[10 + k] as i32).max().unwrap_or(0);
                // Speed is the fifth attribute; Athletics the ninth skill.
                st = Some([u(38), u(40), u(42), u(0), d[2] as i32, d[5] as i32, attack, 0, d[6] as i32, d[18] as i32]);
            }
            b"NPDT" if &tag == b"CREA" && s.data.len() >= 52 => {
                let d = s.data;
                let most = if d.len() >= 92 { [72usize, 80, 88].iter().map(|o| i32le(d, *o)).max().unwrap_or(0) } else { 0 };
                let combat = if d.len() >= 60 { i32le(d, 56) } else { 0 };
                st = Some([i32le(d, 40), i32le(d, 44), i32le(d, 48), i32le(d, 4), i32le(d, 8), i32le(d, 20), combat, most, i32le(d, 24), -1]);
            }
            _ => {}
        }
    }
    if id.is_empty() || deleted_of(body) {
        return (!id.is_empty()).then(|| (id.to_ascii_lowercase(), None));
    }
    st.map(|v| (id.to_ascii_lowercase(), Some(v)))
}

/// What an NPC or creature fights with (cs-ghidra/archive/r10.md, cs-ghidra/archive/r38.md): its eight attributes (Strength, Intelligence,
/// Willpower, Agility, Speed, Endurance, Personality, Luck), an NPC's 27 skills, a creature's combat skill, its three
/// attacks (least, most) and whether it uses weapons and a shield (FLAG 0x4).
#[derive(Clone, Debug, Default, PartialEq)]
pub struct FightDef {
    pub creature: bool,
    pub attrs: [i32; 8],
    pub skills: Option<[u8; 27]>,
    pub combat: i32,
    pub attacks: [[i32; 2]; 3],
    pub weapon_shield: bool,
    /// A creature's type from its NPDT (0 Creature, 1 Daedra, 2 Undead, 3 Humanoid); -1 for an NPC. Turn Undead takes
    /// type 2 only (cs-ghidra/archive/r52_magic.md).
    pub kind: i32,
}

/// [`FightDef`] from an NPC's long NPDT (level, the attributes as bytes, the skills) or a creature's NPDT (type, level,
/// the attributes as i32, health, magicka, fatigue, soul, combat, magic, stealth, the three attacks) and FLAG.
/// An auto-calculated NPC (the short NPDT) has none.
fn actor_fight(tag: [u8; 4], body: &[u8]) -> Option<(String, Option<FightDef>)> {
    let mut id = String::new();
    let mut f: Option<FightDef> = None;
    let mut flag = 0u32;
    for s in Subs::new(body) {
        let d = s.data;
        match &s.tag {
            b"NAME" => id = cstring(d),
            b"FLAG" if d.len() >= 4 => flag = u32::from_le_bytes([d[0], d[1], d[2], d[3]]),
            b"NPDT" if &tag == b"NPC_" && d.len() >= 52 => {
                let mut attrs = [0i32; 8];
                for (i, a) in attrs.iter_mut().enumerate() {
                    *a = d[2 + i] as i32;
                }
                let mut skills = [0u8; 27];
                skills.copy_from_slice(&d[10..37]);
                f = Some(FightDef { attrs, skills: Some(skills), kind: -1, ..Default::default() });
            }
            b"NPDT" if &tag == b"CREA" && d.len() >= 92 => {
                let mut attrs = [0i32; 8];
                for (i, a) in attrs.iter_mut().enumerate() {
                    *a = i32le(d, 8 + 4 * i);
                }
                let attacks = [[i32le(d, 68), i32le(d, 72)], [i32le(d, 76), i32le(d, 80)], [i32le(d, 84), i32le(d, 88)]];
                f = Some(FightDef { creature: true, attrs, combat: i32le(d, 56), attacks, kind: i32le(d, 0), ..Default::default() });
            }
            _ => {}
        }
    }
    if id.is_empty() {
        return None;
    }
    if deleted_of(body) {
        return Some((id.to_ascii_lowercase(), None));
    }
    let f = f.map(|mut f| {
        f.weapon_shield = f.creature && flag & 0x4 != 0;
        f
    });
    f.map(|f| (id.to_ascii_lowercase(), Some(f)))
}

/// An NPC's or creature's own AI packages (AI_W, AI_T, AI_F, AI_E, AI_A), in record order,
/// as `(kind, args)`: the args as MWScript's Ai* take them, `|` between them (an id may hold
/// spaces), the Reset flag last -
/// wander `distance duration time idle2 ... idle9 reset`, travel `x y z reset`, follow and
/// escort `target duration x y z reset`, activate `target reset`. `None` without a name;
/// an empty list for an actor with none (a plugin's record that drops them).
fn ai_packages(body: &[u8]) -> Option<(String, Vec<(String, String)>)> {
    let mut id = String::new();
    let mut out = Vec::new();
    let f = |d: &[u8], o: usize| f32::from_le_bytes([d[o], d[o + 1], d[o + 2], d[o + 3]]);
    let i16le = |d: &[u8], o: usize| i16::from_le_bytes([d[o], d[o + 1]]) as i32;
    let name = |d: &[u8]| cstring(d);
    for s in Subs::new(body) {
        let d = s.data;
        match &s.tag {
            b"NAME" => id = cstring(d),
            b"AI_W" if d.len() >= 14 => {
                let idles: Vec<String> = d[5..13].iter().map(|b| b.to_string()).collect();
                out.push(("wander".into(), format!("{}|{}|{}|{}|{}", i16le(d, 0), i16le(d, 2), d[4], idles.join("|"), d[13])));
            }
            b"AI_T" if d.len() >= 13 => out.push(("travel".into(), format!("{}|{}|{}|{}", f(d, 0), f(d, 4), f(d, 8), d[12]))),
            b"AI_F" | b"AI_E" if d.len() >= 46 => {
                let kind = if &s.tag == b"AI_F" { "follow" } else { "escort" };
                let reset = d.get(46).copied().unwrap_or(0);
                out.push((kind.into(), format!("{}|{}|{}|{}|{}|{}", name(&d[14..46]), i16le(d, 12), f(d, 0), f(d, 4), f(d, 8), reset)));
            }
            b"AI_A" if d.len() >= 32 => out.push(("activate".into(), format!("{}|{}", name(&d[0..32]), d.get(32).copied().unwrap_or(0)))),
            _ => {}
        }
    }
    if id.is_empty() { None } else { Some((id.to_ascii_lowercase(), out)) }
}

/// A GMST's text: its STRV (`None` for a number setting). An empty STRV is "" (OpenMW's too).
fn gmst_text(body: &[u8]) -> Option<(String, String)> {
    let mut name = String::new();
    let mut val = None;
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => name = cstring(s.data),
            b"STRV" => val = Some(cstring(s.data)),
            _ => {}
        }
    }
    if name.is_empty() { None } else { val.map(|v| (name.to_ascii_lowercase(), v)) }
}

/// A GMST's number: its INTV or FLTV (`None` for a string setting).
fn gmst_number(body: &[u8]) -> Option<(String, f32)> {
    let mut name = String::new();
    let mut val = None;
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => name = cstring(s.data),
            b"INTV" if s.data.len() >= 4 => val = Some(i32le(s.data, 0) as f32),
            b"FLTV" if s.data.len() >= 4 => val = Some(f32::from_le_bytes([s.data[0], s.data[1], s.data[2], s.data[3]])),
            _ => {}
        }
    }
    if name.is_empty() { None } else { val.map(|v| (name.to_ascii_lowercase(), v)) }
}

/// An NPC's or creature's id and its AI ratings, `[hello, fight, flee, alarm]` (AIDT's
/// bytes 0, 2, 3 and 4; a short AIDT gives what it has and 0 for the rest).
fn actor_ai(body: &[u8]) -> Option<(String, [u8; 4])> {
    let mut id = String::new();
    let mut rates = None;
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => id = cstring(s.data),
            b"AIDT" if !s.data.is_empty() => {
                let b = |i: usize| s.data.get(i).copied().unwrap_or(0);
                rates = Some([b(0), b(2), b(3), b(4)]);
            }
            _ => {}
        }
    }
    if id.is_empty() { None } else { rates.map(|r| (id.to_ascii_lowercase(), r)) }
}

#[cfg(test)]
mod wraithguard_world_tests {
    /// A record as a plugin file holds it: tag, size, header words, then subrecords.
    fn record(tag: &[u8; 4], subs: &[(&[u8; 4], &[u8])]) -> Vec<u8> {
        let mut body = Vec::new();
        for (t, d) in subs {
            body.extend_from_slice(*t);
            body.extend_from_slice(&(d.len() as u32).to_le_bytes());
            body.extend_from_slice(d);
        }
        let mut out = tag.to_vec();
        out.extend_from_slice(&(body.len() as u32).to_le_bytes());
        out.extend_from_slice(&[0; 8]);
        out.extend(body);
        out
    }

    /* An auto-calculated NPC (skills `None`) with made-up race and class records gets numbers where a
       full NPDT's go; one without its class gets none. */
    #[test]
    fn auto_calculated_npcs_get_their_numbers() {
        let mut w = super::World::default();
        w.npc.races.insert("wg_race".into(), crate::npc::RaceDef { attributes: [[40, 30]; 8], ..Default::default() });
        let class = ordercore::autocalc::Class { favored: vec![5], specialization: 0, major: vec![5], minor: vec![] };
        w.npc.classes.insert("wg_class".into(), class);
        let npc = |class: &str| crate::npc::NpcDef { race: "WG_Race".into(), class: class.into(), level: 1, female: true, ..Default::default() };
        w.npc.npcs.insert("wg_a".into(), npc("WG_Class"));
        w.npc.npcs.insert("wg_b".into(), npc("missing"));
        // A spell each can cast three times over; the record's own goes.
        let fx = vec![[14, -1, -1, 2, 0, 1, 1, 5]];
        let spell = |kind, flags| crate::npc::SpellDef { kind, cost: 5, flags, effects: fx.clone() };
        w.npc.spells.extend([("wg_fire".to_string(), spell(0, 1)), ("wg_own".to_string(), spell(0, 0))]);
        w.npc.spell_order = vec!["wg_own".into(), "wg_fire".into()];
        w.npc.mgef.insert(14, crate::npc::Bolt { school: 2, base_cost: 5.0, ..Default::default() });
        w.npc.npcs.get_mut("wg_a").unwrap().spells = vec!["wg_own".into()];
        w.gmst.insert("fautospellchance".into(), 0.0);
        w.work_out_auto_npcs();
        assert_eq!(w.npc.npcs["wg_a"].spells, vec!["wg_fire".to_string()]);
        // Level 1: the race's female 30s, Endurance favored 40; Long Blade major in a combat class 35.
        let f = &w.actor_fight["wg_a"];
        assert_eq!((f.attrs[0], f.attrs[5], f.skills.unwrap()[5]), (30, 40, 35));
        let st = w.actor_stats["wg_a"];
        // Health (30 + 40) / 2, magicka 30 x 2, fatigue 30 + 30 + 30 + 40.
        assert_eq!((st[0], st[1], st[2], st[4], st[8]), (35, 60, 130, 30, 30));
        assert!(w.npc.npcs["wg_a"].skills.is_some());
        assert!(w.npc.npcs["wg_b"].skills.is_none() && !w.actor_stats.contains_key("wg_b"));
    }

    #[test]
    fn an_id_of_two_kinds_is_both_in_the_index_and_placed_as_openmw_places_it() {
        // A.esp has `wg_clash` as a weapon; B.esp, later, as a misc item.
        let dir = std::env::temp_dir().join(format!("wg_world_{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let mut hedr = vec![0u8; 300];
        hedr[..4].copy_from_slice(&1.3f32.to_le_bytes());
        let header = record(b"TES3", &[(b"HEDR", &hedr)]);
        let a = [header.clone(), record(b"WEAP", &[(b"NAME", b"wg_clash\0"), (b"MODL", b"w\\sword.nif\0")])].concat();
        let b = [header, record(b"MISC", &[(b"NAME", b"WG_Clash\0"), (b"MODL", b"m\\cup.nif\0")])].concat();
        let (pa, pb) = (dir.join("A.esp"), dir.join("B.esp"));
        std::fs::write(&pa, a).unwrap();
        std::fs::write(&pb, b).unwrap();
        let w = super::World::load_with(&[pa, pb], &crate::vfs::Vfs::default(), false, &super::LoadOpts::default());
        std::fs::remove_dir_all(&dir).ok();
        assert_eq!(w.models.get("wg_clash").map(String::as_str), Some("w\\sword.nif"));
        assert_eq!(w.records.placed_type("wg_clash"), Some(*b"WEAP"));
        assert_eq!(w.records.get(b"MISC", "wg_clash").map(|v| v.winner()), Some(1));
        assert_eq!(w.record_where["wg_clash"].last(), Some(&(0, *b"WEAP")));
    }

    #[test]
    fn sounds_lights_and_regions_keep_the_last_plugin_s_word() {
        let dir = std::env::temp_dir().join(format!("wg_world_snd_{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let mut hedr = vec![0u8; 300];
        hedr[..4].copy_from_slice(&1.3f32.to_le_bytes());
        let header = record(b"TES3", &[(b"HEDR", &hedr)]);
        let mut snam = vec![0u8; 33];
        snam[..6].copy_from_slice(b"Crickt");
        snam[32] = 40;
        let a = [
            header.clone(),
            record(b"SOUN", &[(b"NAME", b"Fire\0"), (b"FNAM", b"Fx\\envrn\\fire.wav\0"), (b"DATA", &[200, 0, 0])]),
            record(b"DOOR", &[(b"NAME", b"Door_A\0"), (b"FNAM", b"Wooden Door\0"), (b"SNAM", b"Door Open\0"), (b"ANAM", b"Door Close\0")]),
            record(b"MISC", &[(b"NAME", b"Key_A\0"), (b"FNAM", b"Rusty Key\0")]),
            record(b"SOUN", &[(b"NAME", b"Gone\0"), (b"FNAM", b"x.wav\0"), (b"DATA", &[1, 2, 3])]),
            record(b"LIGH", &[(b"NAME", b"Torch_01\0"), (b"SNAM", b"Fire\0")]),
            record(b"REGN", &[(b"NAME", b"Ascadian Isles Region\0"), (b"SNAM", &snam), (b"WEAT", &[60, 10, 5, 5, 10, 10, 0, 0, 0, 0])]),
        ]
        .concat();
        let b = [
            header,
            record(b"SOUN", &[(b"NAME", b"fire\0"), (b"FNAM", b"Fx\\envrn\\fire2.wav\0"), (b"DATA", &[255, 10, 30])]),
            record(b"SOUN", &[(b"NAME", b"Gone\0"), (b"DELE", &[0, 0, 0, 0])]),
        ]
        .concat();
        let (pa, pb) = (dir.join("A.esp"), dir.join("B.esp"));
        std::fs::write(&pa, a).unwrap();
        std::fs::write(&pb, b).unwrap();
        let w = super::World::load_with(&[pa, pb], &crate::vfs::Vfs::default(), false, &super::LoadOpts::default());
        std::fs::remove_dir_all(&dir).ok();
        assert_eq!(w.sounds["fire"], super::SoundDef { file: "Fx\\envrn\\fire2.wav".into(), volume: 255, min: 10, max: 30 });
        assert!(!w.sounds.contains_key("gone"));
        assert_eq!(w.light_sounds["torch_01"], "fire");
        assert_eq!(w.doors["door_a"], crate::world::DoorRecord { name: "Wooden Door".into(), open: "Door Open".into(), close: "Door Close".into() });
        assert_eq!(w.misc_names["key_a"], "Rusty Key");
        assert_eq!(w.region_sounds["ascadian isles region"], vec![("crickt".to_string(), 40)]);
        assert_eq!(w.region_defs["ascadian isles region"].id, "Ascadian Isles Region");
        assert_eq!(w.region_defs["ascadian isles region"].weather, vec![60, 10, 5, 5, 10, 10, 0, 0, 0, 0]);
    }

    #[test]
    fn a_creature_s_sound_gens_are_its_own_or_those_of_the_one_it_names() {
        let dir = std::env::temp_dir().join(format!("wg_world_sndg_{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let mut hedr = vec![0u8; 300];
        hedr[..4].copy_from_slice(&1.3f32.to_le_bytes());
        let gen = |ty: u32, who: &[u8], snd: &[u8]| record(b"SNDG", &[(b"NAME", b"x\0"), (b"DATA", &ty.to_le_bytes()), (b"CNAM", who), (b"SNAM", snd)]);
        let a = [
            record(b"TES3", &[(b"HEDR", &hedr)]),
            gen(0, b"Mudcrab\0", b"Mudcrab Left\0"),
            gen(1, b"Mudcrab\0", b"Mudcrab Right\0"),
            gen(7, b"Mudcrab\0", b"Mudcrab Land\0"),
            gen(0, b"Other\0", b"Other Left\0"),
            record(b"SNDG", &[(b"NAME", b"gen\0"), (b"DATA", &0u32.to_le_bytes()), (b"SNAM", b"Generic\0")]),
            record(b"CREA", &[(b"NAME", b"mudcrab_big\0"), (b"CNAM", b"Mudcrab\0")]),
            record(b"CREA", &[(b"NAME", b"Mudcrab\0")]),
        ]
        .concat();
        let pa = dir.join("A.esp");
        std::fs::write(&pa, a).unwrap();
        let w = super::World::load_with(&[pa], &crate::vfs::Vfs::default(), false, &super::LoadOpts::default());
        std::fs::remove_dir_all(&dir).ok();
        let own = w.creature_sound_gens("MUDCRAB");
        assert_eq!((own[0].as_str(), own[1].as_str(), own[2].as_str(), own[7].as_str()), ("mudcrab left", "mudcrab right", "", "mudcrab land"));
        assert_eq!(w.creature_sound_gens("mudcrab_big"), own, "a CNAM borrows the other's");
        assert_eq!(w.creature_sound_gens("other")[0], "other left");
        let none = w.creature_sound_gens("nobody");
        assert_eq!(none[0], "generic", "the default of the type");
        assert!(none[1..].iter().all(|s| s.is_empty()));
    }

    #[test]
    fn a_script_s_text_a_start_script_and_a_global_are_read() {
        let sub = |t: &[u8; 4], d: &[u8]| { let mut v = t.to_vec(); v.extend((d.len() as u32).to_le_bytes()); v.extend(d); v };
        let mut schd = b"MusicBox".to_vec(); schd.resize(52, 0);
        let scpt = [sub(b"SCHD", &schd), sub(b"SCTX", b"begin MusicBox\nend")].concat();
        assert_eq!(super::script_text(&scpt), Some(("musicbox".into(), Some(("MusicBox".into(), "begin MusicBox\nend".into())))));
        let sscr = [sub(b"DATA", b"1234\0"), sub(b"NAME", b"MusicBox\0")].concat();
        assert_eq!(super::start_script(&sscr), Some(("1234".into(), Some("MusicBox".into()))));
        let glob = [sub(b"NAME", b"GameHour\0"), sub(b"FNAM", b"f"), sub(b"FLTV", &13.5f32.to_le_bytes())].concat();
        assert_eq!(super::global_var(&glob), Some(("gamehour".into(), Some(("GameHour".into(), 'f', 13.5)))));
    }

    #[test]
    fn a_creature_s_flies_flag_is_read() {
        let sub = |t: &[u8; 4], d: &[u8]| { let mut v = t.to_vec(); v.extend((d.len() as u32).to_le_bytes()); v.extend(d); v };
        let bat = [sub(b"NAME", b"Bat\0"), sub(b"FLAG", &(0x20u32 | 0x2).to_le_bytes())].concat();
        assert_eq!(super::creature_flies(&bat), Some(("bat".into(), true)));
        let rat = [sub(b"NAME", b"Rat\0"), sub(b"FLAG", &(0x10u32 | 0x40).to_le_bytes())].concat();
        assert_eq!(super::creature_flies(&rat), Some(("rat".into(), false)));
        assert_eq!(super::creature_flies(&sub(b"FLAG", &[0; 4])), None);
    }

    #[test]
    fn what_an_actor_carries_and_its_health_are_read() {
        let sub = |t: &[u8; 4], d: &[u8]| { let mut v = t.to_vec(); v.extend((d.len() as u32).to_le_bytes()); v.extend(d); v };
        let mut npco = 3i32.to_le_bytes().to_vec();
        let mut item = b"Gold_001".to_vec(); item.resize(32, 0); npco.extend(item);
        let mut npdt = vec![0u8; 52];
        npdt[38..40].copy_from_slice(&45u16.to_le_bytes()); npdt[40..42].copy_from_slice(&80u16.to_le_bytes()); npdt[42..44].copy_from_slice(&120u16.to_le_bytes());
        npdt[6] = 60; // Speed
        npdt[18] = 35; // Athletics
        let npc = [sub(b"NAME", b"fargoth\0"), sub(b"NPDT", &npdt), sub(b"NPCO", &npco)].concat();
        assert_eq!(super::carried(&npc), Some(("fargoth".into(), Some(vec![("gold_001".into(), 3)]))));
        assert_eq!(super::actor_stats(*b"NPC_", &npc), Some(("fargoth".into(), Some([45, 80, 120, 0, 0, 0, 0, 0, 60, 35]))));
        let auto = [sub(b"NAME", b"auto\0"), sub(b"NPDT", &[0u8; 12])].concat();
        assert_eq!(super::actor_stats(*b"NPC_", &auto), None);
        let mut cdt = vec![0u8; 96];
        cdt[40..44].copy_from_slice(&30i32.to_le_bytes());
        let crea = [sub(b"NAME", b"rat\0"), sub(b"NPDT", &cdt)].concat();
        assert_eq!(super::actor_stats(*b"CREA", &crea), Some(("rat".into(), Some([30, 0, 0, 0, 0, 0, 0, 0, 0, -1]))));
        // A creature's level, strength, agility, combat skill and strongest attack.
        let mut cdt = vec![0u8; 96];
        for (o, v) in [(4usize, 3i32), (8, 40), (20, 55), (24, 70), (40, 30), (56, 45), (68, 1), (72, 4), (76, 2), (80, 9), (84, 1), (88, 3)] {
            cdt[o..o + 4].copy_from_slice(&v.to_le_bytes());
        }
        let wolf = [sub(b"NAME", b"wolf\0"), sub(b"NPDT", &cdt)].concat();
        assert_eq!(super::actor_stats(*b"CREA", &wolf), Some(("wolf".into(), Some([30, 0, 0, 3, 40, 55, 45, 9, 70, -1]))));
        // The fight sheet: the wolf's attributes, combat skill and attacks (as its NPDT above has them).
        let wf = super::actor_fight(*b"CREA", &wolf).unwrap().1.unwrap();
        assert!(wf.creature && wf.skills.is_none() && wf.combat == 45 && !wf.weapon_shield, "{wf:?}");
        assert_eq!(wf.attrs[0], 40);
        let fg = super::actor_fight(*b"NPC_", &npc).unwrap().1.unwrap();
        assert!(!fg.creature && fg.skills.is_some(), "{fg:?}");
        assert_eq!(super::actor_fight(*b"NPC_", &auto), None, "an auto-calculated NPC: none");
    }

    #[test]
    fn an_item_s_weight_is_read_from_its_own_block() {
        let sub = |t: &[u8; 4], d: &[u8]| { let mut v = t.to_vec(); v.extend((d.len() as u32).to_le_bytes()); v.extend(d); v };
        let f = |x: f32| x.to_le_bytes().to_vec();
        let i = |x: i32| x.to_le_bytes().to_vec();
        let cat = |a: &[Vec<u8>]| a.concat();
        let misc = [sub(b"NAME", b"Misc_Pot\0"), sub(b"MCDT", &cat(&[f(2.5), i(10), i(0)]))].concat();
        assert_eq!(super::item_weight(*b"MISC", &misc), Some(("misc_pot".into(), Some(2.5))));
        // Armor and clothing: after the type; an apparatus: after the type and quality.
        let armo = [sub(b"NAME", b"Iron_Cuirass\0"), sub(b"AODT", &cat(&[i(3), f(30.0), i(100)]))].concat();
        assert_eq!(super::item_weight(*b"ARMO", &armo), Some(("iron_cuirass".into(), Some(30.0))));
        let clot = [sub(b"NAME", b"Shirt\0"), sub(b"CTDT", &cat(&[i(1), f(0.5), vec![0; 4]]))].concat();
        assert_eq!(super::item_weight(*b"CLOT", &clot), Some(("shirt".into(), Some(0.5))));
        let appa = [sub(b"NAME", b"Mortar\0"), sub(b"AADT", &cat(&[i(0), f(1.0), f(4.0), i(5)]))].concat();
        assert_eq!(super::item_weight(*b"APPA", &appa), Some(("mortar".into(), Some(4.0))));
        let weap = [sub(b"NAME", b"Dagger\0"), sub(b"WPDT", &cat(&[f(3.0), i(20), vec![0; 20]]))].concat();
        assert_eq!(super::item_weight(*b"WEAP", &weap), Some(("dagger".into(), Some(3.0))));
        // A short block has none; a deleted record takes it away; another record is not an item.
        let short = [sub(b"NAME", b"Odd\0"), sub(b"MCDT", &[0u8; 2])].concat();
        assert_eq!(super::item_weight(*b"MISC", &short), Some(("odd".into(), None)));
        let gone = [misc.clone(), sub(b"DELE", &[0u8; 4])].concat();
        assert_eq!(super::item_weight(*b"MISC", &gone), Some(("misc_pot".into(), None)));
        assert_eq!(super::item_weight(*b"CONT", &misc), None);
    }

    /// A text GMST (STRV) is read as text, a number one is not (`core.getGMST('sFatigue')`, NCG).
    #[test]
    fn a_text_game_setting_is_read() {
        let sub = |t: &[u8; 4], d: &[u8]| { let mut v = t.to_vec(); v.extend((d.len() as u32).to_le_bytes()); v.extend(d); v };
        let mut g = sub(b"NAME", b"sFatigue\0");
        g.extend(sub(b"STRV", b"Fatigue"));
        assert_eq!(super::gmst_text(&g), Some(("sfatigue".to_string(), "Fatigue".to_string())));
        assert_eq!(super::gmst_number(&g), None);
        let mut n = sub(b"NAME", b"iLevelUp01Mult\0");
        n.extend(sub(b"INTV", &2i32.to_le_bytes()));
        assert_eq!(super::gmst_text(&n), None);
    }

    /// The record's own AI packages, in order, as MWScript's Ai* functions take them.
    #[test]
    fn an_actor_s_own_ai_packages_are_read() {
        let sub = |t: &[u8; 4], d: &[u8]| { let mut v = t.to_vec(); v.extend((d.len() as u32).to_le_bytes()); v.extend(d); v };
        let mut w = Vec::new();
        w.extend(512i16.to_le_bytes()); w.extend(5i16.to_le_bytes()); w.push(0); w.extend([60u8, 20, 10, 0, 0, 0, 0, 0]); w.push(1);
        let mut t = Vec::new();
        for v in [100.0f32, 200.0, 50.0] { t.extend(v.to_le_bytes()); }
        t.extend([0u8, 0, 0, 0]);
        let mut fo = Vec::new();
        for v in [1.0f32, 2.0, 3.0] { fo.extend(v.to_le_bytes()); }
        fo.extend(24i16.to_le_bytes());
        let mut who = b"Caius Cosades".to_vec(); who.resize(32, 0); fo.extend(who); fo.extend([1u8, 0]);
        let mut a = b"chest_01".to_vec(); a.resize(32, 0); a.push(0);
        let npc = [sub(b"NAME", b"guard\0"), sub(b"AI_W", &w), sub(b"AI_T", &t), sub(b"AI_F", &fo), sub(b"AI_A", &a)].concat();
        let (id, p) = super::ai_packages(&npc).unwrap();
        assert_eq!(id, "guard");
        assert_eq!(p, vec![
            ("wander".to_string(), "512|5|0|60|20|10|0|0|0|0|0|1".to_string()),
            ("travel".to_string(), "100|200|50|0".to_string()),
            ("follow".to_string(), "Caius Cosades|24|1|2|3|1".to_string()),
            ("activate".to_string(), "chest_01|0".to_string()),
        ]);
        assert_eq!(super::ai_packages(&sub(b"NAME", b"none\0")), Some(("none".to_string(), Vec::new())));
    }

    /// AIDT's Hello, Fight, Flee and Alarm (bytes 0, 2, 3, 4), for the Preview's AI.
    #[test]
    fn an_actor_s_ai_ratings_are_read() {
        let sub = |t: &[u8; 4], d: &[u8]| { let mut v = t.to_vec(); v.extend((d.len() as u32).to_le_bytes()); v.extend(d); v };
        let aidt = [30u8, 0, 70, 40, 90, 0, 0, 0, 0, 0, 0, 0];
        let npc = [sub(b"NAME", b"Guard\0"), sub(b"AIDT", &aidt)].concat();
        assert_eq!(super::actor_ai(&npc), Some(("guard".into(), [30, 70, 40, 90])));
        let short = [sub(b"NAME", b"x\0"), sub(b"AIDT", &[5u8])].concat();
        assert_eq!(super::actor_ai(&short), Some(("x".into(), [5, 0, 0, 0])));
        assert_eq!(super::actor_ai(&sub(b"NAME", b"none\0")), None);
    }

    #[test]
    fn a_script_s_own_loop_is_found_and_others_are_not() {
        use super::loop_in_script as l;
        assert_eq!(l("begin x\nif ( GetSoundPlaying \"Water Layer\" == 0 )\n  PlayLoopSound3D \"Water Layer\"\nendif"), Some(("water layer".into(), 1.0)));
        assert_eq!(l("PlayLoopSound3DVP, \"fire\", 0.5, 1.0"), Some(("fire".into(), 0.5)));
        assert_eq!(l("playloopsound3d steam"), Some(("steam".into(), 1.0)));
        assert_eq!(l("; PlayLoopSound3D \"fire\"\nother_ref->PlayLoopSound3D \"fire\""), None);
        assert_eq!(l("PlayLoopSound3DX \"fire\""), None);
    }
}
