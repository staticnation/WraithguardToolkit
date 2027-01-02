//! NPCs, assembled from their body parts for the cell viewer - Wraithguard.
//!
//! An NPC has no mesh of its own: the game builds one from a skeleton and body parts,
//! as OpenMW's `NpcAnimation` does, and this is that, for drawing:
//!
//! - **the skeleton**: the record's own `MODL` when it names one, else `base_anim.nif`
//!   (`base_anim_female.nif` for a woman, `base_animkna.nif` for the beast races), read
//!   from its `x` twin when the install has one, with the idle from the `.kf` beside it -
//!   so the figure stands and breathes rather than holding the bind pose's T;
//! - **what it wears**: each armour and clothing item in its inventory, the best one per
//!   equipment slot (armour by rating, clothing by value), laid on by OpenMW's priorities
//!   (a robe over a skirt over the rest; armour over clothing in the same place). A part
//!   an item names with no body part hides what would be there (a helmet's hair);
//! - **the body under it**: the race's skin parts for every place nothing covers, the
//!   woman's where the race has one and the man's otherwise, and the record's own head
//!   and hair;
//! - **hung as the game hangs them**: a part skinned to the skeleton is bound to the
//!   skeleton's own bones by name (its shapes filtered to `tri <bone>`, since a race's
//!   skins file carries every place at once); a rigid part is attached to its bone, and a
//!   left-side one mirrored, as OpenMW's `SceneUtil::attach` does;
//! - **at the race's size**: its height and weight for the sex;
//! - **a shield** on the left arm, from the item's own mesh when it names no body parts.
//!
//! Not done: weapons (the game shows them only drawn), and
//! werewolves. The page asks for an NPC by the virtual mesh path [`NPC_PREFIX`] + id.
//!
//! Copyright (c) 2026 StaticNation, MIT (as the rest of viewcore).

use std::collections::HashMap;

use crate::esp::{cstring, Subs, Tag};
use crate::nif::{self, DrawPart};
use crate::vfs::Vfs;

/// The mesh path the page asks for an assembled NPC by: this, then the NPC's id.
/// Forward slash: the page normalises every mesh path (`VFS.norm`) before it asks.
pub const NPC_PREFIX: &str = "__npc/";

/// The NPC id in a mesh path the page asked for, either slash accepted (and without the
/// options that may follow it, see [`npc_request`]).
pub fn npc_id_of(path: &str) -> Option<&str> {
    npc_request(path).map(|(id, _)| id)
}

/// How the page wants an NPC drawn, after a `?` on its path: `night` (it is dark: the first torch it
/// carries, in place of its shield) and `drawn` (its weapon in its hand), and
/// `group=<name>`: the animation group a script is playing on it (`crate::anim`), in
/// place of its idle.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NpcOpts {
    pub night: bool,
    pub drawn: bool,
    pub group: Option<String>,
    /// What the game's auto-equip pass leaves on the NPC (item ids), set by the program before it assembles the NPC
    /// (not part of the path): [`choose_kit`] draws exactly these. `None`: its own pick.
    pub worn: Option<Vec<String>>,
    /// Who it is, in place of the record's: Play's character (`look`).
    pub look: Option<Look>,
    /// Its body for the first person (`first`, after `look`; cs-ghidra/archive/r62_first_person.md): the `.1st` skeleton and
    /// animations, the parts [`first_part`] leaves, no race size, and a part [`CAMERA_PART`] at the skeleton's camera.
    pub first: bool,
    /// `roll=<id>*<count>|...`: what its leveled lists gave (Play rolls them, once an actor), in their place ([`rolled_items`]).
    pub roll: Option<Vec<(String, i32)>>,
}

/// A roll as it is written: ids between `|`, each with `*<count>` when there are more than one.
pub fn read_roll(text: &str) -> Vec<(String, i32)> {
    text.split('|')
        .filter(|x| !x.is_empty())
        .map(|x| match x.rsplit_once('*') {
            Some((id, n)) => n.parse().map_or((x.to_string(), 1), |n| (id.to_string(), n)),
            None => (x.to_string(), 1),
        })
        .collect()
}

/// An inventory with its leveled lists taken out and what they gave put after the rest, as the game's own copy of an actor
/// has it (`resolveLeveledLists` 0x49a190).
pub fn rolled_items<'a>(t: &NpcTables, items: impl Iterator<Item = (&'a str, i32)>, roll: &[(String, i32)]) -> Vec<(String, i32)> {
    items.filter(|(id, _)| !t.levi.contains_key(&id.to_ascii_lowercase())).map(|(id, n)| (id.to_string(), n)).chain(roll.iter().cloned()).collect()
}

/// A character that no record describes, asked for as `look&race=<id>&f&head=<id>&hair=<id>&worn=<id>|<id>`: its race, its sex
/// (`f`: a woman), its head and hair, and what it wears (`NpcOpts::worn`). An id holding `&` or `|` cannot be named.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Look {
    pub race: String,
    pub female: bool,
    pub head: String,
    pub hair: String,
}

/// The empty part a first-person body carries where its skeleton has the camera: the page puts it at the eye.
pub const CAMERA_PART: &str = "__wg_camera";

/// The NPC id and the options in a mesh path the page asked for.
pub fn npc_request(path: &str) -> Option<(&str, NpcOpts)> {
    let rest = path.strip_prefix(NPC_PREFIX).or_else(|| path.strip_prefix("__npc\\"))?;
    let (id, q) = rest.split_once('?').unwrap_or((rest, ""));
    if id.is_empty() {
        return None;
    }
    let mut o = NpcOpts::default();
    for f in q.split('&') {
        match f {
            "night" => o.night = true,
            "drawn" => o.drawn = true,
            g if g.starts_with("group=") && g.len() > 6 => o.group = Some(g[6..].to_string()),
            r if r.starts_with("roll=") => o.roll = Some(read_roll(&r[5..])),
            "look" => {
                o.look.get_or_insert_default();
            }
            f => {
                // The rest only after `look`.
                let Some(l) = o.look.as_mut() else { continue };
                match f.split_once('=').unwrap_or((f, "")) {
                    ("f", _) => l.female = true,
                    ("first", _) => o.first = true,
                    ("race", v) => l.race = v.to_string(),
                    ("head", v) => l.head = v.to_string(),
                    ("hair", v) => l.hair = v.to_string(),
                    ("worn", v) => o.worn = Some(v.split('|').filter(|i| !i.is_empty()).map(str::to_string).collect()),
                    _ => {}
                }
            }
        }
    }
    Some((id, o))
}

/// A BODY record: one body part's mesh.
#[derive(Clone, Debug, Default)]
pub struct BodyPartDef {
    pub id: String,
    pub model: String,
    /// The race it belongs to (FNAM), for the skin parts.
    pub race: String,
    /// BYDT's mesh part: 0 head, 1 hair, 2 neck, 3 chest, 4 groin, 5 hand, 6 wrist,
    /// 7 forearm, 8 upper arm, 9 foot, 10 ankle, 11 knee, 12 upper leg, 13 clavicle,
    /// 14 tail.
    pub part: u8,
    pub vampire: bool,
    pub female: bool,
    /// 0 skin, 1 clothing, 2 armour.
    pub kind: u8,
}

/// A RACE record, for the skeleton and the size.
#[derive(Clone, Debug, Default)]
pub struct RaceDef {
    pub name: String,
    pub beast: bool,
    /// Male, female.
    pub height: [f32; 2],
    pub weight: [f32; 2],
    /// RACE NPCS: its abilities and powers (spell ids), for the constant effects.
    pub spells: Vec<String>,
    /// RADT: the eight attributes (male, female) and the skill bonuses (skill, bonus), which
    /// an auto-calculated NPC's numbers start from (`ordercore::autocalc`).
    pub attributes: [[i32; 2]; 8],
    pub bonuses: Vec<(i32, i32)>,
}

/// An NPC_ record: what the figure is built from, and (for the object inspector) who it is.
#[derive(Clone, Debug, Default)]
pub struct NpcDef {
    pub id: String,
    pub name: String,
    /// A skeleton of its own, when it names one.
    pub model: String,
    pub race: String,
    pub class: String,
    pub faction: String,
    pub script: String,
    pub head: String,
    pub hair: String,
    pub female: bool,
    /// Inventory: (count, item id). A negative count restocks.
    pub items: Vec<(i32, String)>,
    /// NPDT's level, for the leveled lists in the inventory.
    pub level: i32,
    /// NPCS: its spells and abilities (a vampire's among them).
    pub spells: Vec<String>,
    /// NPDT's 27 skills in the record's order (0 Block, 2 Medium Armor, 3 Heavy Armor, 17
    /// Unarmored, 21 Light Armor...). An auto-calculated NPC (the short NPDT) stores none:
    /// `World` works them out once every record is in (`None` without its race or class).
    pub skills: Option<[u8; 27]>,
}

/// An ARMO, CLOT, WEAP or LIGH record: its type, how good it is, and the body parts it
/// puts on (armour and clothing) or its mesh (a shield, a weapon, a torch).
#[derive(Clone, Debug, Default)]
pub struct WearDef {
    pub armor: bool,
    pub weapon: bool,
    /// A CLOT record (a light that is not a torch has neither flag).
    pub clothing: bool,
    /// A light that can be carried: a torch.
    pub torch: bool,
    /// A LOCK or PROB record: held as a weapon by Play's character only.
    pub tool: bool,
    /// Any LIGH record, carriable or not: what the unpatched game's NPCs take out in the dark (cs-ghidra/archive/r33.md).
    pub light: bool,
    /// AODT's or CTDT's type.
    pub kind: u32,
    /// What the auto-equip compares: an armour's rating, a garment's value.
    pub rank: i32,
    /// (part reference, male body part, female body part).
    pub parts: Vec<(u8, String, String)>,
    /// The item's own mesh: what a shield is drawn with on the arm.
    pub model: String,
    /// An ARMO, CLOT or WEAP record's enchantment (ENAM), an ENCH id.
    pub enchant: String,
    /// A light's radius and colour (LHDT), for a carried torch's light.
    pub radius: f32,
    pub colour: [u8; 3],
    /// WPDT: chop, slash and thrust, each its minimum and maximum (the auto-equip takes the weapon with the highest of
    /// the three maxima, cs-ghidra/archive/r37.md 3), the speed and the reach.
    pub attack: [u8; 6],
    pub speed: f32,
    pub reach: f32,
    /// A weapon's or armor piece's condition at its best (WPDT, AODT health): its wear (cs-ghidra/r39.md 4).
    pub health: i32,
    /// WPDT flags bit 0: it ignores Resist Normal Weapons, as silver, dwarven, glass, ebony and daedric weapons do
    /// (0x5568f0; cs-ghidra/archive/r126_blow_against_play.md 1).
    pub ignores_resist: bool,
}

impl WearDef {
    /// A weapon's best single attack: the highest of its chop, slash and thrust maxima.
    pub fn attack_max(&self) -> u8 {
        self.attack[1].max(self.attack[3]).max(self.attack[5])
    }

    /// Whether a weapon takes both hands or is shot, so the game takes the shield (and any light) off when it is
    /// equipped (cs-ghidra/archive/r37.md 3): a long blade two-handed (2), the two-handed blunts (4, 5), a spear (6), a battle
    /// axe (8), a bow (9) and a crossbow (10). The one-handed (0, 1, 3, 7) and thrown (11) keep them.
    pub fn two_handed(&self) -> bool {
        self.weapon && matches!(self.kind, 2 | 4 | 5 | 6 | 8 | 9 | 10)
    }
}

/// The light a carried torch throws: where it is in the NPC's own space, its colour
/// (0..1) and its radius.
#[derive(Clone, Debug, PartialEq)]
pub struct CarriedLight {
    pub at: [f32; 3],
    pub colour: [f32; 3],
    pub radius: f32,
}

/// An NPC as [`assemble`] builds it.
pub struct Assembled {
    pub parts: Vec<DrawPart>,
    pub systems: Vec<nif::ParticleSystem>,
    pub light: Option<CarriedLight>,
}

/// The records an NPC is built from, by lowercased id.
#[derive(Clone, Debug, Default)]
pub struct NpcTables {
    pub bodies: HashMap<String, BodyPartDef>,
    pub races: HashMap<String, RaceDef>,
    /// CLAS and SKIL, for the auto-calculated NPCs: a class by lowercased id, a skill by its number.
    pub classes: HashMap<String, ordercore::autocalc::Class>,
    pub skill_defs: HashMap<usize, ordercore::autocalc::Skill>,
    pub npcs: HashMap<String, NpcDef>,
    pub wear: HashMap<String, WearDef>,
    /// LEVI: a leveled item list's entries, (level, item id).
    pub levi: HashMap<String, Vec<(i32, String)>>,
    /// LEVC: a leveled creature list's entries, ids as written.
    pub levc: HashMap<String, Vec<String>>,
    /// SPEL: a spell's effects as `[effect id, attribute, magnitude low, magnitude high]`, for
    /// the abilities only (SPDT type 1: the constant effects) and only the effects whose
    /// numbers the Preview works with: Burden (7), Feather (8), Drain Attribute (17) and
    /// Fortify Attribute (79).
    pub abilities: HashMap<String, Vec<[i32; 4]>>,
    /// SPEL, every type but ability: `(number of effects the spell has in all, the modeled ones)`
    /// by lowercased id; a modeled effect is Burden (7), Feather (8) and Fortify (79) or Drain (17)
    /// Attribute on Strength (attribute 0), as `[effect id, attribute, magnitude low, magnitude
    /// high, duration in seconds, range (0 Self, 1 Touch, 2 Target)]`, for a Cast or an
    /// ExplodeSpell. An ability has none here (its effects are in `abilities`).
    pub spell_effects: HashMap<String, (i32, Vec<[i32; 7]>)>,
    /// SPEL, every type but ability: the id of the first effect whose range is Target (2), by lowercased id. A
    /// Cast launches one bolt for such a spell (`Bolt`), whichever effects it has (the Preview works out only four).
    /// Every spell has an entry (`None`: no Target effect, or an ability), so a later plugin's spell that has none takes
    /// the earlier one's bolt away.
    pub spell_target: HashMap<String, Option<i32>>,
    /// SPEL, every type but ability: every effect's id, in order. A bolt's speed is the average of their MGEF speeds
    /// (cs-ghidra/archive/r37.md 1: the unpatched game's SpellProjectile aim, over all the spell's effects, any range).
    pub spell_fx: HashMap<String, Vec<i32>>,
    /// MGEF: a magic effect's bolt, by the effect's id (INDX). The later plugin's record replaces the earlier.
    pub mgef: HashMap<i32, Bolt>,
    /// ENCH: the effects of a constant-effect enchantment (ENDT type 3), same shape and same
    /// effects as `abilities`; an enchantment of any other type has none. By lowercased id.
    pub enchants: HashMap<String, Vec<[i32; 4]>>,
    /// CREA NPCS: a creature's spells and abilities (ids as written), by lowercased id.
    pub creature_spells: HashMap<String, Vec<String>>,
    /// SPEL: every spell whole (type, cost, flags, effects), by lowercased id: what an actor can cast in a fight.
    pub spells: HashMap<String, SpellDef>,
    /// SPEL ids in the order the load order first has them, which the pick for an auto-calculated NPC goes by.
    pub spell_order: Vec<String>,
    /// ALCH: every potion's value and effects, by lowercased id: what an actor drinks in a fight (cs-ghidra/archive/r40_combat.md 2.6).
    pub potions: HashMap<String, PotionDef>,
    /// ENCH: a constant-effect enchantment's (ENDT type 3) every effect whole, as `SpellDef::effects` has them; an
    /// enchantment of any other type has none. By lowercased id.
    pub enchant_fx: HashMap<String, Vec<[i32; 8]>>,
    /// ENCH that cast (ENDT type 0 once, 1 on strike, 2 when used): type, cost, charge and every effect whole; a
    /// constant-effect one has `None` (`enchant_fx`), so a later plugin's takes the earlier one's place. By lowercased id.
    pub castable: HashMap<String, Option<CastDef>>,
    /// BOOK: a scroll's enchantment (ENAM), empty for a plain book, by lowercased id.
    pub scrolls: HashMap<String, String>,
    /// The base animation and skeleton files (`settings.cfg`'s `[Models]`); the defaults until
    /// the setup's are read (`Models::read`). Not a record: `merge` leaves it.
    pub models: crate::models::Models,
}

/// MGEF: what a Target-range spell's bolt is made of. `speed` is MEDT's speed, a multiplier of the game setting
/// `fTargetSpellMaxSpeed`; `rgb` its light colour (0 to 255 each), which the bolt is drawn in; `model` the id of
/// the static (BVFX) its bolt is, empty when the record names none.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Bolt {
    pub speed: f32,
    pub rgb: [u8; 3],
    pub model: String,
    /// MEDT's school (0 Alteration, 1 Conjuration, 2 Destruction, 3 Illusion, 4 Mysticism, 5 Restoration), base cost
    /// and flags (0x10 harmful, 0x10000 an effect the AI never casts to attack; cs-ghidra/r39.md 3).
    pub school: i32,
    pub base_cost: f32,
    pub flags: i32,
}

/// SPEL (any type): SPDT's type (0 spell, 1 ability, 2 blight, 3 disease, 4 curse, 5 power), cost and flags (4 always
/// succeeds), and every effect as ENAM has it: id, skill, attribute, range, area, duration, least, most.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct SpellDef {
    pub kind: i32,
    pub cost: i32,
    pub flags: i32,
    pub effects: Vec<[i32; 8]>,
}

/// ALCH: ALDT's value (what the AI ranks potions by) and every effect as ENAM has it, as `SpellDef::effects`.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct PotionDef {
    pub value: i32,
    pub effects: Vec<[i32; 8]>,
}

/// ENCH: ENDT's type (0 cast once, 1 on strike, 2 when used), cost and charge, and its effects as `SpellDef::effects`.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct CastDef {
    pub kind: i32,
    pub cost: i32,
    pub charge: i32,
    pub effects: Vec<[i32; 8]>,
}

/// One plugin's share, before the merge: definitions, and what it deletes.
#[derive(Clone, Debug, Default)]
pub struct NpcRaw {
    pub tables: NpcTables,
    /// (tag, lowercased id) of every deleted record of these kinds.
    pub deleted: Vec<(Tag, String)>,
}

impl NpcTables {
    /// A later plugin's records over these: deletions first, then its definitions.
    pub fn merge(&mut self, raw: NpcRaw) {
        for (tag, k) in raw.deleted {
            match &tag {
                b"BODY" => {
                    self.bodies.remove(&k);
                }
                b"RACE" => {
                    self.races.remove(&k);
                }
                b"CLAS" => {
                    self.classes.remove(&k);
                }
                b"NPC_" => {
                    self.npcs.remove(&k);
                }
                b"LEVI" => {
                    self.levi.remove(&k);
                }
                b"LEVC" => {
                    self.levc.remove(&k);
                }
                b"SPEL" => {
                    self.abilities.remove(&k);
                    self.spell_effects.remove(&k);
                    self.spell_target.remove(&k);
                    self.spell_fx.remove(&k);
                    if self.spells.remove(&k).is_some() {
                        self.spell_order.retain(|x| *x != k);
                    }
                }
                b"ENCH" => {
                    self.enchants.remove(&k);
                    self.enchant_fx.remove(&k);
                    self.castable.remove(&k);
                }
                b"BOOK" => {
                    self.scrolls.remove(&k);
                }
                b"ALCH" => {
                    self.potions.remove(&k);
                }
                // `spells` is keyed by SPEL id: a deleted creature leaves a spell of the same id alone.
                b"CREA" => {
                    self.creature_spells.remove(&k);
                }
                _ => {
                    self.wear.remove(&k);
                }
            }
        }
        self.bodies.extend(raw.tables.bodies);
        self.classes.extend(raw.tables.classes);
        self.skill_defs.extend(raw.tables.skill_defs);
        self.races.extend(raw.tables.races);
        self.npcs.extend(raw.tables.npcs);
        self.wear.extend(raw.tables.wear);
        self.levi.extend(raw.tables.levi);
        self.levc.extend(raw.tables.levc);
        self.abilities.extend(raw.tables.abilities);
        self.spell_effects.extend(raw.tables.spell_effects);
        self.spell_target.extend(raw.tables.spell_target);
        self.spell_fx.extend(raw.tables.spell_fx);
        self.mgef.extend(raw.tables.mgef);
        self.enchants.extend(raw.tables.enchants);
        self.creature_spells.extend(raw.tables.creature_spells);
        self.spell_order.extend(raw.tables.spell_order.into_iter().filter(|k| !self.spells.contains_key(k)));
        self.spells.extend(raw.tables.spells);
        self.potions.extend(raw.tables.potions);
        self.enchant_fx.extend(raw.tables.enchant_fx);
        self.castable.extend(raw.tables.castable);
        self.scrolls.extend(raw.tables.scrolls);
    }
}

/// The i32 at `at`, 0 past the end.
fn i32_or(d: &[u8], at: usize) -> i32 {
    d.get(at..at + 4).map_or(0, |b| i32::from_le_bytes([b[0], b[1], b[2], b[3]]))
}

fn f32le(d: &[u8], at: usize) -> f32 {
    d.get(at..at + 4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).unwrap_or(0.0)
}
fn i32le(d: &[u8], at: usize) -> i32 {
    d.get(at..at + 4).map(|b| i32::from_le_bytes([b[0], b[1], b[2], b[3]])).unwrap_or(0)
}

/// Whether `collect` reads this kind of record.
pub fn wants(tag: Tag) -> bool {
    matches!(&tag, b"BODY" | b"RACE" | b"NPC_" | b"ARMO" | b"CLOT" | b"WEAP" | b"LIGH" | b"LEVI" | b"LEVC" | b"SPEL" | b"ENCH" | b"CREA" | b"MGEF" | b"ALCH" | b"BOOK" | b"CLAS" | b"SKIL" | b"LOCK" | b"PROB")
}

/// A spell's bolt speed, as a multiplier of the bolt speed setting: the average of the MGEF speeds of all its effects
/// that have an MGEF record (any range), 1 when that is not above 0 (cs-ghidra/archive/r37.md 1: the unpatched game's aim).
pub fn bolt_speed(fx: &[i32], mgef: &HashMap<i32, Bolt>) -> f32 {
    let speeds: Vec<f32> = fx.iter().filter_map(|e| mgef.get(e)).map(|b| b.speed).filter(|v| v.is_finite()).collect();
    let avg = if speeds.is_empty() { 0.0 } else { speeds.iter().sum::<f32>() / speeds.len() as f32 };
    if avg > 0.0 { avg } else { 1.0 }
}

/// MGEF: INDX (the effect's id), MEDT (school, base cost, flags, red, green, blue, size, speed, size cap; 36 bytes, which the game reads whole) and
/// BVFX (the static the bolt is).
fn collect_mgef(raw: &mut NpcRaw, body: &[u8]) {
    let (mut index, mut bolt) = (None, Bolt { speed: 1.0, rgb: [255, 255, 255], model: String::new(), ..Default::default() });
    for s in Subs::new(body) {
        match &s.tag {
            b"INDX" if s.data.len() >= 4 => index = Some(i32le(s.data, 0)),
            b"MEDT" if s.data.len() >= 32 => {
                let c = |at| i32le(s.data, at).clamp(0, 255) as u8;
                bolt.rgb = [c(12), c(16), c(20)];
                bolt.speed = f32le(s.data, 28);
                bolt.school = i32le(s.data, 0);
                bolt.base_cost = f32le(s.data, 4);
                bolt.flags = i32le(s.data, 8);
            }
            b"BVFX" => bolt.model = cstring(s.data),
            _ => {}
        }
    }
    if let Some(i) = index {
        // What the game knows of the effect itself (harmful, no attack of an actor's): never in the file.
        bolt.flags |= ordercore::effects::flags(i) as i32;
        raw.tables.mgef.insert(i, bolt);
    }
}

/// CLAS: CLDT's two favored attributes, specialization, then minor and major skills in turn.
/// SKIL: INDX (the skill's number) and SKDT's governing attribute and specialization.
fn collect_class_or_skill(raw: &mut NpcRaw, tag: Tag, body: &[u8]) {
    let (mut id, mut deleted, mut index, mut skill, mut class) = (String::new(), false, None, None, None);
    for s in Subs::new(body) {
        let d = s.data;
        let n = |i: usize| i32le(d, 4 * i).max(0) as usize;
        match &s.tag {
            b"NAME" => id = cstring(d),
            b"DELE" => deleted = true,
            b"CLDT" if d.len() >= 52 => {
                class = Some(ordercore::autocalc::Class {
                    favored: vec![n(0), n(1)],
                    specialization: i32le(d, 8) as i64,
                    minor: (0..5).map(|k| n(3 + 2 * k)).collect(),
                    major: (0..5).map(|k| n(4 + 2 * k)).collect(),
                });
            }
            b"INDX" if d.len() >= 4 => index = Some(n(0)),
            b"SKDT" if d.len() >= 8 => skill = Some(ordercore::autocalc::Skill { attribute: n(0), specialization: i32le(d, 4) as i64 }),
            _ => {}
        }
    }
    if &tag == b"SKIL" {
        if let (Some(i), Some(s)) = (index, skill) {
            raw.tables.skill_defs.insert(i, s);
        }
        return;
    }
    let k = id.to_ascii_lowercase();
    if deleted && !k.is_empty() {
        raw.deleted.push((tag, k));
    } else if let (false, Some(c)) = (k.is_empty(), class) {
        raw.tables.classes.insert(k, c);
    }
}

/// Reads one record of the kinds above into `raw`.
pub fn collect(raw: &mut NpcRaw, tag: Tag, body: &[u8]) {
    if !wants(tag) {
        return;
    }
    if &tag == b"MGEF" {
        collect_mgef(raw, body);
        return;
    }
    if &tag == b"CLAS" || &tag == b"SKIL" {
        collect_class_or_skill(raw, tag, body);
        return;
    }
    let mut id = String::new();
    let mut deleted = false;
    let mut b = BodyPartDef::default();
    let mut r = RaceDef::default();
    let mut n = NpcDef::default();
    let mut w = WearDef { armor: &tag == b"ARMO", weapon: &tag == b"WEAP", clothing: &tag == b"CLOT", tool: matches!(&tag, b"LOCK" | b"PROB"), ..Default::default() };
    let mut levi: Vec<(i32, String)> = Vec::new();
    // SPEL: whether it is an ability, and its effects that matter here.
    let (mut ability, mut effects): (bool, Vec<[i32; 4]>) = (false, Vec::new());
    // SPEL: every effect counted, and the modeled ones with their duration, range and area in feet (a Cast's).
    let (mut effect_count, mut timed): (i32, Vec<[i32; 7]>) = (0, Vec::new());
    // SPEL: the first effect whose range is Target (2): the one a Cast's bolt is made from.
    let mut target: Option<i32> = None;
    // SPEL: every effect's id (a bolt's speed is their MGEF speeds' average).
    let mut fx_ids: Vec<i32> = Vec::new();
    let mut spell = SpellDef::default();
    // ENCH: whether it is a constant-effect one (ENDT type 3).
    let mut constant = false;
    // ENCH: its type, cost and charge.
    let mut endt = [0i32; 3];
    // ALCH: its value.
    let mut potion_value = 0;
    for s in Subs::new(body) {
        match &s.tag {
            b"NAME" => id = cstring(s.data),
            b"DELE" => deleted = true,
            b"MODL" => {
                b.model = cstring(s.data);
                n.model = cstring(s.data);
                w.model = cstring(s.data);
            }
            b"FNAM" => {
                b.race = cstring(s.data);
                r.name = cstring(s.data);
                n.name = cstring(s.data);
            }
            // BODY
            b"BYDT" if s.data.len() >= 4 => {
                b.part = s.data[0];
                b.vampire = s.data[1] != 0;
                b.female = s.data[2] & 1 != 0;
                b.kind = s.data[3];
            }
            // RACE: skill bonuses (56 bytes), attributes (64), then height, weight, flags.
            b"RADT" if s.data.len() >= 140 => {
                r.bonuses = (0..7).map(|k| (i32le(s.data, 8 * k), i32le(s.data, 8 * k + 4))).filter(|b| b.0 >= 0).collect();
                r.attributes = std::array::from_fn(|i| [i32le(s.data, 56 + 8 * i), i32le(s.data, 60 + 8 * i)]);
                r.height = [f32le(s.data, 120), f32le(s.data, 124)];
                r.weight = [f32le(s.data, 128), f32le(s.data, 132)];
                r.beast = i32le(s.data, 136) & 2 != 0;
            }
            // NPC_
            b"RNAM" => n.race = cstring(s.data),
            b"CNAM" if &tag == b"NPC_" => n.class = cstring(s.data),
            b"ANAM" => n.faction = cstring(s.data),
            b"BNAM" if &tag == b"NPC_" => n.head = cstring(s.data),
            b"KNAM" => n.hair = cstring(s.data),
            b"SCRI" => n.script = cstring(s.data),
            b"FLAG" if s.data.len() >= 4 => n.female = i32le(s.data, 0) & 1 != 0,
            b"NPCO" if s.data.len() >= 36 => n.items.push((i32le(s.data, 0), cstring(&s.data[4..36]))),
            b"NPCS" => {
                n.spells.push(cstring(s.data));
                r.spells.push(cstring(s.data));
            }
            b"NPDT" if &tag == b"NPC_" && s.data.len() >= 2 => {
                n.level = i16::from_le_bytes([s.data[0], s.data[1]]) as i32;
                // The full NPDT (52 bytes): level, 8 attributes, 27 skills; the short one is auto-calculated.
                if s.data.len() >= 52 {
                    let mut k = [0u8; 27];
                    k.copy_from_slice(&s.data[10..37]);
                    n.skills = Some(k);
                }
            }
            // SPEL: DATA's type (1 ability), then each effect: id, skill, attribute, range, area, duration, low, high.
            b"SPDT" if &tag == b"SPEL" && s.data.len() >= 4 => {
                ability = i32le(s.data, 0) == 1;
                spell.kind = i32le(s.data, 0);
                if s.data.len() >= 12 {
                    spell.cost = i32le(s.data, 4);
                    spell.flags = i32le(s.data, 8);
                }
            }
            b"ENDT" if &tag == b"ENCH" && s.data.len() >= 4 => {
                constant = i32le(s.data, 0) == 3;
                endt = [i32le(s.data, 0), i32_or(s.data, 4), i32_or(s.data, 8)];
            }
            // ALCH: weight, value, auto-calculate.
            b"ALDT" if &tag == b"ALCH" && s.data.len() >= 8 => potion_value = i32le(s.data, 4),
            b"ENAM" if matches!(&tag, b"ARMO" | b"CLOT" | b"WEAP" | b"BOOK") => w.enchant = cstring(s.data),
            b"ENAM" if matches!(&tag, b"SPEL" | b"ENCH" | b"ALCH") && s.data.len() >= 24 => {
                let id = i16::from_le_bytes([s.data[0], s.data[1]]) as i32;
                effect_count += 1;
                fx_ids.push(id);
                spell.effects.push([id, s.data[2] as i8 as i32, s.data[3] as i8 as i32, i32le(s.data, 4), i32le(s.data, 8), i32le(s.data, 12), i32le(s.data, 16), i32le(s.data, 20)]);
                if target.is_none() && i32le(s.data, 4) == 2 {
                    target = Some(id);
                }
                // Weakness to Magicka (31) and Resist Magicka (93) too: the actor's resistance a Cast's Burden and Drain
                // Attribute are resisted by (cs-ghidra/archive/r31.md).
                if matches!(id, 7 | 8 | 17 | 79 | 31 | 93) {
                    let attr = s.data[3] as i8 as i32;
                    effects.push([id, attr, i32le(s.data, 16), i32le(s.data, 20)]);
                    if matches!(id, 7 | 8) || (matches!(id, 17 | 79) && attr == 0) {
                        timed.push([id, attr, i32le(s.data, 16), i32le(s.data, 20), i32le(s.data, 12), i32le(s.data, 4), i32le(s.data, 8)]);
                    }
                }
            }
            // WEAP: weight, value, the type, health, speed, reach, enchantment points, then chop, slash and thrust
            // (a minimum and a maximum byte each), flags.
            b"WPDT" if s.data.len() >= 10 => {
                w.rank = i32le(s.data, 4);
                w.kind = i16::from_le_bytes([s.data[8], s.data[9]]) as u32;
                if s.data.len() >= 12 {
                    w.health = i16::from_le_bytes([s.data[10], s.data[11]]) as i32;
                }
                if s.data.len() >= 28 {
                    w.speed = f32le(s.data, 12);
                    w.reach = f32le(s.data, 16);
                    w.attack.copy_from_slice(&s.data[22..28]);
                }
                if s.data.len() >= 32 {
                    w.ignores_resist = i32le(s.data, 28) & 1 != 0;
                }
            }
            // LIGH: weight, value, time, radius, colour, flags (2: can be carried).
            b"LHDT" if s.data.len() >= 24 => {
                w.rank = i32le(s.data, 4);
                w.radius = i32le(s.data, 12).max(0) as f32;
                w.colour = [s.data[16], s.data[17], s.data[18]];
                w.torch = i32le(s.data, 20) & 2 != 0;
                w.light = true;
            }
            // LEVI: each entry's item, then its level.
            b"INAM" if &tag == b"LEVI" => levi.push((0, cstring(s.data))),
            b"CNAM" if &tag == b"LEVC" => levi.push((0, cstring(s.data))),
            b"INTV" if &tag == b"LEVI" && s.data.len() >= 2 => {
                if let Some(e) = levi.last_mut() {
                    e.0 = i16::from_le_bytes([s.data[0], s.data[1]]) as i32;
                }
            }
            // ARMO / CLOT
            b"AODT" if s.data.len() >= 24 => {
                w.kind = i32le(s.data, 0) as u32;
                w.rank = i32le(s.data, 20);
                w.health = i32le(s.data, 12);
            }
            b"CTDT" if s.data.len() >= 12 => {
                w.kind = i32le(s.data, 0) as u32;
                w.rank = u16::from_le_bytes([s.data[8], s.data[9]]) as i32;
            }
            b"INDX" if !s.data.is_empty() => w.parts.push((s.data[0], String::new(), String::new())),
            b"BNAM" => {
                if let Some(p) = w.parts.last_mut() {
                    p.1 = cstring(s.data);
                }
            }
            b"CNAM" => {
                if let Some(p) = w.parts.last_mut() {
                    p.2 = cstring(s.data);
                }
            }
            _ => {}
        }
    }
    if id.is_empty() {
        return;
    }
    let k = id.to_ascii_lowercase();
    if deleted {
        raw.deleted.push((tag, k));
        return;
    }
    match &tag {
        b"BODY" => {
            b.id = id;
            raw.tables.bodies.insert(k, b);
        }
        b"RACE" => {
            raw.tables.races.insert(k, r);
        }
        b"NPC_" => {
            n.id = id;
            raw.tables.npcs.insert(k, n);
        }
        b"LEVI" => {
            raw.tables.levi.insert(k, levi);
        }
        b"LEVC" => {
            raw.tables.levc.insert(k, levi.into_iter().map(|e| e.1).collect());
        }
        b"SPEL" => {
            let kept = if ability { Vec::new() } else { timed };
            let others = effect_count - kept.len() as i32;
            raw.tables.spell_effects.insert(k.clone(), (others, kept));
            raw.tables.spell_target.insert(k.clone(), if ability { None } else { target });
            raw.tables.spell_fx.insert(k.clone(), if ability { Vec::new() } else { fx_ids });
            if raw.tables.spells.insert(k.clone(), spell).is_none() {
                raw.tables.spell_order.push(k.clone());
            }
            raw.tables.abilities.insert(k, if ability { effects } else { Vec::new() });
        }
        b"BOOK" => {
            raw.tables.scrolls.insert(k, w.enchant);
        }
        b"ENCH" => {
            let cast = (!constant).then(|| CastDef { kind: endt[0], cost: endt[1], charge: endt[2], effects: spell.effects.clone() });
            raw.tables.castable.insert(k.clone(), cast);
            raw.tables.enchant_fx.insert(k.clone(), if constant { spell.effects } else { Vec::new() });
            raw.tables.enchants.insert(k, if constant { effects } else { Vec::new() });
        }
        b"ALCH" => {
            raw.tables.potions.insert(k, PotionDef { value: potion_value, effects: spell.effects });
        }
        b"CREA" => {
            raw.tables.creature_spells.insert(k, n.spells);
        }
        _ => {
            raw.tables.wear.insert(k, w);
        }
    }
}

/* ---- the assembly --------------------------------------------------------------- */

/// The part references (ESM::PartReferenceType) and the bone each hangs on.
const BONES: [&str; 27] = [
    "Head", "Head", "Neck", "Chest", "Groin", "Groin", "Right Hand", "Left Hand", "Right Wrist",
    "Left Wrist", "Shield Bone", "Right Forearm", "Left Forearm", "Right Upper Arm",
    "Left Upper Arm", "Right Foot", "Left Foot", "Right Ankle", "Left Ankle", "Right Knee",
    "Left Knee", "Right Upper Leg", "Left Upper Leg", "Right Clavicle", "Left Clavicle",
    "Weapon Bone", "Tail",
];
const PRT_HEAD: usize = 0;
const PRT_HAIR: usize = 1;

/// A skin body part's mesh part, and the part references it fills.
fn skin_prts(part: u8) -> &'static [usize] {
    match part {
        2 => &[2],
        3 => &[3],
        4 => &[4],
        5 => &[6, 7],
        6 => &[8, 9],
        7 => &[11, 12],
        8 => &[13, 14],
        9 => &[15, 16],
        10 => &[17, 18],
        11 => &[19, 20],
        12 => &[21, 22],
        13 => &[23, 24],
        14 => &[26],
        _ => &[],
    }
}

/// OpenMW's equipment slots that show, in `NpcAnimation::updateParts`' order, with
/// their base priorities: robe, skirt, helmet, cuirass, greaves, left and right
/// pauldron, boots, left and right gauntlet, shirt, pants, the shield.
const SLOTS: [(u8, i32); 13] =
    [(0, 11), (1, 3), (2, 0), (3, 0), (4, 0), (5, 0), (6, 0), (7, 0), (8, 0), (9, 0), (10, 0), (11, 0), (12, 0)];

/// The slot (index into `SLOTS`) an item goes in, when it shows at all.
fn slot_of(w: &WearDef) -> Option<u8> {
    if w.weapon || w.torch || w.light || w.tool {
        return None;
    }
    if w.armor {
        match w.kind {
            0 => Some(2),
            1 => Some(3),
            2 => Some(5),
            3 => Some(6),
            4 => Some(4),
            5 => Some(7),
            6 | 9 => Some(8),
            7 | 10 => Some(9),
            8 => Some(12),
            _ => None,
        }
    } else {
        match w.kind {
            0 => Some(11),
            1 => Some(7),
            2 => Some(10),
            4 => Some(0),
            5 => Some(9),
            6 => Some(8),
            7 => Some(1),
            _ => None,
        }
    }
}

fn load(vfs: &Vfs, model: &str) -> Option<Vec<u8>> {
    let loc = vfs.resolve_mesh(model).or_else(|| vfs.resolve(model))?;
    vfs.load(&loc)
}

/// Where `model` resolves in this setup, as a cache key: a different file behind the
/// same name (another load order, a replacer switched on) is a different key.
fn loc_key(vfs: &Vfs, model: &str) -> String {
    match vfs.resolve_mesh(model).or_else(|| vfs.resolve(model)) {
        // Archive indexes are local to one VFS; the path identifies the actual archive.
        Some(l) => l.ident(vfs),
        None => String::new(),
    }
}

/* Every NPC in a cell used to read its skeleton and the idle `.kf` beside it (the whole
   of xbase_anim.kf, a few megabytes of keys) and every body part file afresh: a town of
   a hundred and fifty people parsed the same half-dozen files a hundred and fifty times
   over, and the cell's load crawled. Read once per file as it resolves, and shared. */
type Cache<T> = std::sync::Mutex<HashMap<String, std::sync::Arc<T>>>;
static SKELETONS: std::sync::OnceLock<Cache<Option<(nif::Skeleton, Option<[Option<(f32, f32)>; 4]>)>>> = std::sync::OnceLock::new();
static PART_FILES: std::sync::OnceLock<Cache<Option<Vec<DrawPart>>>> = std::sync::OnceLock::new();

fn cached<T>(cell: &'static std::sync::OnceLock<Cache<T>>, key: String, make: impl FnOnce() -> T) -> std::sync::Arc<T> {
    let map = cell.get_or_init(Default::default);
    if let Some(v) = map.lock().ok().and_then(|m| m.get(&key).cloned()) {
        return v;
    }
    // Made outside the lock: two threads may both read a file once, which is harmless.
    let v = std::sync::Arc::new(make());
    if let Ok(mut m) = map.lock() {
        // A few hundred files at most in any setup; cleared if it ever grows past that
        // (a long session through many load orders).
        if m.len() > 4096 {
            m.clear();
        }
        m.insert(key, v.clone());
    }
    v
}

/// A body part file's skinned draw parts, read once per file.
fn part_file(vfs: &Vfs, model: &str) -> std::sync::Arc<Option<Vec<DrawPart>>> {
    let key = loc_key(vfs, model);
    if key.is_empty() {
        return std::sync::Arc::new(None);
    }
    cached(&PART_FILES, key, || load(vfs, model).and_then(|b| nif::read_parts_skinned(&b)))
}

/// Whether an NPC is of a beast race: its race's RADT flag 2 (Argonian and Khajiit in Morrowind.esm). An unknown
/// race is not.
fn is_beast(t: &NpcTables, npc: &NpcDef) -> bool {
    t.races.get(&npc.race.to_ascii_lowercase()).map(|r| r.beast).unwrap_or(false)
}

/// Who a mesh path (`__npc/...`) names, as its record or, after `look`, its options have it.
pub fn def_of<'a>(t: &'a NpcTables, id: &str, opts: &NpcOpts) -> Option<std::borrow::Cow<'a, NpcDef>> {
    let record = t.npcs.get(&id.to_ascii_lowercase());
    let Some(l) = &opts.look else {
        let Some(roll) = &opts.roll else { return record.map(std::borrow::Cow::Borrowed) };
        return record.map(|r| {
            let items = rolled_items(t, r.items.iter().map(|(n, i)| (i.as_str(), *n)), roll).into_iter().map(|(i, n)| (n, i)).collect();
            std::borrow::Cow::Owned(NpcDef { items, ..r.clone() })
        });
    };
    Some(std::borrow::Cow::Owned(NpcDef {
        race: l.race.clone(),
        female: l.female,
        head: l.head.clone(),
        hair: l.hair.clone(),
        items: opts.worn.iter().flatten().map(|i| (1, i.clone())).collect(),
        id: String::new(),
        model: if opts.first { FIRST[l.female as usize].to_string() } else { record.map(|r| r.model.clone()).unwrap_or_default() },
        ..record.cloned().unwrap_or_default()
    }))
}

/// Which of the shared animation files an NPC plays by.
pub fn person(t: &NpcTables, npc: &NpcDef) -> crate::models::Person {
    crate::models::Person { beast: is_beast(t, npc), female: npc.female, argonian: npc.race.eq_ignore_ascii_case("argonian"), first: is_first(npc) }
}

/// [`person`] and the NPC's own model for a mesh path; the man's files when nothing is known of it.
pub fn person_of(t: &NpcTables, path: &str) -> Option<(crate::models::Person, String)> {
    let (id, opts) = npc_request(path)?;
    Some(def_of(t, id, &opts).map(|n| (person(t, &n), if is_first(&n) { String::new() } else { n.model.clone() })).unwrap_or_default())
}

/// The first-person skeletons (PickNpcAnimationFileName 0x4d5df0: by sex only, a beast's too).
const FIRST: [&str; 2] = ["base_anim.1st.nif", "base_anim_female.1st.nif"];

/// Whether [`def_of`] made the player's body for the first person: it stands on a first-person skeleton.
fn is_first(npc: &NpcDef) -> bool {
    npc.id.is_empty() && FIRST.contains(&npc.model.as_str())
}

/// The animation file an NPC stands on, in the game's order (PickNpcAnimationFileName 0x4d5df0,
/// cs-ghidra/archive/r44_anim.md 3b): the record's own model when it names one, else a beast race's
/// `base_animKnA.nif`, else `base_anim.nif` or, for a woman, `base_anim_female.nif` (the names the
/// settings give, [`crate::models::Models::skeleton`]). The game puts a woman's file over the man's
/// (groups hers lacks come from his); here her file is read alone.
fn anim_file(t: &NpcTables, npc: &NpcDef, beast: bool) -> String {
    if !npc.model.is_empty() {
        npc.model.clone()
    } else {
        t.models.skeleton(beast, npc.female).to_string()
    }
}

/// The skeleton an NPC stands on, with the idle bound when there is one, read once per
/// skeleton file and `.kf` pair.
fn skeleton(t: &NpcTables, vfs: &Vfs, npc: &NpcDef, beast: bool, group: Option<&str>) -> Option<std::sync::Arc<Option<(nif::Skeleton, Option<[Option<(f32, f32)>; 4]>)>>> {
    let base = anim_file(t, npc, beast);
    let twin = crate::world::x_twin(vfs, &base);
    let file = twin.clone().unwrap_or_else(|| base.clone());
    let kf_of = |p: &str| p.rfind('.').map(|d| format!("{}.kf", &p[..d])).unwrap_or_default();
    let shared = t.models.xbase(beast, npc.female);
    let key = format!(
        "{}|{}|{}|{}|{}",
        loc_key(vfs, &file),
        loc_key(vfs, &base),
        twin.as_deref().map(|p| loc_key(vfs, &kf_of(p))).unwrap_or_default(),
        loc_key(vfs, &shared.1.map(str::to_string).unwrap_or_else(|| kf_of(shared.0))),
        group.and_then(crate::anim::parse_spec).map(|s| crate::anim::spec_groups(&s)).unwrap_or_default()
    );
    let s = cached(&SKELETONS, key, || skeleton_read(t, vfs, npc, beast, group));
    if s.is_some() { Some(s) } else { None }
}

/// [`skeleton`], read from the files.
fn skeleton_read(t: &NpcTables, vfs: &Vfs, npc: &NpcDef, beast: bool, group: Option<&str>) -> Option<(nif::Skeleton, Option<[Option<(f32, f32)>; 4]>)> {
    let base = anim_file(t, npc, beast);
    let twin = crate::world::x_twin(vfs, &base);
    let file = twin.clone().unwrap_or_else(|| base.clone());
    let bytes = load(vfs, &file).or_else(|| load(vfs, &base))?;
    // The idle: from the `.kf` beside the skeleton, else the shared one for the kind.
    let mut kf = twin.as_deref().and_then(|p| crate::models::kf_beside(vfs, p)).filter(|k| k.idle().is_some());
    if kf.is_none() && is_first(npc) {
        kf = crate::models::idle_source(t.models.person_kfs(vfs, person(t, npc), None));
    }
    if kf.is_none() {
        kf = t.models.xbase_kf(vfs, beast, npc.female).filter(|k| k.idle().is_some());
    }
    /* Wraithguard: the groups a script plays (`crate::anim`, the spec in `group=`): laid out
       from the skeleton's own `.kf` when it has the first group named, else from the shared
       one. The windows go back with the skeleton; `assemble` times the parts by them and the
       spec's own start times, which are not part of the cache's key. */
    if let Some(slots) = group.and_then(crate::anim::parse_spec) {
        let named = slots.iter().find(|s| !s.group.is_empty()).map(|s| s.group.clone()).unwrap_or_default();
        let own = twin.as_deref().and_then(|p| crate::models::kf_beside(vfs, p)).filter(|k| k.clip(&named).is_some());
        let base = own.or_else(|| t.models.xbase_kf(vfs, beast, npc.female)).or(kf.clone());
        if let Some(base) = base {
            let w = crate::anim::windows(&base, &slots);
            if let Some(lk) = crate::anim::layout(&base, &w) {
                return nif::Skeleton::read(&bytes, Some(&lk)).map(|s| (s, Some(w)));
            }
        }
    }
    nif::Skeleton::read(&bytes, kf.as_ref()).map(|s| (s, None))
}

/// Picks the body part id for each part reference: what the NPC wears first, then its
/// head, hair and skin wherever nothing covers. An empty id is a reserved, bare place.
#[cfg(test)]
fn choose(t: &NpcTables, npc: &NpcDef, beast: bool) -> [Option<String>; 27] {
    choose_kit(t, npc, beast, None, false).chosen
}

/// A leveled item list as one item: the entry of the highest level the NPC has reached
/// (the lowest when it has reached none), followed through lists inside lists. The
/// game rolls this when the NPC is first met; the viewer takes the same pick every time.
pub fn level_item<'a>(t: &'a NpcTables, id: &'a str, level: i32) -> Option<&'a str> {
    let mut at = id;
    for _ in 0..8 {
        let Some(list) = t.levi.get(&at.to_ascii_lowercase()) else { return Some(at) };
        let fit = list.iter().filter(|(l, _)| *l <= level.max(1)).max_by_key(|(l, _)| *l);
        let pick = fit.or_else(|| list.iter().min_by_key(|(l, _)| *l))?;
        at = &pick.1;
    }
    None
}

/// What an NPC is dressed in: the body part for each place, and what it carries.
struct Kit<'a> {
    chosen: [Option<String>; 27],
    /// The item that put each place's part there (an armour piece's or garment's id), for the inventory figure's click.
    by: [Option<String>; 27],
    /// The ids of the shield, the weapon and the torch below.
    shield_id: Option<String>,
    weapon_id: Option<String>,
    torch_id: Option<String>,
    /// A shield's own mesh, when the shield names no body parts.
    shield: Option<&'a WearDef>,
    weapon: Option<&'a WearDef>,
    torch: Option<&'a WearDef>,
}

/// Whether the NPC is a vampire: one of its spells is a vampirism ability (the base
/// game's `Vampire Attributes`, and every clan's).
fn is_vampire(npc: &NpcDef) -> bool {
    npc.spells.iter().any(|s| s.to_ascii_lowercase().starts_with("vampire"))
}

/// The light an NPC holds out in its left hand: its first light ([`choose_kit`]) when the page says it is dark
/// (`night`), whatever its race - 0x524e40 has no race test, so the beast races carry one too
/// (cs-ghidra/archive/r69_open_rows.md).
fn held_torch<'a>(kit: &Kit<'a>, opts: &NpcOpts) -> Option<&'a WearDef> {
    kit.torch.filter(|_| opts.night)
}

/// [`choose`], and the shield, weapon and torch the NPC carries.
///
/// `worn`: what the game's auto-equip pass leaves on the NPC (the program's `auto_equip`, cs-ghidra/archive/r27.md 2 and cs-ghidra/archive/r37.md 3:
/// armour by its rating against the NPC's armour skill, clothing by value, the weapon by its best weapon skill and its
/// strongest attack), passed in as item ids: the NPC is drawn in exactly those. `None` (an auto-calculated NPC, whose
/// skills the game works out from its class and level): the best item of each slot by rating or value, and the most
/// valuable weapon. Either way a shield is not drawn beside a two-handed weapon, a bow or a crossbow.
///
/// `first`: the player's body in the first person, each part put through [`first_part`]. A place whose first-person part
/// is not there keeps what lies under it, as the game's layers do.
fn choose_kit<'a>(t: &'a NpcTables, npc: &'a NpcDef, beast: bool, worn: Option<&[String]>, first: bool) -> Kit<'a> {
    let shown = |prt: usize, id: &str| if first { first_part(t, prt, id) } else { Some(id.to_string()) };
    let mut chosen: [Option<String>; 27] = Default::default();
    let mut prio = [0i32; 27];
    // The best item per slot, the best weapon and the first torch.
    let mut best: [Option<&WearDef>; 13] = Default::default();
    let mut best_id: [Option<String>; 13] = Default::default();
    let mut by: [Option<String>; 27] = Default::default();
    let (mut weapon, mut torch): (Option<&WearDef>, Option<&WearDef>) = (None, None);
    let (mut weapon_id, mut torch_id): (Option<String>, Option<String>) = (None, None);
    let on = |id: &str| worn.is_none_or(|w| w.iter().any(|x| x.eq_ignore_ascii_case(id)));
    for (count, item) in &npc.items {
        if *count == 0 {
            continue;
        }
        let Some(item) = level_item(t, item, npc.level) else { continue };
        let Some(w) = t.wear.get(&item.to_ascii_lowercase()) else { continue };
        // Arrows and bolts are not held; a thrown weapon is.
        if w.weapon && w.kind != 12 && w.kind != 13 && on(item) && (worn.is_some() || weapon.map(|c| w.rank > c.rank).unwrap_or(true)) {
            weapon = Some(w);
            weapon_id = Some(item.to_string());
        }
        if w.tool && worn.is_some() && npc.id.is_empty() && on(item) && weapon.is_none() {
            weapon = Some(w);
            weapon_id = Some(item.to_string());
        }
        // The game takes the FIRST light in inventory order (cs-ghidra/archive/r30.md 5), not the best one, and in the unpatched
        // game a light that cannot be carried too (the Can Carry test is the Morrowind Code Patch's fix 134; cs-ghidra/archive/r33.md).
        if (w.light || w.torch) && torch.is_none() {
            torch = Some(w);
            torch_id = Some(item.to_string());
        }
        let Some(slot) = slot_of(w) else { continue };
        if worn.is_some() {
            // The pass's own choice: worn or not (it has settled the beast's parts and the pairs that exclude each other).
            if on(item) && (w.armor || w.clothing) {
                best[slot as usize] = Some(w);
                best_id[slot as usize] = Some(item.to_string());
            }
            continue;
        }
        // The beast races wear no boots (OpenMW: they cannot).
        if beast && slot == 7 {
            continue;
        }
        let cur = &mut best[slot as usize];
        if cur.map(|c| w.rank > c.rank).unwrap_or(true) {
            *cur = Some(w);
            best_id[slot as usize] = Some(item.to_string());
        }
    }
    // A weapon in both hands, or a bow: the game takes the shield off (cs-ghidra/archive/r37.md 3).
    if weapon.is_some_and(WearDef::two_handed) {
        best[12] = None;
        best_id[12] = None;
    }
    for (slot, base) in SLOTS {
        let Some(w) = best[slot as usize] else { continue };
        let p = ((base + 1) << 1) + if w.armor { 1 } else { 0 };
        for (prt, male, female) in &w.parts {
            let prt = *prt as usize;
            if prt >= 27 || p <= prio[prt] {
                continue;
            }
            let id = if npc.female && !female.is_empty() { female } else { male };
            let Some(id) = shown(prt, id) else { continue };
            prio[prt] = p;
            chosen[prt] = Some(id);
            by[prt] = best_id[slot as usize].clone();
        }
    }
    // Head and hair, from the record - a vampire's head from the race's vampire part.
    if !first && prio[PRT_HEAD] < 1 && is_vampire(npc) {
        let race = npc.race.to_ascii_lowercase();
        for want_female in [npc.female, false] {
            if let Some(b) = t.bodies.values().find(|b| {
                b.vampire && b.part == 0 && b.female == want_female && b.race.to_ascii_lowercase() == race
            }) {
                chosen[PRT_HEAD] = Some(b.id.clone());
                prio[PRT_HEAD] = 1;
                break;
            }
        }
    }
    if !first && prio[PRT_HEAD] < 1 && !npc.head.is_empty() {
        chosen[PRT_HEAD] = Some(npc.head.clone());
        prio[PRT_HEAD] = 1;
    }
    if !first && prio[PRT_HAIR] < 1 && !npc.hair.is_empty() {
        chosen[PRT_HAIR] = Some(npc.hair.clone());
        prio[PRT_HAIR] = 1;
    }
    // The race's skin: the NPC's sex where the race has the part, the man's otherwise.
    let race = npc.race.to_ascii_lowercase();
    for want_female in [npc.female, false] {
        for b in t.bodies.values() {
            if b.kind != 0 || b.vampire || b.female != want_female || b.race.to_ascii_lowercase() != race {
                continue;
            }
            if b.id.to_ascii_lowercase().ends_with("1st") {
                continue;
            }
            for &prt in skin_prts(b.part) {
                if prio[prt] < 1 {
                    let Some(id) = shown(prt, &b.id) else { continue };
                    prio[prt] = 1;
                    chosen[prt] = Some(id);
                }
            }
        }
    }
    let shield = best[12].filter(|w| w.parts.is_empty());
    let shield_id = shield.and(best_id[12].clone());
    Kit { chosen, by, shield, shield_id, weapon, weapon_id, torch, torch_id }
}

/// What a body part becomes in the first person (`setBodyPartForItem` 0x473cb0, cs-ghidra/archive/r62_first_person.md 4): the chest
/// and the hands are another record, the part's ID with `.1st`; the arms and the shield stay; nothing else shows. `None`:
/// it is not put on. An empty ID (an item that bares a place) stays one.
fn first_part(t: &NpcTables, prt: usize, id: &str) -> Option<String> {
    match prt {
        3 | 6 | 7 if id.is_empty() => Some(String::new()),
        3 | 6 | 7 => Some(format!("{id}.1st")).filter(|i| t.bodies.contains_key(&i.to_ascii_lowercase())),
        8..=14 => Some(id.to_string()),
        _ => None,
    }
}

/// Where a weapon hangs when it is not drawn - OpenMW's sheathing bones, which only a
/// skeleton made for weapon sheathing has - by WPDT type.
fn sheath_bone(kind: u32) -> Option<&'static str> {
    Some(match kind {
        0 => "Bip01 ShortBladeOneHand",
        1 => "Bip01 LongBladeOneHand",
        2 => "Bip01 LongBladeTwoClose",
        3 => "Bip01 BluntOneHand",
        4 => "Bip01 BluntTwoClose",
        5 => "Bip01 BluntTwoWide",
        6 => "Bip01 SpearTwoWide",
        7 => "Bip01 AxeOneHand",
        8 => "Bip01 AxeTwoClose",
        9 => "Bip01 MarksmanBow",
        10 => "Bip01 MarksmanCrossbow",
        11 => "Bip01 MarksmanThrown",
        _ => return None,
    })
}

/// `model` with `_sh` before its extension: a weapon's scabbard.
fn sheath_of(model: &str) -> String {
    match model.rfind('.') {
        Some(d) => format!("{}_sh{}", &model[..d], &model[d..]),
        None => format!("{model}_sh"),
    }
}

/// The NPC `id` as draw parts, in its own space (feet at the origin, facing +Y), or
/// `None` when the load order does not define it or nothing of it could be read.
pub fn assemble(t: &NpcTables, vfs: &Vfs, id: &str, opts: NpcOpts) -> Option<Assembled> {
    let npc = def_of(t, id, &opts)?;
    let npc: &NpcDef = &npc;
    let race = t.races.get(&npc.race.to_ascii_lowercase());
    let beast = is_beast(t, npc);
    let skel_read = skeleton(t, vfs, npc, beast, opts.group.as_deref())?;
    let (skel, windows) = skel_read.as_ref().as_ref()?;
    let skel: &nif::Skeleton = skel;
    let kit = choose_kit(t, npc, beast, opts.worn.as_deref(), opts.first);
    let chosen = &kit.chosen;
    let mut systems: Vec<nif::ParticleSystem> = Vec::new();

    let mut out: Vec<DrawPart> = Vec::new();
    // A file already used for a place, with the shapes taken from it: a race's skins file
    // serves a dozen places, and each shape in it is drawn once.
    let mut taken: Vec<(String, String)> = Vec::new();
    for (prt, body) in chosen.iter().enumerate() {
        let Some(body) = body else { continue };
        // The item that put it there, on each part it adds (`DrawPart::item`): the inventory figure's click takes it off.
        let by = kit.by[prt].clone().unwrap_or_default();
        if body.is_empty() {
            continue;
        }
        let Some(def) = t.bodies.get(&body.to_ascii_lowercase()) else { continue };
        if def.model.is_empty() {
            continue;
        }
        let key = def.model.to_ascii_lowercase();
        let file = part_file(vfs, &def.model);
        let Some(parts) = file.as_ref().clone() else { continue };
        let bone = BONES[prt];
        let skinned = parts.iter().any(|p| p.skin.is_some());
        if skinned {
            let filter = format!("tri {}", bone.to_ascii_lowercase());
            let mut pick: Vec<DrawPart> = parts
                .iter()
                .filter(|p| p.skin.is_some() && p.name.to_ascii_lowercase().starts_with(&filter))
                .cloned()
                .collect();
            /* A file for one place whose shapes are named otherwise: all of its skinned
               shapes. Not a file that names its shapes by place (a race's skins file):
               there, a place it has no shape for is simply not in it. */
            let by_place = parts.iter().any(|p| {
                let n = p.name.to_ascii_lowercase();
                BONES.iter().any(|b| n.starts_with(&format!("tri {}", b.to_ascii_lowercase())))
            });
            if pick.is_empty() && !by_place {
                pick = parts.iter().filter(|p| p.skin.is_some()).cloned().collect();
            }
            for mut p in pick {
                let tag = (key.clone(), p.name.to_ascii_lowercase());
                if taken.contains(&tag) {
                    continue;
                }
                taken.push(tag);
                p.morph = None;
                p.item = by.clone();
                nif::bind_to_skeleton(&mut p, skel);
                out.push(p);
            }
        } else {
            let tag = (key.clone(), bone.to_string());
            if taken.contains(&tag) {
                continue;
            }
            taken.push(tag);
            for mut p in parts {
                // The head keeps its face morph: its blink and its talk (`MorphAnim::marks`, 18_cellpreview.js `WgBlink`).
                if prt != 0 {
                    p.morph = None;
                }
                p.item = by.clone();
                if nif::attach_to_bone(&mut p, skel, bone, bone.starts_with("Left")) {
                    out.push(p);
                }
            }
        }
    }
    // Carried: a mesh of its own on a bone, with its particle systems (a torch's flame).
    let mut carry = |model: &str, bone: &str, item: &Option<String>, out: &mut Vec<DrawPart>| -> bool {
        let Some(buf) = load(vfs, model) else { return false };
        let Some(parts) = nif::read_parts_skinned(&buf) else { return false };
        let mut any = false;
        for mut p in parts {
            p.morph = None;
            p.item = item.clone().unwrap_or_default();
            if nif::attach_to_bone(&mut p, skel, bone, false) {
                out.push(p);
                any = true;
            }
        }
        let mut sys = nif::parse_particles(&buf);
        if any && nif::attach_systems(&mut sys, skel, bone) {
            systems.extend(sys);
        }
        any
    };
    /* The left hand: a torch when the page says it is dark (`night`: the game's NPCs take the first light out
       when it is dark - a room's ambient under 0.8 at any hour, out of doors 20:00-6:00 under a dim weather; the page
       decides, 18_cellpreview.js `npcTorchOut`), in place of the shield; else the shield's own mesh when its armour
       names no body parts. The beast races carry one too: 0x524e40 has no race test (cs-ghidra/archive/r69_open_rows.md). */
    let torch = held_torch(&kit, &opts);
    let mut light: Option<CarriedLight> = None;
    match (torch, kit.shield) {
        (Some(w), _) if !w.model.is_empty() => {
            /* And its light, as OpenMW gives a carried light: the LIGH record's radius
               and colour, at the mesh's AttachLight (its origin when it has none), on the
               hand's bone as the flame is. */
            if carry(&w.model, BONES[10], &kit.torch_id, &mut out) && w.radius > 0.0 {
                let local = load(vfs, &w.model).and_then(|b| nif::read_for_draw(&b, None)).and_then(|r| r.attach).unwrap_or([0.0; 3]);
                if let Some(at) = nif::bone_point(skel, BONES[10], local) {
                    light = Some(CarriedLight { at, colour: w.colour.map(|c| c as f32 / 255.0), radius: w.radius });
                }
            }
        }
        (_, Some(w)) if chosen[10].is_none() && !w.model.is_empty() => {
            carry(&w.model, BONES[10], &kit.shield_id, &mut out);
        }
        _ => {}
    }
    // The weapon: in the hand when drawn; else in its sheath, where the skeleton has one.
    if let Some(w) = kit.weapon.filter(|w| !w.model.is_empty()) {
        if opts.drawn {
            carry(&w.model, BONES[25], &kit.weapon_id, &mut out);
        } else if let Some(bone) = sheath_bone(w.kind).filter(|_| !w.tool).filter(|b| skel.bone(b, nif::identity()).is_some()) {
            let scabbard = sheath_of(&w.model);
            if !carry(&scabbard, bone, &kit.weapon_id, &mut out) {
                carry(&w.model, bone, &kit.weapon_id, &mut out);
            }
        }
    }
    if out.is_empty() {
        return None;
    }
    if opts.first {
        let mut eye = DrawPart { name: CAMERA_PART.into(), pos: vec![0.0; 9], nrm: vec![0.0; 9], uv: vec![0.0; 6], idx: vec![0, 1, 2], ..Default::default() };
        if nif::attach_to_bone(&mut eye, skel, "Camera", false) || nif::attach_to_bone(&mut eye, skel, "Head", false) {
            out.push(eye);
        }
    }
    // The race's size for the sex: weight across, height up. The first-person body has none (r62 1: its rotation is set
    // whole each frame, with no size in it).
    if let Some(r) = race.filter(|_| !opts.first) {
        let i = if npc.female { 1 } else { 0 };
        let (w, h) = (r.weight[i], r.height[i]);
        if w > 0.0 && h > 0.0 && ((w - 1.0).abs() > 1e-3 || (h - 1.0).abs() > 1e-3) {
            let m = [w, 0., 0., 0., w, 0., 0., 0., h, 0., 0., 0.];
            for p in &mut out {
                nif::prepend_transform(p, &m, 1.0);
            }
            nif::prepend_systems(&mut systems, &m, 1.0);
            if let Some(l) = light.as_mut() {
                l.at = [l.at[0] * w, l.at[1] * w, l.at[2] * h];
            }
        }
    }
    // The groups a script plays: each bone's link on its group's clock (`crate::anim::retime`).
    if let (Some(w), Some(slots)) = (windows, opts.group.as_deref().and_then(crate::anim::parse_spec)) {
        crate::anim::retime(&mut out, &crate::anim::bands(w, &slots));
    }
    Some(Assembled { parts: out, systems, light })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn npc_cache_distinguishes_archive_zero_in_different_installs() {
        fn setup(path: &str, value: u8) -> Vfs {
            // One-file Morrowind BSA: file table, name offset, name, hash, payload.
            let name = b"meshes\\body.nif\0";
            let mut bytes = Vec::new();
            for n in [0x100u32, 12 + name.len() as u32, 1, 1, 0, 0] {
                bytes.extend_from_slice(&n.to_le_bytes());
            }
            bytes.extend_from_slice(name);
            bytes.extend_from_slice(&[0; 8]);
            bytes.push(value);
            Vfs { archives: vec![crate::bsa::Bsa::parse(std::path::Path::new(path), bytes).unwrap()], ..Default::default() }
        }
        let old = setup("old/install.bsa", 1);
        let new = setup("new/install.bsa", 2);
        let old_key = loc_key(&old, "body.nif");
        let new_key = loc_key(&new, "body.nif");
        assert!(!old_key.is_empty());
        assert_ne!(old_key, new_key);
        static FILES: std::sync::OnceLock<Cache<Vec<u8>>> = std::sync::OnceLock::new();
        let current = cached(&FILES, new_key.clone(), || load(&new, "body.nif").unwrap());
        // An outgoing request finishes after the incoming install has cached its file.
        cached(&FILES, old_key, || load(&old, "body.nif").unwrap());
        assert_eq!(cached(&FILES, new_key, || panic!("must be cached")).as_slice(), &[2]);
        assert_eq!(current.as_slice(), &[2]);
    }

    /* The animation file by race and sex, as PickNpcAnimationFileName has it (cs-ghidra/archive/r44_anim.md 3b): a beast
       race (RADT flag 2: Argonian, Khajiit) stands on base_animKnA whatever its sex; a record's own model comes first. */
    #[test]
    fn a_beast_race_stands_on_base_anim_kna() {
        let rec = |subs: &[(&[u8; 4], Vec<u8>)]| subs.iter().flat_map(|(t, d)| sub(t, d)).collect::<Vec<u8>>();
        let radt = |flags: i32| {
            let mut d = vec![0u8; 140];
            d[136..140].copy_from_slice(&flags.to_le_bytes());
            d
        };
        let mut raw = NpcRaw::default();
        collect(&mut raw, *b"RACE", &rec(&[(b"NAME", b"Argonian\0".to_vec()), (b"RADT", radt(3))]));
        collect(&mut raw, *b"RACE", &rec(&[(b"NAME", b"Khajiit\0".to_vec()), (b"RADT", radt(3))]));
        collect(&mut raw, *b"RACE", &rec(&[(b"NAME", b"Dark Elf\0".to_vec()), (b"RADT", radt(1))]));
        let npc = |race: &str, female: bool, model: &str| NpcDef { race: race.into(), female, model: model.into(), ..Default::default() };
        let t = &raw.tables;
        let file = |n: &NpcDef| anim_file(t, n, is_beast(t, n)).to_ascii_lowercase();
        assert!(is_beast(t, &npc("argonian", false, "")) && is_beast(t, &npc("KHAJIIT", true, "")) && !is_beast(t, &npc("Dark Elf", false, "")) && !is_beast(t, &npc("nobody", false, "")));
        assert_eq!(file(&npc("Argonian", false, "")), "base_animkna.nif");
        assert_eq!(file(&npc("Khajiit", true, "")), "base_animkna.nif");
        assert_eq!(file(&npc("Dark Elf", false, "")), "base_anim.nif");
        assert_eq!(file(&npc("Dark Elf", true, "")), "base_anim_female.nif");
        assert_eq!(file(&npc("Argonian", false, "own\\anim.nif")), "own\\anim.nif");
    }

    /// The first person's parts (cs-ghidra/archive/r62_first_person.md 4).
    #[test]
    fn the_first_person_wears_its_own_chest_and_hands_and_no_head_or_legs() {
        let mut t = NpcTables::default();
        let mut body = |id: &str, part: u8, kind: u8| {
            t.bodies.insert(id.to_ascii_lowercase(), BodyPartDef { id: id.into(), model: id.into(), race: "Breton".into(), part, kind, ..Default::default() });
        };
        for (id, part) in [("skin_chest", 3), ("skin_hand", 5), ("skin_arm", 8), ("skin_leg", 12), ("head", 0), ("skin_hand.1st", 5), ("skin_chest.1st", 3)] {
            body(id, part, 0);
        }
        body("shirt", 3, 1);
        body("glove", 5, 2);
        body("glove.1st", 5, 2);
        t.wear.insert("shirt".into(), WearDef { clothing: true, kind: 2, parts: vec![(3, "shirt".into(), String::new()), (11, "sleeve".into(), String::new())], ..Default::default() });
        t.wear.insert("gauntlet".into(), WearDef { armor: true, kind: 6, parts: vec![(7, "glove".into(), String::new())], ..Default::default() });
        let (id, opts) = npc_request("__npc/player?look&race=Breton&first&head=head&worn=shirt|gauntlet").unwrap();
        assert!(opts.first && !npc_request("__npc/player?first").unwrap().1.first, "only after look");
        let npc = def_of(&t, id, &opts).unwrap();
        assert!(is_first(&npc) && person(&t, &npc).first && anim_file(&t, &npc, false) == "base_anim.1st.nif");
        let kit = choose_kit(&t, &npc, false, opts.worn.as_deref(), true);
        // Each place an item fills is tagged with the item, for the inventory figure's click; the skin's are not.
        assert_eq!((kit.by[3].as_deref(), kit.by[7].as_deref(), kit.by[6].as_deref()), (None, Some("gauntlet"), None));
        let c = kit.chosen;
        let at = |i: usize| c[i].as_deref();
        assert_eq!(at(3), Some("skin_chest.1st"), "the shirt has no first-person chest: the skin's shows");
        assert_eq!((at(6), at(7)), (Some("skin_hand.1st"), Some("glove.1st")));
        assert_eq!((at(11), at(13)), (Some("sleeve"), Some("skin_arm")));
        assert_eq!((at(0), at(21)), (None, None));
    }

    #[test]
    fn a_look_name_gives_the_animations_its_race_and_sex() {
        let mut t = NpcTables::default();
        t.races.insert("argonian".into(), RaceDef { beast: true, ..Default::default() });
        t.npcs.insert("player".into(), NpcDef { race: "Dark Elf".into(), ..Default::default() });
        let who = |p: &str| person_of(&t, p).unwrap().0;
        let p = who("__npc/player?look&race=Argonian&f&worn=a|b&drawn");
        assert!(p.beast && p.female && p.argonian && !p.first);
        assert!(who("__npc/player?look&race=Breton&f").female && !who("__npc/player").female && !who("__npc/nobody").beast);
        assert!(person_of(&t, "meshes/a.nif").is_none());
    }

    /* What the auto-equip pass and the constant effects need (cs-ghidra/archive/r27.md 2 and 5): an NPC's
       27 skills from a full NPDT (none from the short, auto-calculated one), a race's abilities, a
       clothing record's flag, and an ability's Burden, Feather, Fortify and Drain effects. */
    #[test]
    fn skills_abilities_and_the_clothing_flag_are_read() {
        let rec = |subs: &[(&[u8; 4], Vec<u8>)]| subs.iter().flat_map(|(t, d)| sub(t, d)).collect::<Vec<u8>>();
        let mut npdt = vec![0u8; 52];
        npdt[0] = 7;
        npdt[10 + 17] = 44; // Unarmored
        npdt[10 + 21] = 60; // Light Armor
        let mut raw = NpcRaw::default();
        collect(&mut raw, *b"NPC_", &rec(&[(b"NAME", b"ulf\0".to_vec()), (b"NPDT", npdt), (b"CNAM", b"Guard\0".to_vec())]));
        collect(&mut raw, *b"NPC_", &rec(&[(b"NAME", b"auto\0".to_vec()), (b"NPDT", vec![0u8; 12])]));
        let ulf = &raw.tables.npcs["ulf"];
        assert_eq!((ulf.level, ulf.class.as_str()), (7, "Guard"));
        let sk = ulf.skills.unwrap();
        assert_eq!((sk[17], sk[21], sk[2]), (44, 60, 0));
        assert!(raw.tables.npcs["auto"].skills.is_none());

        collect(&mut raw, *b"RACE", &rec(&[(b"NAME", b"Nord\0".to_vec()), (b"NPCS", b"Frost_Resist\0".to_vec())]));
        assert_eq!(raw.tables.races["nord"].spells, vec!["Frost_Resist".to_string()]);

        collect(&mut raw, *b"CLOT", &rec(&[(b"NAME", b"shoes\0".to_vec())]));
        collect(&mut raw, *b"ARMO", &rec(&[(b"NAME", b"cuirass\0".to_vec())]));
        collect(&mut raw, *b"LIGH", &rec(&[(b"NAME", b"lamp\0".to_vec())]));
        assert!(raw.tables.wear["shoes"].clothing && !raw.tables.wear["shoes"].armor);
        assert!(raw.tables.wear["cuirass"].armor && !raw.tables.wear["cuirass"].clothing && !raw.tables.wear["lamp"].clothing);

        // A spell: effect id, skill, attribute, range, area, duration, low, high.
        let effect = |id: i16, attr: i8, low: i32, high: i32| {
            let mut d = id.to_le_bytes().to_vec();
            d.extend([0, attr as u8]);
            for v in [0, 0, 0, low, high] {
                d.extend(v.to_le_bytes());
            }
            d
        };
        let spdt = |kind: i32| [kind, 0, 0].iter().flat_map(|v| v.to_le_bytes()).collect::<Vec<u8>>();
        collect(
            &mut raw,
            *b"SPEL",
            &rec(&[(b"NAME", b"weight_a\0".to_vec()), (b"SPDT", spdt(1)), (b"ENAM", effect(7, -1, 12, 12)), (b"ENAM", effect(79, 0, 20, 25)), (b"ENAM", effect(14, 0, 5, 5))]),
        );
        collect(&mut raw, *b"SPEL", &rec(&[(b"NAME", b"fire_bolt\0".to_vec()), (b"SPDT", spdt(0)), (b"ENAM", effect(8, -1, 30, 30))]));
        assert_eq!(raw.tables.abilities["weight_a"], vec![[7, -1, 12, 12], [79, 0, 20, 25]], "an ability keeps Burden and Fortify Attribute, not Fire Damage");
        assert!(raw.tables.abilities["fire_bolt"].is_empty(), "a spell that is not an ability has no constant effects");
        assert!(raw.tables.spell_effects["weight_a"].1.is_empty(), "an ability has no timed effects");
        // fire_bolt (type 0): Feather 30 (duration 0, Self) is a modeled effect with its duration and range, here one of one.
        assert_eq!(raw.tables.spell_effects["fire_bolt"], (0, vec![[8, -1, 30, 30, 0, 0, 0]]));
        // A cast spell: Burden for 60 s on Target, Drain Strength and Drain Agility (not modeled), Fire Damage.
        let timed = |id: i16, attr: i8, range: i32, dur: i32, low: i32| {
            let mut d = id.to_le_bytes().to_vec();
            d.extend([0, attr as u8]);
            for v in [range, if id == 7 { 5 } else { 0 }, dur, low, low] {
                d.extend(v.to_le_bytes());
            }
            d
        };
        collect(
            &mut raw,
            *b"SPEL",
            &rec(&[(b"NAME", b"Sap\0".to_vec()), (b"SPDT", spdt(0)), (b"ENAM", timed(7, -1, 2, 60, 40)), (b"ENAM", timed(17, 0, 1, 30, 15)), (b"ENAM", timed(17, 1, 1, 30, 15)), (b"ENAM", timed(14, 0, 0, 1, 5))]),
        );
        assert_eq!(raw.tables.spell_effects["sap"], (2, vec![[7, -1, 40, 40, 60, 2, 5], [17, 0, 15, 15, 30, 1, 0]]), "two effects not modeled; duration, range and area kept");
        // Every spell whole (r39.md 3): its type, cost, flags and every effect.
        let sap = &raw.tables.spells["sap"];
        assert_eq!(sap.effects.len(), 4);
        assert_eq!(sap.effects[0][0], 7);
        // A Cast's bolt: the spell's first Target-range effect (whichever it is: Fire Damage 14 here, not a modeled one),
        // and the MGEF that effect is (INDX, MEDT's colour and speed, BVFX's static). A spell with no Target effect,
        // and an ability, have none.
        assert_eq!(raw.tables.spell_target["sap"], Some(7), "Burden is the first effect on Target");
        assert!(raw.tables.spell_target["fire_bolt"].is_none() && raw.tables.spell_target["weight_a"].is_none());
        collect(&mut raw, *b"SPEL", &rec(&[(b"NAME", b"Fireball\0".to_vec()), (b"SPDT", spdt(0)), (b"ENAM", timed(14, 0, 0, 0, 5)), (b"ENAM", timed(14, 0, 2, 1, 20))]));
        assert_eq!(raw.tables.spell_target["fireball"], Some(14), "Self first, Target second: the Target one");
        let medt = |r: i32, g: i32, b: i32, speed: f32| {
            let mut d: Vec<u8> = [0, 0, 0, r, g, b].iter().flat_map(|v: &i32| v.to_le_bytes()).collect();
            d.extend(9f32.to_le_bytes()); // its size, which is not its speed
            d.extend(speed.to_le_bytes());
            d.extend([0u8; 4]);
            d
        };
        collect(&mut raw, *b"MGEF", &rec(&[(b"INDX", 14i32.to_le_bytes().to_vec()), (b"MEDT", medt(255, 100, 40, 1.5)), (b"BVFX", b"VFX_FireBolt\0".to_vec())]));
        collect(&mut raw, *b"MGEF", &rec(&[(b"INDX", 7i32.to_le_bytes().to_vec()), (b"MEDT", medt(0, 300, -4, 1.0))]));
        assert_eq!(raw.tables.mgef[&14], Bolt { speed: 1.5, rgb: [255, 100, 40], model: "VFX_FireBolt".into(), flags: 0x1f0, ..Default::default() }, "harmful by the game's own table");
        // School, base cost and flags (r39.md 3): MEDT's first three.
        let mut m = medt(1, 2, 3, 1.0);
        m[0..4].copy_from_slice(&2i32.to_le_bytes());
        m[4..8].copy_from_slice(&5.0f32.to_le_bytes());
        m[8..12].copy_from_slice(&0x10i32.to_le_bytes());
        collect(&mut raw, *b"MGEF", &rec(&[(b"INDX", 23i32.to_le_bytes().to_vec()), (b"MEDT", m)]));
        let dh = &raw.tables.mgef[&23];
        assert_eq!((dh.school, dh.base_cost, dh.flags), (2, 5.0, 0x1f0));
        assert_eq!(raw.tables.mgef[&7].rgb, [0, 255, 0], "a colour is kept in 0 to 255");
        assert_eq!(raw.tables.mgef[&7].model, "", "no BVFX: no model named");
        // WEAP: WPDT's speed, reach and the three attacks (min, max each), for the auto-equip and the fights.
        let mut wpdt = Vec::new();
        wpdt.extend(10.0f32.to_le_bytes());
        wpdt.extend(80i32.to_le_bytes());
        wpdt.extend(1i16.to_le_bytes());
        wpdt.extend(400i16.to_le_bytes());
        wpdt.extend(1.25f32.to_le_bytes());
        wpdt.extend(1.5f32.to_le_bytes());
        wpdt.extend(0i16.to_le_bytes());
        wpdt.extend([2u8, 12, 3, 11, 1, 7]);
        wpdt.extend(0i32.to_le_bytes());
        collect(&mut raw, *b"WEAP", &rec(&[(b"NAME", b"steel_longsword\0".to_vec()), (b"WPDT", wpdt.clone())]));
        let sw = &raw.tables.wear["steel_longsword"];
        assert_eq!((sw.kind, sw.rank, sw.speed, sw.reach, sw.attack, sw.attack_max(), sw.two_handed()), (1, 80, 1.25, 1.5, [2, 12, 3, 11, 1, 7], 12, false));
        assert!(!sw.ignores_resist, "no flags: normal weapon resistance counts");
        // WPDT flags bit 0 (r126 1): a silver weapon ignores Resist Normal Weapons.
        let mut silver = wpdt.clone();
        silver[28..32].copy_from_slice(&1i32.to_le_bytes());
        collect(&mut raw, *b"WEAP", &rec(&[(b"NAME", b"silver_longsword\0".to_vec()), (b"WPDT", silver)]));
        assert!(raw.tables.wear["silver_longsword"].ignores_resist, "flag bit 0: it ignores normal weapon resistance");
        // The bolt's speed: the average over every effect of the spell that has an MGEF (cs-ghidra/archive/r37.md 1), 1 when none has one.
        assert_eq!(raw.tables.spell_fx["sap"], vec![7, 17, 17, 14]);
        assert_eq!(bolt_speed(&raw.tables.spell_fx["fireball"], &raw.tables.mgef), 1.5, "both Fire Damage");
        assert_eq!(bolt_speed(&[7, 14, 99], &raw.tables.mgef), 1.25, "Burden 1.0 and Fire 1.5; 99 has no MGEF and is not counted");
        assert_eq!(bolt_speed(&[99], &raw.tables.mgef), 1.0, "no MGEF at all: 1");
        assert!(raw.tables.spell_fx["weight_a"].is_empty(), "an ability flies nothing");
        // A later plugin's spell loses its Target effect: it has no bolt any more (the merge's replace).
        let mut later = NpcRaw::default();
        collect(&mut later, *b"SPEL", &rec(&[(b"NAME", b"Sap\0".to_vec()), (b"SPDT", spdt(0)), (b"ENAM", timed(17, 0, 1, 30, 15))]));
        let mut all = NpcTables::default();
        all.merge(raw.clone());
        all.merge(later);
        assert_eq!(all.spell_target["sap"], None, "the later plugin's Sap has no Target effect");
        assert_eq!(all.spell_target["fireball"], Some(14));
        // An enchantment: only a constant-effect one (ENDT type 3) keeps its effects; an item names it (ENAM).
        let endt = |kind: i32| [kind, 0, 0, 0].iter().flat_map(|v| v.to_le_bytes()).collect::<Vec<u8>>();
        collect(&mut raw, *b"ENCH", &rec(&[(b"NAME", b"feather_ench\0".to_vec()), (b"ENDT", endt(3)), (b"ENAM", effect(8, -1, 50, 50))]));
        collect(&mut raw, *b"ENCH", &rec(&[(b"NAME", b"cast_ench\0".to_vec()), (b"ENDT", endt(2)), (b"ENAM", effect(8, -1, 50, 50))]));
        assert_eq!(raw.tables.enchants["feather_ench"], vec![[8, -1, 50, 50]]);
        assert!(raw.tables.enchants["cast_ench"].is_empty(), "a cast-when-used enchantment is not a constant effect");
        // Every effect of a constant enchantment whole (Resist Fire is not among `enchants`' few).
        collect(&mut raw, *b"ENCH", &rec(&[(b"NAME", b"fire_ring\0".to_vec()), (b"ENDT", endt(3)), (b"ENAM", effect(90, -1, 30, 30)), (b"ENAM", effect(8, -1, 5, 5))]));
        assert!(raw.tables.enchants["fire_ring"] == vec![[8, -1, 5, 5]] && raw.tables.enchant_fx["fire_ring"] == vec![[90, 0, -1, 0, 0, 0, 30, 30], [8, 0, -1, 0, 0, 0, 5, 5]]);
        assert!(raw.tables.enchant_fx["cast_ench"].is_empty());
        // One that casts is kept whole in `castable`, a constant one there as none; a scroll names its enchantment.
        let c = raw.tables.castable["cast_ench"].as_ref().expect("a castable one");
        assert_eq!((c.kind, c.effects.len(), c.effects[0][0]), (2, 1, 8));
        assert!(raw.tables.castable["fire_ring"].is_none());
        collect(&mut raw, *b"BOOK", &rec(&[(b"NAME", b"Sc_Fire\0".to_vec()), (b"ENAM", b"cast_ench\0".to_vec())]));
        assert_eq!(raw.tables.scrolls["sc_fire"], "cast_ench");
        // A potion: ALDT's value and its effects (cs-ghidra/archive/r40_combat.md 2.6); not an item to wear.
        let aldt = [0f32.to_le_bytes(), 35i32.to_le_bytes(), 0i32.to_le_bytes()].concat();
        collect(&mut raw, *b"ALCH", &rec(&[(b"NAME", b"P_Restore_Health_S\0".to_vec()), (b"ALDT", aldt), (b"ENAM", effect(75, -1, 10, 20))]));
        assert_eq!(raw.tables.potions["p_restore_health_s"], PotionDef { value: 35, effects: vec![[75, 0, -1, 0, 0, 0, 10, 20]] });
        assert!(!raw.tables.wear.contains_key("p_restore_health_s"));
        collect(&mut raw, *b"ARMO", &rec(&[(b"NAME", b"boot_a\0".to_vec()), (b"ENAM", b"feather_ench\0".to_vec())]));
        assert_eq!(raw.tables.wear["boot_a"].enchant, "feather_ench");
        // A creature's spell list.
        collect(&mut raw, *b"CREA", &rec(&[(b"NAME", b"Ox\0".to_vec()), (b"NPCS", b"weight_a\0".to_vec())]));
        assert_eq!(raw.tables.creature_spells["ox"], vec!["weight_a".to_string()]);
        // A later plugin deleting the spell takes it away.
        let mut t = NpcTables::default();
        t.merge(raw);
        let mut gone = NpcRaw::default();
        gone.deleted.push((*b"SPEL", "weight_a".into()));
        t.merge(gone);
        assert!(!t.abilities.contains_key("weight_a") && t.abilities.contains_key("fire_bolt"));
        // The fight's spell table goes with it (it stayed before), and a deleted creature named like a spell leaves
        // that spell where it is (it took it before).
        assert!(!t.spells.contains_key("weight_a"), "a deleted SPEL leaves no fight spell");
        t.spells.insert("ox".into(), SpellDef::default());
        let mut ox = NpcRaw::default();
        ox.deleted.push((*b"CREA", "ox".into()));
        t.merge(ox);
        assert!(!t.creature_spells.contains_key("ox") && t.spells.contains_key("ox"), "a deleted CREA keeps a spell of its id");
    }

    fn sub(tag: &[u8; 4], data: &[u8]) -> Vec<u8> {
        let mut v = tag.to_vec();
        v.extend_from_slice(&(data.len() as u32).to_le_bytes());
        v.extend_from_slice(data);
        v
    }
    fn z(s: &str) -> Vec<u8> {
        let mut v = s.as_bytes().to_vec();
        v.push(0);
        v
    }

    #[test]
    fn options_follow_the_id() {
        assert_eq!(npc_request("__npc/caius cosades?night&drawn"), Some(("caius cosades", NpcOpts { night: true, drawn: true, ..Default::default() })));
        assert_eq!(
            npc_request("__npc/fargoth?group=Idle3"),
            Some(("fargoth", NpcOpts { group: Some("Idle3".into()), ..Default::default() }))
        );
        assert_eq!(npc_request("__npc/fargoth"), Some(("fargoth", NpcOpts::default())));
        assert_eq!(npc_id_of("__npc/fargoth?night"), Some("fargoth"));
        // A character of no record: its look, and what it wears.
        let (id, o) = npc_request("__npc/player?look&race=dark elf&f&head=h1&hair=r1&worn=a|b&drawn").unwrap();
        assert_eq!(id, "player");
        assert_eq!(o.look, Some(Look { race: "dark elf".into(), female: true, head: "h1".into(), hair: "r1".into() }));
        assert_eq!((o.worn, o.drawn), (Some(vec!["a".to_string(), "b".to_string()]), true));
        assert_eq!(npc_request("__npc/player?race=nord").unwrap().1, NpcOpts::default());
    }

    #[test]
    fn a_roll_stands_in_for_the_leveled_lists() {
        let mut t = NpcTables::default();
        t.levi.insert("random_axe".into(), vec![(1, "iron axe".into()), (9, "ebony axe".into())]);
        t.npcs.insert("ulf".into(), NpcDef { items: vec![(1, "Random_Axe".into()), (2, "shirt".into())], ..Default::default() });
        let of = |p: &str| {
            let (id, o) = npc_request(p).unwrap();
            def_of(&t, id, &o).unwrap().items.clone()
        };
        assert_eq!(of("__npc/ulf").len(), 2);
        assert_eq!(of("__npc/ulf?night&roll=steel axe|arrow*20"), vec![(2, "shirt".to_string()), (1, "steel axe".into()), (20, "arrow".into())]);
        assert_eq!(of("__npc/ulf?roll="), vec![(2, "shirt".to_string())]);
    }

    #[test]
    fn a_leveled_item_is_the_highest_the_npc_has_reached() {
        let mut t = NpcTables::default();
        t.levi.insert("random helm".into(), vec![(1, "iron_helm".into()), (5, "steel_helm".into()), (10, "inner list".into())]);
        t.levi.insert("inner list".into(), vec![(1, "imperial_helm".into())]);
        assert_eq!(level_item(&t, "Random Helm", 7), Some("steel_helm"));
        assert_eq!(level_item(&t, "Random Helm", 12), Some("imperial_helm"));
        assert_eq!(level_item(&t, "Random Helm", 0), Some("iron_helm"));
        assert_eq!(level_item(&t, "plain_item", 3), Some("plain_item"));
    }

    #[test]
    fn a_vampire_takes_the_race_s_vampire_head() {
        let mut t = NpcTables::default();
        t.bodies.insert("b_v_dunmer_m_head_01".into(), BodyPartDef { id: "b_v_dunmer_m_head_01".into(), race: "Dark Elf".into(), vampire: true, ..Default::default() });
        let npc = NpcDef { race: "Dark Elf".into(), head: "own_head".into(), spells: vec!["Vampire Attributes".into()], ..Default::default() };
        assert_eq!(choose(&t, &npc, false)[0].as_deref(), Some("b_v_dunmer_m_head_01"));
        let plain = NpcDef { spells: Vec::new(), ..npc };
        assert_eq!(choose(&t, &plain, false)[0].as_deref(), Some("own_head"));
    }

    #[test]
    fn the_page_path_names_the_npc_either_slash() {
        // The page's VFS.norm turns the backslash into a slash before asking.
        assert_eq!(npc_id_of("__npc/caius cosades"), Some("caius cosades"));
        assert_eq!(npc_id_of("__npc\\Caius Cosades"), Some("Caius Cosades"));
        assert_eq!(npc_id_of("__npc/"), None);
        assert_eq!(npc_id_of("meshes/__npc/x"), None);
    }

    #[test]
    fn reads_an_armour_piece_and_its_parts() {
        let mut body = sub(b"NAME", &z("iron_cuirass"));
        let mut aodt = vec![0u8; 24];
        aodt[0] = 1; // cuirass
        aodt[20] = 12; // rating
        body.extend(sub(b"AODT", &aodt));
        body.extend(sub(b"INDX", &[3]));
        body.extend(sub(b"BNAM", &z("a_iron_cuirass")));
        body.extend(sub(b"INDX", &[23]));
        body.extend(sub(b"BNAM", &z("a_iron_pauldron_r")));
        body.extend(sub(b"CNAM", &z("a_iron_pauldron_rf")));
        let mut raw = NpcRaw::default();
        collect(&mut raw, *b"ARMO", &body);
        let w = &raw.tables.wear["iron_cuirass"];
        assert!(w.armor);
        assert_eq!((w.kind, w.rank), (1, 12));
        assert_eq!(w.parts[1], (23, "a_iron_pauldron_r".into(), "a_iron_pauldron_rf".into()));
        assert_eq!(slot_of(w), Some(3));
    }

    #[test]
    fn a_torch_keeps_its_light() {
        let mut lhdt = Vec::new();
        lhdt.extend_from_slice(&1.0f32.to_le_bytes()); // weight
        lhdt.extend_from_slice(&5i32.to_le_bytes()); // value
        lhdt.extend_from_slice(&600i32.to_le_bytes()); // time
        lhdt.extend_from_slice(&256i32.to_le_bytes()); // radius
        lhdt.extend_from_slice(&[255, 200, 120, 0]); // colour
        lhdt.extend_from_slice(&(2i32 | 16).to_le_bytes()); // can carry, fire
        let body = [sub(b"NAME", &z("torch")), sub(b"MODL", &z("l\\torch.nif")), sub(b"LHDT", &lhdt)].concat();
        let mut raw = NpcRaw::default();
        collect(&mut raw, *b"LIGH", &body);
        let w = &raw.tables.wear["torch"];
        assert!(w.torch);
        assert_eq!((w.radius, w.colour), (256.0, [255, 200, 120]));
    }

    #[test]
    fn the_first_light_is_the_torch_and_displaces_the_shield() {
        let mut t = NpcTables::default();
        let light = |rank| WearDef { torch: true, light: true, rank, model: "l\\t.nif".into(), ..Default::default() };
        t.wear.insert("weak".into(), light(1));
        t.wear.insert("strong".into(), light(50));
        // A light that cannot be carried: the unpatched game takes it all the same (cs-ghidra/archive/r33.md).
        t.wear.insert("lamp".into(), WearDef { light: true, rank: 7, model: "l\\lamp.nif".into(), ..Default::default() });
        t.wear.insert("shield".into(), WearDef { armor: true, kind: 0, rank: 5, model: "a\\s.nif".into(), ..Default::default() });
        let npc = |items: &[&str]| NpcDef { items: items.iter().map(|i| (1, i.to_string())).collect(), ..Default::default() };
        let first = |items: &[&str]| choose_kit(&t, &npc(items), false, None, false).torch.map(|w| w.rank);
        assert_eq!(first(&["weak", "strong"]), Some(1), "inventory order, not the best light");
        assert_eq!(first(&["strong", "weak"]), Some(50));
        assert_eq!(first(&["shield"]), None);
        assert_eq!(first(&["lamp", "weak"]), Some(7), "a non-carry light first: taken");
    }

    /// A beast (Argonian, Khajiit) takes its torch out at night as anyone else does (cs-ghidra/archive/r69_open_rows.md): 0x524e40
    /// has no race test.
    #[test]
    fn a_beast_holds_its_torch_out_at_night_too() {
        let mut t = NpcTables::default();
        t.races.insert("argonian".into(), RaceDef { beast: true, ..Default::default() });
        t.wear.insert("torch".into(), WearDef { torch: true, light: true, rank: 1, model: "l\\t.nif".into(), ..Default::default() });
        let npc = NpcDef { race: "Argonian".into(), items: vec![(1, "torch".into())], ..Default::default() };
        let beast = is_beast(&t, &npc);
        assert!(beast);
        let kit = choose_kit(&t, &npc, beast, None, false);
        let night = NpcOpts { night: true, ..Default::default() };
        assert_eq!(held_torch(&kit, &night).map(|w| w.rank), Some(1), "out at night, a beast too");
        assert!(held_torch(&kit, &NpcOpts::default()).is_none(), "put away by day");
    }

    /// What the auto-equip pass leaves worn is what is drawn (cs-ghidra/archive/r37.md 3), and a weapon in both hands, a bow or a crossbow
    /// takes the shield off, with the pass or without.
    #[test]
    fn the_kit_is_what_the_pass_leaves_and_a_two_handed_weapon_drops_the_shield() {
        let mut t = NpcTables::default();
        let weapon = |kind: u32, rank: i32| WearDef { weapon: true, kind, rank, model: "w\\x.nif".into(), ..Default::default() };
        t.wear.insert("dagger".into(), weapon(0, 10));
        t.wear.insert("claymore".into(), weapon(2, 500));
        t.wear.insert("bow".into(), weapon(9, 50));
        t.wear.insert("shield".into(), WearDef { armor: true, kind: 8, rank: 5, model: "a\\s.nif".into(), ..Default::default() });
        t.wear.insert("big_shield".into(), WearDef { armor: true, kind: 8, rank: 50, model: "a\\b.nif".into(), ..Default::default() });
        let npc = |items: &[&str]| NpcDef { items: items.iter().map(|i| (1, i.to_string())).collect(), ..Default::default() };
        let kit = |items: &[&str], worn: Option<&[&str]>| {
            let worn: Option<Vec<String>> = worn.map(|w| w.iter().map(|x| x.to_string()).collect());
            let n = npc(items);
            let k = choose_kit(&t, &n, false, worn.as_deref(), false);
            (k.weapon.map(|w| w.kind), k.shield.map(|w| w.rank))
        };
        let all = ["dagger", "claymore", "shield", "big_shield"];
        assert_eq!(kit(&all, Some(&["dagger", "shield"])), (Some(0), Some(5)), "the pass's dagger and its shield, not the dearer ones");
        assert_eq!(kit(&all, Some(&["claymore"])), (Some(2), None));
        assert_eq!(kit(&all, Some(&["claymore", "shield"])), (Some(2), None), "a two-handed weapon: no shield drawn");
        assert_eq!(kit(&["bow", "shield"], Some(&["bow", "shield"])), (Some(9), None), "nor with a bow");
        assert_eq!(kit(&all, Some(&[])), (None, None), "the pass left nothing on");
        // No pass (an auto-calculated NPC): its own pick (the dearest), and still no shield beside the claymore.
        assert_eq!(kit(&all, None), (Some(2), None));
        assert_eq!(kit(&["dagger", "shield", "big_shield"], None), (Some(0), Some(50)));
    }

    #[test]
    fn armour_beats_clothing_and_skin_fills_the_rest() {
        let mut t = NpcTables::default();
        let wear = |armor, kind, parts: &[(u8, &str)]| WearDef {
            armor,
            kind,
            rank: 1,
            parts: parts.iter().map(|(p, m)| (*p, m.to_string(), String::new())).collect(),
            model: String::new(),
            ..Default::default()
        };
        t.wear.insert("shirt".into(), wear(false, 2, &[(3, "c_shirt_chest"), (13, "c_shirt_arm")]));
        t.wear.insert("cuirass".into(), wear(true, 1, &[(3, "a_cuirass")]));
        t.wear.insert("helm".into(), wear(true, 0, &[(0, "a_helm"), (1, "")]));
        for (id, part) in [("b_chest", 3u8), ("b_upperarm", 8)] {
            t.bodies.insert(id.into(), BodyPartDef { id: id.into(), model: "x.nif".into(), race: "Nord".into(), part, ..Default::default() });
        }
        let npc = NpcDef {
            race: "Nord".into(),
            head: "head".into(),
            hair: "hair".into(),
            items: vec![(1, "shirt".into()), (1, "cuirass".into()), (1, "helm".into())],
            ..Default::default()
        };
        let c = choose(&t, &npc, false);
        assert_eq!(c[3].as_deref(), Some("a_cuirass"));
        assert_eq!(c[13].as_deref(), Some("c_shirt_arm"));
        assert_eq!(c[14].as_deref(), Some("b_upperarm"));
        assert_eq!(c[0].as_deref(), Some("a_helm"));
        assert_eq!(c[1].as_deref(), Some(""));
    }
}
