//! The Construction Set's text tables: File > Export Data and Import Data, one tab-separated file for each
//! kind of record, as the Construction Set writes them and reads them back (`cs-ghidra/archive/r59_text_tables.md`,
//! the columns `cs-ghidra/archive/r52_cs.md` 4.2). A table is written from the load order as the patch pool leaves it; a
//! table read back goes into the pool, one undo step, and never into a plugin.
//!
//! What is done otherwise than the Construction Set, on purpose:
//! - a row changes only the columns that differ from the record as it stands, compared as the file writes
//!   them (a weight of 0.125 is `0.13` in a table, and `0.13` read back is no change);
//! - what the Construction Set would turn into 0, wrap, cut short or pass over without a word is refused
//!   and named (`problems`);
//! - dialogue makes no new response or topic, and an interior cell is not renamed;
//! - a file saved by a spreadsheet reads too: quotes left off, lines ended by LF alone, UTF-8.

use indexmap::{IndexMap, IndexSet};
use serde_json::{json, Value};

use crate::edit::{err, set_at, value_at, EditError, Editor};
use crate::fields::{field_kind, flag_options, flags_name, int_bounds};
use crate::key::{deletes, record_key, tag_of, type_name, type_of};
use crate::queue::{Choice, PatchQueue};
use crate::session::PATCH;

/// One table: the name a request gives it, the menu's words, the file Export All writes, the rows' kinds.
pub struct Table {
    pub key: &'static str,
    pub label: &'static str,
    pub file: &'static str,
    pub kinds: &'static [&'static str],
}

const fn table(key: &'static str, label: &'static str, file: &'static str, kinds: &'static [&'static str]) -> Table {
    Table { key, label, file, kinds }
}

/// The cell flag that says its map color is its own: the record crate has no name for it and keeps it as a number.
const HAS_COLOR: &str = "0x40";

/// Interior and exterior cells are tables of their own, both of CELL rows.
const INTERIOR: &str = "CELL int";
const EXTERIOR: &str = "CELL ext";

/// The tables in the order of the Construction Set's menu.
pub const TABLES: [Table; 28] = [
    table("birthsign-region", "BirthSign & Region Text", "birthsign-region.txt", &["BSGN", "REGN"]),
    table("race-class", "Race & Class Text", "race-class.txt", &["RACE", "CLAS"]),
    table("cell-interiors", "Cell Interiors", "cell-interiors.txt", &[INTERIOR]),
    table("cell-exteriors", "Cell Exteriors", "cell-exteriors.txt", &[EXTERIOR]),
    table("dialogue", "Dialogue", "dialogue.txt", &["INFO"]),
    table("factions", "Factions", "factions.txt", &["FACT"]),
    table("gamesettings", "Game Settings", "gamesettings.txt", &["GMST"]),
    table("magiceffects", "Magic Effects", "magiceffects.txt", &["MGEF"]),
    table("skills", "Skills", "skills.txt", &["SKIL"]),
    table("activators", "Activators", "activators.txt", &["ACTI"]),
    table("alchemy", "Alchemy", "alchemy.txt", &["ALCH"]),
    table("apparatus", "Apparatus", "apparatus.txt", &["APPA"]),
    table("armor", "Armor", "armor.txt", &["ARMO"]),
    table("books", "Books", "books.txt", &["BOOK"]),
    table("clothing", "Clothing", "clothing.txt", &["CLOT"]),
    table("containers", "Containers", "containers.txt", &["CONT"]),
    table("creatures", "Creatures", "creature.txt", &["CREA"]),
    table("doors", "Doors", "doors.txt", &["DOOR"]),
    table("enchanting", "Enchanting", "enchanting.txt", &["ENCH"]),
    table("ingredients", "Ingredients", "ingredient.txt", &["INGR"]),
    table("lights", "Lights", "lights.txt", &["LIGH"]),
    table("lockpicks", "Lockpicks", "lockpicks.txt", &["LOCK"]),
    table("miscellaneous", "Miscellaneous Items", "miscellaneous.txt", &["MISC"]),
    table("npcs", "NPCs", "npcs.txt", &["NPC_"]),
    table("probes", "Probes", "probes.txt", &["PROB"]),
    table("repair items", "Repair Items", "repair items.txt", &["REPA"]),
    table("spellmaking", "Spellmaking", "spellmaking.txt", &["SPEL"]),
    table("weapons", "Weapons", "weapons.txt", &["WEAP"]),
];

/// A table by its name (any case).
pub fn table_of(key: &str) -> Option<&'static Table> {
    TABLES.iter().find(|t| t.key.eq_ignore_ascii_case(key.trim()))
}

/// The records writing a table reads, or every table (`None`): what is read before the Editor is locked. Cells
/// are read their own way ([`crate::session::Session::cell_heads`]), and so is dialogue.
pub fn tags_read(table: Option<&Table>) -> Vec<&'static str> {
    let mut out: Vec<&'static str> = Vec::new();
    for t in TABLES.iter().filter(|t| table.is_none_or(|w| w.key == t.key)) {
        for k in t.kinds {
            match *k {
                INTERIOR | EXTERIOR | "INFO" => {}
                "NPC_" => out.extend(["NPC_", "FACT", "CLAS", "RACE", "GMST", "SKIL"]),
                "SKIL" | "MGEF" => out.extend([*k, "GMST"]),
                k => out.push(k),
            }
        }
    }
    out.sort_unstable();
    out.dedup();
    out
}

/// The longest name a table row may give a record, and a cell (characters; the Construction Set cuts longer ones).
const MAX_NAME: usize = 32;
const MAX_CELL_NAME: usize = 64;
/// The longest response text it reads.
const MAX_RESPONSE: usize = 512;
/// The rows of a preview's lists that are sent to the page (all are counted).
const LIST_LIMIT: usize = 2000;
/// The biggest file read as a table.
pub const MAX_FILE: u64 = 256 << 20;

// -- the columns ------------------------------------------------------------------------

/// The type names, in number order: the record's own word and the Construction Set's.
type Names = &'static [(&'static str, &'static str)];

const ARMOR: Names = &[
    ("Helmet", "Helmet"),
    ("Cuirass", "Cuirass"),
    ("LeftPauldron", "Left Pauldron"),
    ("RightPauldron", "Right Pauldron"),
    ("Greaves", "Greaves"),
    ("Boots", "Boots"),
    ("LeftGauntlet", "Left Gauntlet"),
    ("RightGauntlet", "Right Gauntlet"),
    ("Shield", "Shield"),
    ("LeftBracer", "Left Bracer"),
    ("RightBracer", "Right Bracer"),
];
const CLOTHING: Names = &[
    ("Pants", "Pants"),
    ("Shoes", "Shoes"),
    ("Shirt", "Shirt"),
    ("Belt", "Belt"),
    ("Robe", "Robe"),
    ("RightGlove", "Right Glove"),
    ("LeftGlove", "Left Glove"),
    ("Skirt", "Skirt"),
    ("Ring", "Ring"),
    ("Amulet", "Amulet"),
];
const APPARATUS: Names = &[("MortarAndPestle", "Mortar/Pestle"), ("Alembic", "Alembic"), ("Calcinator", "Calcinator"), ("Retort", "Retort")];
const WEAPON: Names = &[
    ("ShortBladeOneHand", "ShortBladeOneHand"),
    ("LongBladeOneHand", "LongBladeOneHand"),
    ("LongBladeTwoClose", "LongBladeTwoClose"),
    ("BluntOneHand", "BluntOneHand"),
    ("BluntTwoClose", "BluntTwoClose"),
    ("BluntTwoWide", "BluntTwoWide"),
    ("SpearTwoWide", "SpearTwoWide"),
    ("AxeOneHand", "AxeOneHand"),
    ("AxeTwoHand", "AxeTwoClose"),
    ("MarksmanBow", "MarksmanBow"),
    ("MarksmanCrossbow", "MarksmanCrossbow"),
    ("MarksmanThrown", "MarksmanThrown"),
    ("Arrow", "Arrow"),
    ("Bolt", "Bolt"),
];
const CREATURE: Names = &[("Normal", "Creature"), ("Daedra", "Daedra"), ("Undead", "Undead"), ("Humanoid", "Humanoid")];
const SPELL: Names = &[("Spell", ""), ("Ability", ""), ("Blight", ""), ("Disease", ""), ("Curse", ""), ("Power", "")];
const ENCHANT: Names = &[("CastOnce", ""), ("CastOnStrike", ""), ("CastWhenUsed", ""), ("ConstantEffect", "")];
const SCHOOL: Names = &[("Alteration", ""), ("Conjuration", ""), ("Destruction", ""), ("Illusion", ""), ("Mysticism", ""), ("Restoration", "")];
const SCROLL: Names = &[("Book", ""), ("Scroll", "")];
const SKILLS: [&str; 27] = [
    "Block", "Armorer", "MediumArmor", "HeavyArmor", "BluntWeapon", "LongBlade", "Axe", "Spear", "Athletics", "Enchant", "Destruction", "Alteration",
    "Illusion", "Conjuration", "Mysticism", "Restoration", "Alchemy", "Unarmored", "Security", "Sneak", "Acrobatics", "LightArmor", "ShortBlade",
    "Marksman", "Mercantile", "Speechcraft", "HandToHand",
];

/// How wide the Construction Set keeps a whole number, which decides how it writes one past its range.
#[derive(Clone, Copy, PartialEq)]
enum Width {
    Byte,
    Word,
    Long,
}

/// What a column holds and how it is read back.
#[derive(Clone, Copy)]
enum What {
    /// A name, this long at most.
    Name(usize),
    /// A text of any length.
    Text,
    /// A type's number, and the type's name in the next column (which wins).
    TypeNumber(Names),
    TypeName(Names),
    /// An enumeration written as its number alone.
    Number(Names),
    /// A book's skill: its number, -1 for none.
    Skill,
    Int(Width),
    /// One entry of a list of whole numbers, and how many the list has.
    IntAt(usize, usize, Width),
    Float,
    FloatAt(usize, usize),
    /// One flag of a flags field, 0 or 1.
    Flag(&'static str),
    /// The id of a record of this tag.
    Id(&'static str),
    /// A faction's nth rank name.
    Rank(usize),
    /// An exterior's bit for having a map color, and one of the three colors.
    HasColor,
    Color(usize),
    /// Written, and passed over when read back: why.
    Shown(&'static str),
}

struct Col {
    label: &'static str,
    path: &'static str,
    what: What,
}

const fn c(label: &'static str, path: &'static str, what: What) -> Col {
    Col { label, path, what }
}

const NAME: Col = c("Name", "name", What::Name(MAX_NAME));
const WEIGHT: Col = c("Weight", "data.weight", What::Float);
const VALUE: Col = c("Value", "data.value", What::Int(Width::Long));
const fn attribute(label: &'static str, i: usize) -> Col {
    c(label, "data.stats.attributes", What::IntAt(i, 8, Width::Byte))
}
const fn stat(label: &'static str, path: &'static str) -> Col {
    c(label, path, What::Int(Width::Word))
}
const fn long(label: &'static str, path: &'static str) -> Col {
    c(label, path, What::Int(Width::Long))
}
const fn byte(label: &'static str, path: &'static str) -> Col {
    c(label, path, What::Int(Width::Byte))
}
const fn attack(label: &'static str, path: &'static str, i: usize) -> Col {
    c(label, path, What::IntAt(i, 2, Width::Long))
}
const fn rank(label: &'static str, i: usize) -> Col {
    c(label, "rank_names", What::Rank(i))
}
const TOOL: &[Col] = &[NAME, WEIGHT, VALUE, c("Quality", "data.quality", What::Float), long("Uses", "data.uses")];
const DESCRIBED: &[Col] = &[NAME, c("Description", "description", What::Text)];
const SETTING: What = What::Shown("a name is a game setting's: change it there");

macro_rules! cols {
    ($($c:expr),* $(,)?) => {
        const { &[$($c),*] }
    };
}

/// A kind's columns after the tag and the ID (an exterior's after the tag and the grid).
fn columns(kind: &str) -> &'static [Col] {
    match kind {
        "ACTI" | "DOOR" | "REGN" => cols![NAME],
        "BSGN" | "RACE" | "CLAS" => DESCRIBED,
        "MISC" | "INGR" => cols![NAME, WEIGHT, VALUE],
        "LOCK" | "PROB" | "REPA" => TOOL,
        "ALCH" => cols![NAME, WEIGHT, VALUE, c("Auto calculate", "data.flags", What::Flag("AUTO_CALCULATE"))],
        "APPA" => cols![
            NAME,
            c("Type number", "data.apparatus_type", What::TypeNumber(APPARATUS)),
            c("Type", "data.apparatus_type", What::TypeName(APPARATUS)),
            WEIGHT,
            VALUE,
            c("Quality", "data.quality", What::Float),
        ],
        "ARMO" => cols![
            NAME,
            c("Type number", "data.armor_type", What::TypeNumber(ARMOR)),
            c("Type", "data.armor_type", What::TypeName(ARMOR)),
            WEIGHT,
            VALUE,
            long("Enchantment", "data.enchantment"),
            long("Health", "data.health"),
            long("Armor rating", "data.armor_rating"),
        ],
        "BOOK" => cols![
            NAME,
            c("Text", "text", What::Text),
            WEIGHT,
            VALUE,
            c("Teaches", "data.skill", What::Skill),
            c("Scroll", "data.book_type", What::Number(SCROLL)),
            long("Enchantment", "data.enchantment"),
        ],
        "CLOT" => cols![
            NAME,
            c("Type number", "data.clothing_type", What::TypeNumber(CLOTHING)),
            c("Type", "data.clothing_type", What::TypeName(CLOTHING)),
            WEIGHT,
            stat("Value", "data.value"),
            stat("Enchantment", "data.enchantment"),
        ],
        "CONT" => cols![
            NAME,
            c("Weight capacity", "encumbrance", What::Float),
            c("Organic", "container_flags", What::Flag("ORGANIC")),
            c("Respawns", "container_flags", What::Flag("RESPAWNS")),
        ],
        "LIGH" => cols![
            NAME,
            WEIGHT,
            VALUE,
            long("Time", "data.time"),
            long("Radius", "data.radius"),
            c("Red", "data.color", What::IntAt(0, 4, Width::Byte)),
            c("Green", "data.color", What::IntAt(1, 4, Width::Byte)),
            c("Blue", "data.color", What::IntAt(2, 4, Width::Byte)),
        ],
        "WEAP" => cols![
            NAME,
            c("Type number", "data.weapon_type", What::TypeNumber(WEAPON)),
            c("Type", "data.weapon_type", What::TypeName(WEAPON)),
            WEIGHT,
            VALUE,
            stat("Enchantment", "data.enchantment"),
            stat("Health", "data.health"),
            c("Speed", "data.speed", What::Float),
            c("Reach", "data.reach", What::Float),
            byte("Chop min", "data.chop_min"),
            byte("Chop max", "data.chop_max"),
            byte("Slash min", "data.slash_min"),
            byte("Slash max", "data.slash_max"),
            byte("Thrust min", "data.thrust_min"),
            byte("Thrust max", "data.thrust_max"),
            c("Ignores resistance", "data.flags", What::Flag("IGNORES_NORMAL_WEAPON_RESISTANCE")),
        ],
        "SPEL" => cols![
            NAME,
            c("Type number", "data.spell_type", What::Number(SPELL)),
            stat("Cost", "data.cost"),
            c("Auto calculate", "data.flags", What::Flag("AUTO_CALCULATE")),
        ],
        "ENCH" => cols![
            c("Type number", "data.enchant_type", What::Number(ENCHANT)),
            stat("Cost", "data.cost"),
            stat("Charge", "data.max_charge"),
            c("Auto calculate", "data.flags", What::Flag("AUTO_CALCULATE")),
        ],
        "CREA" => cols![
            NAME,
            c("Type number", "data.creature_type", What::TypeNumber(CREATURE)),
            c("Type", "data.creature_type", What::TypeName(CREATURE)),
            long("Level", "data.level"),
            long("Health", "data.health"),
            long("Magicka", "data.magicka"),
            long("Fatigue", "data.fatigue"),
            long("Soul", "data.soul"),
            long("Gold", "data.gold"),
            long("Combat", "data.combat"),
            long("Magic", "data.magic"),
            long("Stealth", "data.stealth"),
            byte("Fight", "ai_data.fight"),
            byte("Flee", "ai_data.flee"),
            byte("Alarm", "ai_data.alarm"),
            stat("Hello", "ai_data.hello"),
            attack("Attack 1 min", "data.attack1", 0),
            attack("Attack 1 max", "data.attack1", 1),
            attack("Attack 2 min", "data.attack2", 0),
            attack("Attack 2 max", "data.attack2", 1),
            attack("Attack 3 min", "data.attack3", 0),
            attack("Attack 3 max", "data.attack3", 1),
            long("Strength", "data.strength"),
            long("Intelligence", "data.intelligence"),
            long("Willpower", "data.willpower"),
            long("Agility", "data.agility"),
            long("Speed", "data.speed"),
            long("Endurance", "data.endurance"),
            long("Personality", "data.personality"),
            long("Luck", "data.luck"),
        ],
        "NPC_" => cols![
            NAME,
            stat("Level", "data.level"),
            stat("Health", "data.stats.health"),
            stat("Magicka", "data.stats.magicka"),
            stat("Fatigue", "data.stats.fatigue"),
            long("Gold", "data.gold"),
            byte("Disposition", "data.disposition"),
            byte("Reputation", "data.reputation"),
            byte("Fight", "ai_data.fight"),
            byte("Flee", "ai_data.flee"),
            byte("Alarm", "ai_data.alarm"),
            stat("Hello", "ai_data.hello"),
            c("Faction", "faction", What::Id("FACT")),
            byte("Rank", "data.rank"),
            c("Class", "class", What::Id("CLAS")),
            c("Race", "race", What::Id("RACE")),
            c("Auto calculate", "npc_flags", What::Flag("AUTO_CALCULATE")),
            attribute("Strength", 0),
            attribute("Intelligence", 1),
            attribute("Willpower", 2),
            attribute("Agility", 3),
            attribute("Speed", 4),
            attribute("Endurance", 5),
            attribute("Personality", 6),
            attribute("Luck", 7),
        ],
        "FACT" => cols![
            NAME,
            rank("Rank 1", 0),
            rank("Rank 2", 1),
            rank("Rank 3", 2),
            rank("Rank 4", 3),
            rank("Rank 5", 4),
            rank("Rank 6", 5),
            rank("Rank 7", 6),
            rank("Rank 8", 7),
            rank("Rank 9", 8),
            rank("Rank 10", 9),
        ],
        "SKIL" => cols![
            c("Name", "", SETTING),
            c("Description", "description", What::Text),
            long("Attribute", "data.governing_attribute"),
            long("Specialization", "data.specialization"),
            c("Use value 1", "data.actions", What::FloatAt(0, 4)),
            c("Use value 2", "data.actions", What::FloatAt(1, 4)),
            c("Use value 3", "data.actions", What::FloatAt(2, 4)),
            c("Use value 4", "data.actions", What::FloatAt(3, 4)),
        ],
        "MGEF" => cols![
            c("Name", "", SETTING),
            c("Description", "description", What::Text),
            c("School", "data.school", What::Number(SCHOOL)),
            c("Base cost", "data.base_cost", What::Float),
            c("Speed", "data.speed", What::Float),
            c("Size", "data.size", What::Float),
            c("Size cap", "data.size_cap", What::Float),
        ],
        INTERIOR => cols![
            c("Name", "name", What::Shown("an interior is not renamed here: its doors and scripts name it")),
            c("Resting is illegal", "data.flags", What::Flag("RESTING_IS_ILLEGAL")),
            c("Has water", "data.flags", What::Flag("HAS_WATER")),
        ],
        EXTERIOR => cols![
            c("Name", "name", What::Name(MAX_CELL_NAME)),
            c("Resting is illegal", "data.flags", What::Flag("RESTING_IS_ILLEGAL")),
            c("Has a map color", "map_color", What::HasColor),
            c("Map color red", "map_color", What::Color(0)),
            c("Map color green", "map_color", What::Color(1)),
            c("Map color blue", "map_color", What::Color(2)),
        ],
        _ => cols![],
    }
}

/// A row's tag.
fn tag_text(kind: &str) -> &str {
    kind.get(..4).unwrap_or(kind)
}

// -- writing ----------------------------------------------------------------------------

/// A field as it goes out: a text (its breaks, tabs and quotes written out, nothing at all for none), a
/// value always in quotes, or an ID (in quotes as it is, nothing for none).
enum Out {
    Text(String),
    Plain(String),
    Id(String),
}

impl Out {
    fn raw(&self) -> &str {
        match self {
            Out::Text(s) | Out::Plain(s) | Out::Id(s) => s,
        }
    }
    fn put(&self, row: &mut String) {
        match self {
            Out::Text(s) | Out::Id(s) if s.is_empty() => {}
            Out::Text(s) => row.push_str(&quoted(s)),
            Out::Plain(s) | Out::Id(s) => {
                row.push('"');
                row.push_str(s);
                row.push('"');
            }
        }
        row.push('\t');
    }
}

/// A text in quotes, its line breaks as `[CRLF]`, its tabs as `[TAB]` and its quotes doubled.
fn quoted(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('"');
    let mut it = s.chars().peekable();
    while let Some(ch) = it.next() {
        match ch {
            '\r' => {
                it.next_if_eq(&'\n');
                out.push_str("[CRLF]");
            }
            '\n' => out.push_str("[CRLF]"),
            '\t' => out.push_str("[TAB]"),
            '"' => out.push_str("\"\""),
            ch => out.push(ch),
        }
    }
    out.push('"');
    out
}

/// The quotes taken off a field, both or neither.
fn bare(s: &str) -> &str {
    s.strip_prefix('"').and_then(|s| s.strip_suffix('"')).unwrap_or(s)
}

/// A text field read back.
fn unquoted(s: &str) -> String {
    let inner = bare(s);
    let inner = if inner.len() < s.len() { inner.replace("\"\"", "\"") } else { inner.to_string() };
    inner.replace("[CRLF]", "\r\n").replace("[TAB]", "\t")
}

/// `%.<places>f` of a 32-bit float, a tie rounded away from zero as the Construction Set's C library does.
fn fixed(v: f64, places: usize) -> String {
    let v = f64::from(v as f32);
    let scale = 10f64.powi(places as i32);
    // A 32-bit float times a hundred (or ten thousand) is exact in 64 bits.
    let n = v.abs() * scale;
    if !n.is_finite() || n >= 9e15 {
        return format!("{v:.places$}");
    }
    let n = n.round() as u64;
    let s = scale as u64;
    format!("{}{}.{:0places$}", if v.is_sign_negative() { "-" } else { "" }, n / s, n % s)
}

/// A whole number as the Construction Set prints one it keeps in that width.
fn wrapped(v: i64, w: Width) -> i64 {
    match w {
        Width::Byte => v & 0xff,
        Width::Word => v & 0xffff,
        Width::Long => i64::from(v as i32),
    }
}

fn str_at<'a>(rec: &'a Value, path: &str) -> &'a str {
    value_at(rec, path).and_then(Value::as_str).unwrap_or("")
}

fn int_at(rec: &Value, path: &str) -> i64 {
    value_at(rec, path).map_or(0, whole)
}

fn whole(v: &Value) -> i64 {
    v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)).unwrap_or(0)
}

fn flags_of(text: &str) -> Vec<&str> {
    text.split('|').map(str::trim).filter(|s| !s.is_empty()).collect()
}

fn yes(b: bool) -> Out {
    Out::Plain(if b { "1" } else { "0" }.into())
}

/// One column of a record as the Construction Set writes it.
fn written(rec: &Value, col: &Col, kind: &str, names: &SettingNames) -> Out {
    let at = |i: usize| value_at(rec, col.path).and_then(|v| v.get(i));
    match col.what {
        What::Name(_) | What::Text => Out::Text(str_at(rec, col.path).to_string()),
        What::TypeNumber(n) | What::Number(n) => {
            let v = str_at(rec, col.path);
            Out::Plain(n.iter().position(|(r, _)| *r == v).unwrap_or(0).to_string())
        }
        What::TypeName(n) => {
            let v = str_at(rec, col.path);
            Out::Plain(n.iter().find(|(r, _)| *r == v).unwrap_or(&n[0]).1.into())
        }
        What::Skill => {
            let v = str_at(rec, col.path);
            Out::Plain(SKILLS.iter().position(|s| *s == v).map_or(-1, |i| i as i64).to_string())
        }
        What::Int(w) => Out::Plain(wrapped(int_at(rec, col.path), w).to_string()),
        What::IntAt(i, _, w) => Out::Plain(wrapped(at(i).map_or(0, whole), w).to_string()),
        What::Float => Out::Plain(fixed(value_at(rec, col.path).and_then(Value::as_f64).unwrap_or(0.0), 2)),
        What::FloatAt(i, _) => Out::Plain(fixed(at(i).and_then(Value::as_f64).unwrap_or(0.0), 2)),
        What::Flag(f) => yes(match value_at(rec, col.path) {
            // An enchantment's flags are kept as a number where a plugin's have a bit nothing names.
            Some(Value::Number(n)) => f == "AUTO_CALCULATE" && n.as_i64().is_some_and(|n| n & 1 != 0),
            v => flags_of(v.and_then(Value::as_str).unwrap_or("")).contains(&f),
        }),
        What::Id(_) => Out::Id(str_at(rec, col.path).to_string()),
        What::Rank(i) => Out::Plain(at(i).and_then(Value::as_str).unwrap_or("").to_string()),
        What::HasColor => yes(flags_of(str_at(rec, "data.flags")).contains(&HAS_COLOR) || value_at(rec, col.path).is_some_and(Value::is_array)),
        What::Color(i) => Out::Plain((at(i).map_or(0, whole) & 0xff).to_string()),
        What::Shown(_) if kind == INTERIOR => Out::Text(str_at(rec, col.path).to_string()),
        What::Shown(_) => Out::Text(names.of(kind, rec)),
    }
}

/// The skills' and magic effects' names: each a game setting's text, by the record's own number.
#[derive(Default)]
struct SettingNames {
    by_number: Vec<String>,
}

/// The place of the first skill's and the first effect's name among the game settings.
const FIRST_SKILL: &str = "sSkillBlock";
const FIRST_EFFECT: &str = "sEffectWaterBreathing";

impl SettingNames {
    fn of(&self, kind: &str, rec: &Value) -> String {
        number_of(kind, rec).and_then(|i| self.by_number.get(i)).cloned().unwrap_or_default()
    }
}

/// The magic effects in number order: the names of their settings without `sEffect`, which the records' own
/// names differ from here and there, so the record's are taken in the order the crate has them.
fn effects() -> &'static [String] {
    static E: std::sync::OnceLock<Vec<String>> = std::sync::OnceLock::new();
    E.get_or_init(|| {
        (0..143i32)
            .map_while(|i| {
                // An effect's name by its number, from a record of the number alone.
                let mut b = b"MGEF".to_vec();
                b.extend_from_slice(&12u32.to_le_bytes());
                b.extend_from_slice(&[0; 8]);
                b.extend_from_slice(b"INDX");
                b.extend_from_slice(&4u32.to_le_bytes());
                b.extend_from_slice(&i.to_le_bytes());
                crate::plugin::record_value(&b).ok()?.get("effect_id")?.as_str().map(str::to_string)
            })
            .collect()
    })
}

/// A skill's or a magic effect's number.
fn number_of(kind: &str, rec: &Value) -> Option<usize> {
    match kind {
        "SKIL" => SKILLS.iter().position(|s| *s == str_at(rec, "skill_id")),
        _ => effects().iter().position(|s| s == str_at(rec, "effect_id")),
    }
}

// -- dialogue ---------------------------------------------------------------------------

/// The kinds of topic in number order.
const TOPIC_KINDS: [&str; 5] = ["Topic", "Voice", "Greeting", "Persuasion", "Journal"];

/// The topics the Construction Set keeps in lists of its own, written between the journals and the topics.
const FIXED: [(&str, &[&str]); 3] = [
    ("Voice", &["Hello", "Idle", "Intruder", "Thief", "Hit", "Attack", "Flee"]),
    (
        "Greeting",
        &["Greeting 0", "Greeting 1", "Greeting 2", "Greeting 3", "Greeting 4", "Greeting 5", "Greeting 6", "Greeting 7", "Greeting 8", "Greeting 9"],
    ),
    (
        "Persuasion",
        &[
            "Info Refusal", "Admire Success", "Admire Fail", "Intimidate Success", "Intimidate Fail", "Taunt Success", "Taunt Fail", "Service Refusal",
            "Bribe Success", "Bribe Fail",
        ],
    ),
];

/// The condition kinds and comparisons as a table writes them.
const CONDITIONS: [(&str, &str); 12] = [
    ("Function", "Function"),
    ("Global", "Global"),
    ("Local", "Local"),
    ("Journal", "Journal"),
    ("Item", "Item"),
    ("Dead", "Dead"),
    ("NotId", "Not ID"),
    ("NotFaction", "Not Faction"),
    ("NotClass", "Not Class"),
    ("NotRace", "Not Race"),
    ("NotCell", "Not Cell"),
    ("NotLocal", "Not Local"),
];
const COMPARISONS: [(&str, &str); 6] = [("Equal", "="), ("NotEqual", "!="), ("Greater", ">"), ("GreaterEqual", ">="), ("Less", "<"), ("LessEqual", "<=")];

/// The condition functions by number, as the Construction Set spells them.
const FUNCTIONS: [&str; 74] = [
    "Reaction Low", "Reaction High", "Rank Requirement", "Reputation", "Health Percent", "PC Reputation", "PC Level", "PC Health Percent", "PC Magicka",
    "PC Fatigue", "PC Strength", "PC Block", "PC Armorer", "PC Medium Armor", "PC Heavy Armor", "PC Blunt Weapon", "PC Long Blade", "PC Axe", "PC Spear",
    "PC Athletics", "PC Enchant", "PC Destruction", "PC Alteration", "PC Illusion", "PC Conjuration", "PC Mysticism", "PC Restoration", "PC Alchemy",
    "PC Unarmored", "PC Security", "PC Sneak", "PC Acrobatics", "PC Light Aarmor", "PC Short Blade", "PC Marksman", "PC Mercantile", "PC Speechcraft",
    "PC Hand To Hand", "PC Sex", "PC Expelled", "PC Common Disease", "PC Blight Disease", "PC Clothing Modifier", "PC Crime Level", "Same Sex", "Same Race",
    "Same Faction", "Faction Rank Difference", "Detected", "Alarmed", "Choice", "PC Intelligence", "PC Willpower", "PC Agility", "PC Speed", "PC Endurance",
    "PC Personality", "PC Luck", "PC Corprus", "Weather", "PC Vampire", "Level", "Attacked", "Talked To PC", "PC Health", "Creature Target", "Friend Hit",
    "Fight", "Hello", "Alarm", "Flee", "Should Attack", "Werewolf", "PC Werewolf Kills",
];

/// What a response row's columns are called, by place.
const RESPONSE: [&str; 18] = [
    "Previous ID", "ID", "Next ID", "Type", "Topic", "Text", "Result", "Disposition", "Rank", "Sex", "PC rank", "Speaker", "Race", "Class", "Faction", "Cell",
    "PC faction", "Sound",
];

/// The Construction Set's name of a condition function.
fn function_name(name: &str) -> &'static str {
    static AT: std::sync::OnceLock<std::collections::HashMap<String, usize>> = std::sync::OnceLock::new();
    let at = AT.get_or_init(|| {
        let v = crate::fields::filter_choices();
        v["functions"].as_array().into_iter().flatten().enumerate().filter_map(|(i, f)| Some((f.as_str()?.to_string(), i))).collect()
    });
    at.get(name).and_then(|i| FUNCTIONS.get(*i)).copied().unwrap_or(FUNCTIONS[0])
}

/// A response's row, each field as it is written (without the tabs).
fn response_row(prev: &str, next: &str, topic: &str, kind: &str, key: &str, rec: &Value) -> Vec<String> {
    let q = |s: &str| format!("\"{s}\"");
    let id = |s: &str| if s.is_empty() { String::new() } else { q(s) };
    let text = |s: &str| if s.is_empty() { String::new() } else { quoted(s) };
    let n = |v: i64| if v == 0 { String::new() } else { v.to_string() };
    let faction = |s: &str| if s == "FFFF" { "-NO FACTION-".to_string() } else { id(s) };
    let s = |p: &str| str_at(rec, p);
    let mut row = vec![
        q(prev),
        q(key),
        q(next),
        q(kind),
        q(topic),
        text(s("text")),
        if kind == "Journal" { String::new() } else { text(s("script_text")) },
        n(int_at(rec, "data.disposition")),
        n(int_at(rec, "data.speaker_rank")),
        if s("data.speaker_sex") == "Any" { String::new() } else { s("data.speaker_sex").to_string() },
        n(int_at(rec, "data.player_rank")),
        id(s("speaker_id")),
        id(s("speaker_race")),
        id(s("speaker_class")),
        faction(s("speaker_faction")),
        id(s("speaker_cell")),
        faction(s("player_faction")),
        id(s("sound_path")),
    ];
    let mut slots: [[String; 4]; 6] = Default::default();
    for (i, f) in rec.get("filters").and_then(Value::as_array).into_iter().flatten().enumerate() {
        let g = |k: &str| f.get(k).and_then(Value::as_str).unwrap_or("");
        let Some((ftype, shown)) = CONDITIONS.iter().find(|(t, _)| *t == g("filter_type")) else { continue };
        let Some(slot) = slots.get_mut(f.get("index").and_then(Value::as_u64).map_or(i, |x| x as usize)) else { continue };
        let what = if *ftype == "Function" { function_name(g("function")) } else { g("id") };
        let value = f.get("value").and_then(|v| v.get("data")).and_then(Value::as_f64).unwrap_or(0.0);
        let cmp = COMPARISONS.iter().find(|(c, _)| *c == g("comparison")).map_or("=", |(_, s)| *s);
        *slot = [shown.to_string(), what.to_string(), cmp.to_string(), fixed(value, 2)];
    }
    row.extend(slots.into_iter().flatten());
    row.push(if kind == "Journal" {
        let state = s("quest_state");
        let d = |x: &str| u8::from(state == x);
        format!("Q{}{}{}", d("Name"), d("Finished"), d("Restart"))
    } else {
        String::new()
    });
    row
}

/// One response where it stands: its neighbours, topic and kind.
struct Spoken<'a> {
    prev: String,
    next: String,
    kind: String,
    line: &'a crate::dialogue_graph::Line,
}

/// Every response in the order a table lists them; and how many are of topics the Construction Set has no
/// list for (a voice, greeting or persuasion topic by another name).
fn spoken(index: &crate::dialogue_graph::DialogueIndex) -> (Vec<Spoken<'_>>, usize) {
    let kind_of = |low: &str| {
        let k = index.kind(low);
        if k.is_empty() { "Topic".to_string() } else { k }
    };
    let mut order: Vec<(String, String)> = Vec::new();
    let of = |kind: &str| -> Vec<(String, String)> { index.lines.keys().filter(|l| kind_of(l) == kind).map(|l| (l.clone(), kind.to_string())).collect() };
    order.extend(of("Journal"));
    for (kind, names) in FIXED {
        for n in names {
            let low = n.to_lowercase();
            if index.lines.contains_key(&low) && kind_of(&low) == kind {
                order.push((low, kind.to_string()));
            }
        }
    }
    order.extend(of("Topic"));
    let listed: std::collections::HashSet<&String> = order.iter().map(|(l, _)| l).collect();
    let left = index.lines.iter().filter(|(l, _)| !listed.contains(l)).map(|(_, v)| v.len()).sum();
    let mut out = Vec::new();
    for (low, kind) in &order {
        let Some(lines) = index.lines.get(low) else { continue };
        for (i, line) in lines.iter().enumerate() {
            out.push(Spoken {
                prev: if i > 0 { lines[i - 1].key.clone() } else { String::new() },
                next: lines.get(i + 1).map(|l| l.key.clone()).unwrap_or_default(),
                kind: kind.clone(),
                line,
            });
        }
    }
    (out, left)
}

// -- reading back -----------------------------------------------------------------------

/// One change a table makes: a record's column, from and to.
struct Change {
    tag: String,
    id: String,
    column: String,
    from: String,
    to: String,
}

/// One thing a table says that was not done, and why (`line` from 1).
struct Problem {
    line: usize,
    id: String,
    message: String,
}

/// What a table read back would do.
pub struct Plan {
    table: &'static Table,
    rows: usize,
    changes: Vec<Change>,
    problems: Vec<Problem>,
    /// Per record (tag, key, the plugins to look in when they are known): the fields to set.
    sets: Vec<(String, String, Option<Vec<String>>, Vec<(String, Value)>)>,
}

impl Plan {
    /// As the page reads it: `{table, label, rows, records, fields, changes: [[tag, id, column, from, to]],
    /// problems: [[line, id, message]], problemCount}` (the lists cut at 2,000).
    pub fn view(&self) -> Value {
        json!({
            "table": self.table.key, "label": self.table.label, "rows": self.rows,
            "records": self.sets.len(), "fields": self.changes.len(), "problemCount": self.problems.len(),
            "changes": self.changes.iter().take(LIST_LIMIT).map(|c| json!([c.tag, c.id, c.column, c.from, c.to])).collect::<Vec<_>>(),
            "problems": self.problems.iter().take(LIST_LIMIT).map(|p| json!([p.line, p.id, p.message])).collect::<Vec<_>>(),
        })
    }
}

/// A table's bytes as text: UTF-8 when it is that (a byte order mark, or bytes that read as nothing else),
/// else the load order's code page.
pub fn decode(bytes: &[u8]) -> Result<String, EditError> {
    if bytes.starts_with(&[0xff, 0xfe]) || bytes.starts_with(&[0xfe, 0xff]) {
        return err("the file is saved as Unicode (UTF-16) text: save it as tab-delimited text");
    }
    let body = bytes.strip_prefix(&[0xef, 0xbb, 0xbf]).unwrap_or(bytes);
    if body.contains(&0) {
        return err("this is not a text file");
    }
    if let Ok(s) = std::str::from_utf8(body) {
        return Ok(s.to_string());
    }
    Ok(crate::plugin::code_page().decode_without_bom_handling(body).0.into_owned())
}

/// The table whose file this looks like, by its first row.
fn guess(text: &str) -> Option<&'static Table> {
    let row = text.lines().find(|l| !l.trim().is_empty())?;
    let f: Vec<&str> = row.split('\t').map(bare).collect();
    let tag = f[0].trim().to_uppercase();
    if tag == "CELL" {
        // An exterior's second and third columns are its grid.
        let grid = f.len() > 3 && f[1].trim().parse::<i32>().is_ok() && f[2].trim().parse::<i32>().is_ok();
        return table_of(if grid { "cell-exteriors" } else { "cell-interiors" });
    }
    if let Some(t) = TABLES.iter().find(|t| t.kinds.contains(&tag.as_str()) && tag != "INFO" && tag != "GMST") {
        return Some(t);
    }
    if f.len() > 5 && TOPIC_KINDS.iter().any(|k| f[3].eq_ignore_ascii_case(k)) {
        return table_of("dialogue");
    }
    let named = f.len() > 1 && crate::gmst::is_known(f[1]);
    if f[0].trim().parse::<usize>().is_ok() && named { table_of("gamesettings") } else { None }
}

/// A whole number typed in a table, in range.
fn read_int(raw: &str, (lo, hi): (i64, i64)) -> Result<i64, String> {
    let t = raw.trim();
    // A spreadsheet may write a whole number with its zeros.
    let t = t.split_once('.').filter(|(_, z)| z.bytes().all(|b| b == b'0')).map_or(t, |(n, _)| n);
    let n: i64 = t.parse().map_err(|_| format!("\"{raw}\" is not a whole number"))?;
    if (lo..=hi).contains(&n) { Ok(n) } else { Err(format!("{n} is outside {lo}..{hi}")) }
}

fn read_float(raw: &str) -> Result<f64, String> {
    let t = raw.trim();
    let n: f64 = t.parse().map_err(|_| format!("\"{raw}\" is not a number"))?;
    if n.is_finite() && (n as f32).is_finite() { Ok(f64::from(n as f32)) } else { Err(format!("\"{raw}\" is not a number a record can hold")) }
}

/// 1 or 0, in the Construction Set's words for them.
fn read_yes(raw: &str) -> Result<bool, String> {
    match raw.trim().to_lowercase().as_str() {
        "1" | "t" | "y" | "true" | "yes" => Ok(true),
        "0" | "f" | "n" | "false" | "no" => Ok(false),
        _ => Err(format!("\"{raw}\" is not 1 or 0")),
    }
}

/// What a record's whole number may be in a table: the field's own range, a byte or a word it keeps signed
/// read from the number the Construction Set prints for it.
fn read_width(raw: &str, w: Width, bounds: Option<(i128, i128)>) -> Result<i64, String> {
    let (full, half) = match w {
        Width::Byte => (0xff, 0x7f),
        Width::Word => (0xffff, 0x7fff),
        Width::Long => (0x7fff_ffff, 0x7fff_ffff),
    };
    let signed = bounds.is_some_and(|(lo, _)| lo < 0);
    let top = bounds.map_or(full, |(_, hi)| (hi as i64).min(full));
    match w {
        Width::Long => read_int(raw, (if signed { -0x8000_0000 } else { 0 }, top)),
        // A field kept signed prints 128 and up (32768 and up) for what is below 0: taken back as printed.
        _ if signed => read_int(raw, (0, full)).map(|n| if n > half { n - full - 1 } else { n }),
        _ => read_int(raw, (0, top)),
    }
}

/// One flag set or cleared, the others kept, in the order the field declares them.
fn with_flag(current: &str, kind: Option<&str>, flag: &str, on: bool) -> String {
    let mut have: Vec<&str> = flags_of(current).into_iter().filter(|f| *f != flag).collect();
    if on {
        have.push(flag);
        let order = kind.and_then(flags_name).map(flag_options).unwrap_or(&[]);
        have.sort_by_key(|f| order.iter().position(|o| o == f).unwrap_or(usize::MAX));
    }
    have.join(" | ")
}

/// A list's nth value set, the list made as long as it takes.
fn set_nth(work: &mut Value, path: &str, i: usize, len: usize, v: Value, blank: &Value) -> Result<(), String> {
    let mut list = value_at(work, path).and_then(Value::as_array).cloned().unwrap_or_default();
    while list.len() < len.max(i + 1) {
        list.push(blank.clone());
    }
    list[i] = v;
    set_at(work, path, Value::Array(list)).map_err(|e| e.0)
}

/// The records a table read back is compared with, by tag, each read once.
type Pool = IndexMap<String, IndexMap<String, Value>>;

/// What the columns of a row look up.
struct Lookup<'a> {
    kind: &'a str,
    pool: &'a Pool,
    names: &'a SettingNames,
}

impl Lookup<'_> {
    /// A record's id as spelled, when the load order has one of the tag.
    fn spelled(&self, tag: &str, id: &str) -> Option<String> {
        self.pool.get(tag).and_then(|m| m.get(&id.trim().to_lowercase())).map(record_key)
    }

    /// One column of a row read into `work`: what it now is, or `None` when that is what it was.
    /// `now` is how the column reads in the record, `row` the whole row's fields.
    fn read(&self, col: &Col, raw: &str, now: &str, work: &mut Value, row: &Row) -> Result<Option<String>, String> {
        let kind = type_of(tag_text(self.kind)).and_then(|t| field_kind(t, col.path));
        let bounds = kind.and_then(int_bounds);
        let field = bare(raw);
        let set = |work: &mut Value, v: Value| set_at(work, col.path, v).map_err(|e| e.0);
        match col.what {
            What::Name(max) => {
                let v = unquoted(raw);
                if quoted(&v) == quoted(now) {
                    return Ok(None);
                }
                let n = v.chars().count();
                if n > max {
                    return Err(format!("the name is {n} characters: {max} at most"));
                }
                set(work, json!(v))?;
                Ok(Some(v))
            }
            What::Text => {
                let v = unquoted(raw);
                if quoted(&v) == quoted(now) {
                    return Ok(None);
                }
                set(work, json!(v))?;
                Ok(Some(v))
            }
            // Read with the name beside it.
            What::TypeNumber(names) => {
                if row.has_next {
                    return Ok(None);
                }
                let i = read_int(field, (0, names.len() as i64 - 1))? as usize;
                if now == i.to_string() {
                    return Ok(None);
                }
                set(work, json!(names[i].0))?;
                Ok(Some(i.to_string()))
            }
            What::TypeName(names) => {
                let number = read_int(row.before, (0, names.len() as i64 - 1));
                let by_name = names.iter().position(|(_, n)| n.eq_ignore_ascii_case(field.trim()));
                let was = names.iter().position(|(_, n)| *n == now).unwrap_or(0);
                match by_name {
                    // The name wins over the number, as in the Construction Set.
                    Some(i) if i != was => {
                        set(work, json!(names[i].0))?;
                        Ok(Some(names[i].1.into()))
                    }
                    Some(i) => match number {
                        Ok(n) if n as usize != i => Err(format!(
                            "the type number is {n} ({}) but the type beside it is {}: the name decides, so change the name",
                            names[n as usize].1, names[i].1
                        )),
                        Ok(_) => Ok(None),
                        Err(e) => Err(format!("type number: {e}")),
                    },
                    None => Err(format!("there is no type \"{field}\"")),
                }
            }
            What::Number(names) => {
                let i = if matches!(col.label, "Scroll") { usize::from(read_yes(field)?) } else { read_int(field, (0, names.len() as i64 - 1))? as usize };
                if now == i.to_string() {
                    return Ok(None);
                }
                set(work, json!(names[i].0))?;
                Ok(Some(i.to_string()))
            }
            What::Skill => {
                let i = read_int(field, (-1, 26))?;
                if now == i.to_string() {
                    return Ok(None);
                }
                set(work, json!(usize::try_from(i).map_or("None", |i| SKILLS[i])))?;
                Ok(Some(i.to_string()))
            }
            What::Int(w) => {
                // Compared as printed first: a record past the range it prints in is left alone.
                if field.trim() == now {
                    return Ok(None);
                }
                let bounds = match col.label {
                    "Attribute" => Some((0, 7)),
                    "Specialization" => Some((0, 2)),
                    _ => bounds,
                };
                let v = read_width(field, w, bounds)?;
                if wrapped(v, w).to_string() == now {
                    return Ok(None);
                }
                set(work, json!(v))?;
                Ok(Some(wrapped(v, w).to_string()))
            }
            What::IntAt(i, len, w) => {
                if field.trim() == now {
                    return Ok(None);
                }
                let v = read_width(field, w, None)?;
                if v.to_string() == now {
                    return Ok(None);
                }
                set_nth(work, col.path, i, len, json!(v), &json!(0))?;
                Ok(Some(v.to_string()))
            }
            What::Float | What::FloatAt(..) => {
                let v = read_float(field)?;
                let to = fixed(v, 2);
                if to == now {
                    return Ok(None);
                }
                match col.what {
                    What::FloatAt(i, len) => set_nth(work, col.path, i, len, json!(v), &json!(0.0))?,
                    _ => set(work, json!(v))?,
                }
                Ok(Some(to))
            }
            What::Flag(f) => {
                let on = read_yes(field)?;
                if on == (now == "1") {
                    return Ok(None);
                }
                let current = match value_at(work, col.path) {
                    Some(Value::String(s)) => s.clone(),
                    None | Some(Value::Null) => String::new(),
                    Some(_) => return Err("this record's flags have a bit the Editor has no name for: change it in the record's window".into()),
                };
                set(work, json!(with_flag(&current, kind, f, on)))?;
                Ok(Some(if on { "1" } else { "0" }.into()))
            }
            What::Id(tag) => {
                if field.trim().eq_ignore_ascii_case(now) {
                    return Ok(None);
                }
                if field.trim().is_empty() {
                    return Err("an empty one is not read: clear it in the record's window".into());
                }
                let Some(id) = self.spelled(tag, field) else {
                    return Err(format!("the load order has no {} {field}", tag_word(tag)));
                };
                set(work, json!(id))?;
                Ok(Some(id))
            }
            What::Rank(i) => {
                if field == now {
                    return Ok(None);
                }
                let n = field.chars().count();
                if n >= MAX_NAME {
                    return Err(format!("the rank name is {n} characters: {} at most", MAX_NAME - 1));
                }
                set_nth(work, col.path, i, 0, json!(field), &json!(""))?;
                Ok(Some(field.to_string()))
            }
            What::HasColor => {
                let on = read_yes(field)?;
                if on == (now == "1") {
                    return Ok(None);
                }
                let flags = with_flag(str_at(work, "data.flags"), field_kind("Cell", "data.flags"), HAS_COLOR, on);
                set_at(work, "data.flags", json!(flags)).map_err(|e| e.0)?;
                set(work, if on { json!([0, 0, 0, 0]) } else { Value::Null })?;
                Ok(Some(if on { "1" } else { "0" }.into()))
            }
            What::Color(i) => {
                let v = read_int(field, (0, 255))?;
                if v.to_string() == now {
                    return Ok(None);
                }
                if !value_at(work, col.path).is_some_and(Value::is_array) {
                    if v == 0 {
                        return Ok(None);
                    }
                    return Err("the cell has no map color of its own: set \"Has a map color\" to 1".into());
                }
                set_nth(work, col.path, i, 4, json!(v), &json!(0))?;
                Ok(Some(v.to_string()))
            }
            What::Shown(why) => {
                if quoted(&unquoted(raw)) == quoted(now) || (self.kind != INTERIOR && self.names.by_number.is_empty()) {
                    return Ok(None);
                }
                Err(why.into())
            }
        }
    }
}

/// What a column needs of its row: the field before it, and whether another follows.
struct Row<'a> {
    before: &'a str,
    has_next: bool,
}

fn tag_word(tag: &str) -> &'static str {
    match tag {
        "FACT" => "faction",
        "CLAS" => "class",
        "RACE" => "race",
        _ => "record",
    }
}

/// The columns an auto-calculated NPC does not keep: the game works them out.
fn worked_out(col: &Col) -> bool {
    col.path.starts_with("data.stats") || col.path == "data.reputation"
}

/// Whether an NPC is auto-calculated.
fn auto(rec: &Value) -> bool {
    flags_of(str_at(rec, "npc_flags")).contains(&"AUTO_CALCULATE")
}

/// The keys of a type the pool changes or makes, lower case.
fn touched(queue: &PatchQueue, record_type: &str) -> IndexSet<String> {
    let mut out: IndexSet<String> = queue.fields().iter().filter(|((t, _), _)| t == record_type).map(|((_, k), _)| k.to_lowercase()).collect();
    out.extend(queue.selections().iter().filter(|s| s.record_type == record_type).map(|s| s.key.to_lowercase()));
    out.extend(queue.new_records().filter(|m| m.record_type == record_type).map(|m| m.key.to_lowercase()));
    out
}

impl Editor {
    /// Every record of a tag as the pool leaves it, by key (lower case), in the order they are first met; a
    /// deleted one is not in it. Cells come without their references.
    fn table_records(&self, tag: &str) -> IndexMap<String, Value> {
        let Some(record_type) = type_of(tag) else { return IndexMap::new() };
        let mut out: IndexMap<String, Value> = IndexMap::new();
        let lay = |out: &mut IndexMap<String, Value>, k: &String, r: &Value| {
            if deletes(r) {
                out.shift_remove(k);
            } else if type_name(r) == record_type {
                out.insert(k.clone(), r.clone());
            }
        };
        let cells = tag == "CELL";
        let of = |plugin: &str, key: &str| -> Option<Value> {
            if cells { self.session.cell_heads(plugin).get(key).cloned() } else { self.session.records(plugin, tag).get(key).cloned() }
        };
        if cells {
            for name in self.session.order() {
                for (k, r) in &self.session.cell_heads(name) {
                    lay(&mut out, k, r);
                }
            }
        } else {
            self.session.warm(&[tag]);
            for name in self.session.order() {
                for (k, r) in self.session.records(name, tag).iter() {
                    lay(&mut out, k, r);
                }
            }
        }
        for s in self.queue.selections().iter().filter(|s| s.record_type == record_type) {
            let low = s.key.to_lowercase();
            if let Some(r) = of(&s.plugin, &low) {
                lay(&mut out, &low, &r);
            }
        }
        for ((t, key), choices) in self.queue.fields().iter() {
            let low = key.to_lowercase();
            if t != record_type || !out.contains_key(&low) {
                continue;
            }
            for ch in choices {
                let value = match ch {
                    Choice::Value { value, .. } => Some(value.clone()),
                    Choice::Plugin { path, plugin } => of(plugin, &low).and_then(|r| value_at(&r, path).cloned()),
                };
                if let (Some(v), Some(rec)) = (value, out.get_mut(&low)) {
                    let _ = set_at(rec, ch.path(), v);
                }
            }
            if out.get(&low).is_some_and(deletes) {
                out.shift_remove(&low);
            }
        }
        for made in self.queue.new_records().filter(|m| m.record_type == record_type) {
            let mut r = made.record.clone();
            if cells && let Some(m) = r.as_object_mut() {
                m.insert("references".into(), json!([]));
            }
            lay(&mut out, &made.key.to_lowercase(), &r);
        }
        out
    }

    /// The skills' or magic effects' names from the game settings.
    fn numbered_names(&self, kind: &str) -> SettingNames {
        let first = match kind {
            "SKIL" => FIRST_SKILL,
            "MGEF" => FIRST_EFFECT,
            _ => return SettingNames::default(),
        };
        let all = crate::gmst::by_number();
        let Some(at) = all.iter().position(|n| *n == first) else { return SettingNames::default() };
        let settings = self.table_records("GMST");
        let count = if kind == "SKIL" { SKILLS.len() } else { effects().len() };
        SettingNames { by_number: all.iter().skip(at).take(count).map(|n| settings.get(&n.to_lowercase()).map(|r| str_at(r, "value.data").to_string()).unwrap_or_default()).collect() }
    }

    /// An NPC as the Construction Set lists it: one that is auto-calculated with the numbers worked out.
    fn npc_shown(rec: &Value, tools: &crate::play_services::AutoTools, pool: &Pool) -> Value {
        if !auto(rec) {
            return rec.clone();
        }
        let of = |tag: &str, p: &str| pool.get(tag).and_then(|m| m.get(&str_at(rec, p).trim().to_lowercase()));
        let s = tools.stats(rec, of("RACE", "race"), of("CLAS", "class"));
        let mut shown = rec.clone();
        shown["data"]["stats"] = json!({"attributes": s.attributes, "health": s.health, "magicka": s.magicka, "fatigue": s.fatigue});
        shown["data"]["reputation"] = json!(s.reputation);
        shown
    }

    /// The records a kind's rows are of, and what its columns look up.
    fn table_pool(&self, kinds: &[&str]) -> Pool {
        let mut pool = Pool::new();
        let mut tags: Vec<&str> = kinds.iter().map(|k| tag_text(k)).collect();
        if tags.contains(&"NPC_") {
            tags.extend(["FACT", "CLAS", "RACE"]);
        }
        for t in tags {
            pool.insert(t.to_string(), self.table_records(t));
        }
        pool
    }

    /// A table written: its text, how many rows it has and what is worth saying about it. `new`: only the
    /// records the plugin being edited has or the pool changes (the menu's "New").
    pub fn text_table(&self, table: &Table, new: bool) -> (String, usize, Vec<String>) {
        let mut out = String::new();
        let mut rows = 0;
        let mut notes = Vec::new();
        let only = |record_type: &str| -> Option<IndexSet<String>> {
            new.then(|| {
                let mut keys = touched(&self.queue, record_type);
                let active = &self.queue.active;
                if let (Some(name), Some(tag)) = (self.session.order().iter().find(|n| n.eq_ignore_ascii_case(active)), tag_of(record_type)) {
                    if tag == "CELL" {
                        keys.extend(self.session.cell_heads(name).into_keys());
                    } else {
                        keys.extend(self.session.records(name, tag).keys().cloned());
                    }
                }
                keys
            })
        };
        match table.kinds[0] {
            "INFO" => {
                let changed = new.then(|| touched(&self.queue, "DialogueInfo"));
                let active = self.queue.active.to_lowercase();
                let index = self.dialogue_index();
                let (lines, left) = spoken(&index);
                for s in &lines {
                    let l = s.line;
                    if changed.as_ref().is_some_and(|c| {
                        !c.contains(&l.key.to_lowercase()) && !l.plugins.iter().any(|p| p == PATCH || (!active.is_empty() && p.to_lowercase() == active))
                    }) {
                        continue;
                    }
                    for f in response_row(&s.prev, &s.next, &l.topic, &s.kind, &l.key, &l.rec) {
                        out.push_str(&f);
                        out.push('\t');
                    }
                    out.push_str("\r\n");
                    rows += 1;
                }
                if left > 0 {
                    notes.push(format!("{left} response(s) of voice, greeting or persuasion topics the Construction Set does not have were left out"));
                }
            }
            "GMST" => {
                let settings = self.table_records("GMST");
                let keys = only("GameSetting");
                for (i, name) in crate::gmst::by_number().iter().enumerate() {
                    let low = name.to_lowercase();
                    let Some(rec) = settings.get(&low).filter(|_| keys.as_ref().is_none_or(|k| k.contains(&low))) else { continue };
                    let row = setting_row(i, name, rec);
                    out.push_str(&format!("\"{}\"\t\"{}\"\t{}\t{}\t{}\t\r\n", row[0], row[1], if row[2].is_empty() { String::new() } else { quoted(&row[2]) }, row[3], row[4]));
                    rows += 1;
                }
                let unknown = settings.values().filter(|r| !crate::gmst::is_known(&record_key(r))).count();
                if unknown > 0 && !new {
                    notes.push(format!("{unknown} game setting(s) the game does not know were left out"));
                }
            }
            _ => {
                let pool = self.table_pool(table.kinds);
                for kind in table.kinds {
                    let names = self.numbered_names(kind);
                    let tag = tag_text(kind);
                    let record_type = type_of(tag).unwrap_or("");
                    let keys = only(record_type);
                    let tools = (*kind == "NPC_").then(|| self.auto_tools());
                    let mut records: Vec<(&String, &Value)> = pool.get(tag).into_iter().flatten().collect();
                    if matches!(tag, "SKIL" | "MGEF") {
                        records.sort_by_key(|(_, r)| number_of(kind, r));
                    }
                    for (key, rec) in records {
                        if keys.as_ref().is_some_and(|k| !k.contains(key)) || (tag == "CELL" && crate::key::is_interior(rec) != (*kind == INTERIOR)) {
                            continue;
                        }
                        let shown = tools.as_ref().map(|t| Editor::npc_shown(rec, t, &pool));
                        let rec = shown.as_ref().unwrap_or(rec);
                        Out::Plain(tag.into()).put(&mut out);
                        for f in key_fields(kind, rec) {
                            Out::Plain(f).put(&mut out);
                        }
                        for col in columns(kind) {
                            written(rec, col, kind, &names).put(&mut out);
                        }
                        out.push_str("\r\n");
                        rows += 1;
                    }
                }
            }
        }
        (out, rows, notes)
    }

    /// What reading `text` back as `table` would do (`None`: the table its first row looks like). Changes nothing.
    pub fn table_plan(&self, table: Option<&'static Table>, text: &str) -> Result<Plan, EditError> {
        let Some(table) = table.or_else(|| guess(text)) else {
            return err("the first row is not one of the Construction Set's tables: no known type, game setting or response");
        };
        let mut plan = Plan { table, rows: 0, changes: Vec::new(), problems: Vec::new(), sets: Vec::new() };
        let lines: Vec<(usize, &str)> = text.split('\n').map(|l| l.trim_end_matches('\r')).enumerate().map(|(i, l)| (i + 1, l)).filter(|(_, l)| !l.trim().is_empty()).collect();
        plan.rows = lines.len();
        match table.kinds[0] {
            "INFO" => self.plan_dialogue(&mut plan, &lines),
            "GMST" => self.plan_settings(&mut plan, &lines),
            _ => self.plan_records(&mut plan, &lines),
        }
        Ok(plan)
    }

    fn plan_records(&self, plan: &mut Plan, lines: &[(usize, &str)]) {
        let mut pool = self.table_pool(plan.table.kinds);
        // What the rows leave of each record they change: (kind, key) -> (record, fields).
        let mut work: IndexMap<(&'static str, String), (Value, IndexSet<&'static str>)> = IndexMap::new();
        let names: Vec<SettingNames> = plan.table.kinds.iter().map(|k| self.numbered_names(k)).collect();
        let tools = plan.table.kinds.contains(&"NPC_").then(|| self.auto_tools());
        for (line, text) in lines {
            let fields: Vec<&str> = text.split('\t').collect();
            let problem = |plan: &mut Plan, id: &str, message: String| plan.problems.push(Problem { line: *line, id: id.to_string(), message });
            let tag = bare(fields[0]).trim();
            let Some(at) = plan.table.kinds.iter().position(|k| tag_text(k) == tag) else {
                let message = if tag.is_empty() { "the row has no type".into() } else { format!("\"{tag}\" is not a type of this table ({})", plan.table.label) };
                problem(plan, "", message);
                continue;
            };
            let kind = plan.table.kinds[at];
            // The ID, or an exterior's grid.
            let (id, key, first) = if kind == EXTERIOR {
                let grid = |i: usize| fields.get(i).and_then(|f| read_int(bare(f), (-0x8000_0000, 0x7fff_ffff)).ok());
                match (grid(1), grid(2)) {
                    (Some(x), Some(y)) => (format!("({x}, {y})"), format!("({x}, {y})"), 3),
                    _ => {
                        problem(plan, "", "the row has no grid coordinates".into());
                        continue;
                    }
                }
            } else {
                let id = fields.get(1).map(|f| bare(f)).unwrap_or("").to_string();
                if id.trim().is_empty() {
                    problem(plan, "", "the row has no ID".into());
                    continue;
                }
                let key = match kind {
                    "SKIL" => id.trim().parse::<usize>().ok().and_then(|i| SKILLS.get(i)).map(|s| s.to_lowercase()),
                    "MGEF" => id.trim().parse::<usize>().ok().and_then(|i| effects().get(i)).map(|s| s.to_lowercase()),
                    // An ID as it is spelled first: a few in the game's own files end in a space.
                    _ => Some(id.to_lowercase()).filter(|k| pool.get(tag).is_some_and(|m| m.contains_key(k))).or_else(|| Some(id.trim().to_lowercase())),
                };
                let Some(key) = key else {
                    problem(plan, &id, "there is no such number".into());
                    continue;
                };
                (id, key, 2)
            };
            let Some(rec) = pool.get(tag).and_then(|m| m.get(&key)).filter(|r| tag != "CELL" || crate::key::is_interior(r) == (kind == INTERIOR)) else {
                problem(plan, &id, format!("the load order has no {} with this ID", plan.table.label));
                continue;
            };
            let mut now = rec.clone();
            let shown_id = record_key(rec);
            let mut paths: IndexSet<&'static str> = IndexSet::new();
            let cols = columns(kind);
            let shown = tools.as_ref().map(|t| Editor::npc_shown(rec, t, &pool)).unwrap_or_else(|| rec.clone());
            let was_auto = tag == "NPC_" && auto(rec);
            let look = Lookup { kind, pool: &pool, names: &names[at] };
            for (i, col) in cols.iter().enumerate() {
                // A column the row does not reach is left alone.
                let Some(raw) = fields.get(first + i).copied() else { break };
                let from = written(&shown, col, kind, &names[at]);
                // A color that is there only since this row said so.
                let from = if matches!(col.what, What::Color(_)) && rec.get("map_color").is_none_or(Value::is_null) { Out::Plain("0".into()) } else { from };
                let row = Row { before: if i > 0 { bare(fields[first + i - 1]) } else { "" }, has_next: fields.len() > first + i + 1 };
                let mut next = now.clone();
                let read = look.read(col, raw, from.raw(), &mut next, &row).and_then(|to| match to {
                    Some(_) if was_auto && worked_out(col) => Err("the NPC is auto-calculated: the game works this out".to_string()),
                    Some(to) if tag == "NPC_" && matches!(col.what, What::Flag(_)) && to == "0" && !rec["data"].get("stats").is_some_and(Value::is_object) => {
                        Err("the record has no attributes and skills of its own: turn Auto calculate off in its window".into())
                    }
                    to => Ok(to),
                });
                match read {
                    Ok(None) => {}
                    Ok(Some(to)) => {
                        now = next;
                        paths.insert(col.path);
                        if matches!(col.what, What::HasColor) {
                            paths.insert("data.flags");
                        }
                        plan.changes.push(Change { tag: tag.into(), id: shown_id.clone(), column: col.label.into(), from: from.raw().into(), to });
                    }
                    Err(e) => problem(plan, &shown_id, format!("{}: {e}", col.label)),
                }
            }
            if !paths.is_empty() {
                let entry = work.entry((kind, key.clone())).or_insert_with(|| (Value::Null, IndexSet::new()));
                entry.0 = now.clone();
                entry.1.extend(paths);
                if let Some(m) = pool.get_mut(tag) {
                    m.insert(key, now);
                }
            }
        }
        for ((kind, _), (rec, paths)) in work {
            let key = record_key(&rec);
            let set = paths.into_iter().map(|p| (p.to_string(), value_at(&rec, p).cloned().unwrap_or(Value::Null))).collect();
            plan.sets.push((tag_text(kind).to_string(), key, None, set));
        }
    }

    fn plan_settings(&self, plan: &mut Plan, lines: &[(usize, &str)]) {
        let mut settings = self.table_records("GMST");
        let all = crate::gmst::by_number();
        let mut set: IndexMap<String, Value> = IndexMap::new();
        for (line, text) in lines {
            let fields: Vec<&str> = text.split('\t').collect();
            let field = |i: usize| fields.get(i).copied().unwrap_or("");
            let name = bare(field(1)).trim();
            let mut problem = |message: String| plan.problems.push(Problem { line: *line, id: name.to_string(), message });
            match bare(field(0)).trim().parse::<usize>() {
                Ok(i) if i <= all.len() => {}
                _ => {
                    problem(format!("\"{}\" is not a game setting's number", bare(field(0))));
                    continue;
                }
            }
            // The number is only where to look first: the name decides.
            let Some(i) = all.iter().position(|n| n.eq_ignore_ascii_case(name)) else {
                problem("the game has no setting of this name".into());
                continue;
            };
            let low = name.to_lowercase();
            let Some(rec) = settings.get(&low) else {
                problem("no plugin of the load order has this setting".into());
                continue;
            };
            let now = setting_row(i, all[i], rec);
            let letter = all[i].as_bytes()[0].to_ascii_lowercase();
            let (own, what) = match letter {
                b's' => (2, "text"),
                b'i' => (3, "whole number"),
                _ => (4, "number"),
            };
            // The first of the three with something in it is the value.
            let Some(at) = (2..5).find(|i| !bare(field(*i)).is_empty()) else {
                if !now[own].is_empty() {
                    problem("the row has no value".into());
                }
                continue;
            };
            if at != own {
                problem(format!("the value is not in the {what} column, where this setting's belongs"));
                continue;
            }
            let read: Result<Option<(String, Value)>, String> = match letter {
                b's' => {
                    let v = unquoted(field(at));
                    Ok((quoted(&v) != quoted(&now[2])).then(|| (v.clone(), json!(v))))
                }
                b'i' => read_int(bare(field(at)), (-0x8000_0000, 0x7fff_ffff)).map(|v| (v.to_string() != now[3]).then(|| (v.to_string(), json!(v)))),
                _ => read_float(bare(field(at))).map(|v| (fixed(v, 4) != now[4]).then(|| (fixed(v, 4), json!(v)))),
            };
            match read {
                Err(e) => problem(e),
                Ok(None) => {}
                Ok(Some((to, v))) => {
                    plan.changes.push(Change { tag: "GMST".into(), id: record_key(rec), column: "Value".into(), from: now[own].clone(), to });
                    let mut rec = rec.clone();
                    let _ = set_at(&mut rec, "value.data", v.clone());
                    set.insert(record_key(&rec), v);
                    settings.insert(low, rec);
                }
            }
        }
        plan.sets = set.into_iter().map(|(k, v)| ("GMST".to_string(), k, None, vec![("value.data".to_string(), v)])).collect();
    }

    fn plan_dialogue(&self, plan: &mut Plan, lines: &[(usize, &str)]) {
        let index = self.dialogue_index();
        let (all, _) = spoken(&index);
        let by_id: std::collections::HashMap<(String, &str), &Spoken> = all.iter().map(|s| ((s.line.topic.to_lowercase(), s.line.key.as_str()), s)).collect();
        let mut set: IndexMap<String, (Vec<String>, IndexMap<String, Value>)> = IndexMap::new();
        for (line, text) in lines {
            let fields: Vec<&str> = text.split('\t').collect();
            let field = |i: usize| fields.get(i).copied().unwrap_or("");
            let id = bare(field(1)).trim();
            let topic = bare(field(4));
            // As it is spelled first: a topic of the game's own files ends in a space.
            let topic = if index.lines.contains_key(&topic.to_lowercase()) { topic } else { topic.trim() };
            let shown = if topic.is_empty() { id.to_string() } else { format!("{topic}: {id}") };
            let mut problem = |message: String| plan.problems.push(Problem { line: *line, id: shown.clone(), message });
            let Some(kind) = TOPIC_KINDS.iter().find(|k| k.eq_ignore_ascii_case(bare(field(3)).trim())) else {
                problem(format!("\"{}\" is not a kind of topic", bare(field(3))));
                continue;
            };
            if topic.is_empty() || id.is_empty() {
                problem(format!("the row has no {}", if topic.is_empty() { "topic" } else { "response ID" }));
                continue;
            }
            let low = topic.to_lowercase();
            if !index.lines.contains_key(&low) {
                problem("the load order has no such topic (a table makes none here)".into());
                continue;
            }
            let Some(s) = by_id.get(&(low, id)) else {
                problem("the topic has no such response (a table makes none here: use New in the dialogue window)".into());
                continue;
            };
            if s.kind != *kind {
                problem(format!("the topic is a {} topic, not {kind}", s.kind));
                continue;
            }
            let now = response_row(&s.prev, &s.next, &s.line.topic, &s.kind, &s.line.key, &s.line.rec);
            for (at, path) in [(5, "text"), (6, "script_text")] {
                if fields.len() <= at || (at == 6 && s.kind == "Journal") {
                    continue;
                }
                let v = unquoted(field(at));
                // A second row for the same response is compared with what the first left.
                let was = set.get(id).and_then(|(_, m)| m.get(path)).and_then(Value::as_str).map(str::to_string).unwrap_or_else(|| str_at(&s.line.rec, path).to_string());
                if (v.is_empty() && was.is_empty()) || quoted(&v) == quoted(&was) {
                    continue;
                }
                let n = v.chars().count();
                if at == 5 && n > MAX_RESPONSE {
                    problem(format!("Text: {n} characters: {MAX_RESPONSE} at most"));
                    continue;
                }
                plan.changes.push(Change { tag: "INFO".into(), id: shown.clone(), column: RESPONSE[at].into(), from: was, to: v.clone() });
                let e = set.entry(id.to_string()).or_insert_with(|| (s.line.plugins.iter().filter(|p| *p != PATCH).cloned().collect(), IndexMap::new()));
                e.1.insert(path.to_string(), json!(v));
            }
            // The rest is not read into a response that is there already.
            let other: Vec<&str> = (0..now.len())
                .filter(|i| ![1, 3, 4, 5, 6].contains(i) && *i < fields.len() && !bare(field(*i)).trim().eq_ignore_ascii_case(bare(&now[*i]).trim()))
                .map(|i| RESPONSE.get(i).copied().unwrap_or(if i < 42 { "Conditions" } else { "Journal flags" }))
                .fold(Vec::new(), |mut v, l| {
                    if !v.contains(&l) {
                        v.push(l);
                    }
                    v
                });
            if !other.is_empty() {
                problem(format!("only the text and the result are read into a response that is there already: {} left as they are", other.join(", ").to_lowercase()));
            }
        }
        plan.sets = set.into_iter().map(|(k, (plugins, m))| ("INFO".to_string(), k, Some(plugins).filter(|p| !p.is_empty()), m.into_iter().collect())).collect();
    }

    /// A plan put into the pool as one change (Undo takes it back whole): the plan's view with `applied`,
    /// the records changed.
    pub fn apply_table(&mut self, mut plan: Plan) -> Result<Value, EditError> {
        let sets = std::mem::take(&mut plan.sets);
        let count = sets.len();
        let mut applied = 0;
        let mut failed: Vec<Problem> = Vec::new();
        self.batch(|ed| {
            for (tag, key, plugins, fields) in &sets {
                let Some(found) = ed.find(tag, key, plugins.as_deref()) else {
                    failed.push(Problem { line: 0, id: key.clone(), message: "the record cannot be found any more".into() });
                    continue;
                };
                let mut ok = true;
                for (path, value) in fields {
                    // A map color is a field a cell may not have at all.
                    let done = if path == "map_color" { ed.queue_land_fields(&found, vec![("map_color", value.clone())]) } else { ed.set_field(&found, path, value) };
                    if let Err(e) = done {
                        ok = false;
                        failed.push(Problem { line: 0, id: key.clone(), message: format!("{path}: {}", e.0) });
                    }
                }
                applied += usize::from(ok);
            }
            Ok(())
        })?;
        plan.problems.extend(failed);
        let mut out = plan.view();
        out["records"] = json!(count);
        out["applied"] = json!(applied);
        Ok(out)
    }
}

/// A game setting's five columns: number, name, then its text, whole number or float.
fn setting_row(i: usize, name: &str, rec: &Value) -> [String; 5] {
    let mut row = [i.to_string(), name.to_string(), String::new(), String::new(), String::new()];
    let v = value_at(rec, "value.data");
    match name.as_bytes()[0].to_ascii_lowercase() {
        b's' => row[2] = v.and_then(Value::as_str).unwrap_or("").to_string(),
        b'i' => row[3] = v.map_or(0, whole).to_string(),
        _ => row[4] = fixed(v.and_then(Value::as_f64).unwrap_or(0.0), 4),
    }
    row
}

/// What a row names its record by: its ID, a number, or an exterior's grid.
fn key_fields(kind: &str, rec: &Value) -> Vec<String> {
    match kind {
        EXTERIOR => {
            let g = |i: usize| rec["data"]["grid"].get(i).map_or(0, whole).to_string();
            vec![g(0), g(1)]
        }
        "SKIL" | "MGEF" => vec![number_of(kind, rec).unwrap_or(0).to_string()],
        _ => vec![record_key(rec)],
    }
}

/// A table's text in the load order's code page, and how many rows have a character the page has not.
pub fn encode(text: &str) -> (Vec<u8>, usize) {
    let page = crate::plugin::code_page();
    let (bytes, _, lost) = page.encode(text);
    if !lost {
        return (bytes.into_owned(), 0);
    }
    // One `?` for each, as the plugin writer has it, not the encoder's number for it.
    let mut out = Vec::with_capacity(text.len());
    let mut rows = 0;
    for line in text.split_inclusive('\n') {
        let (b, _, bad) = page.encode(line);
        if !bad {
            out.extend_from_slice(&b);
            continue;
        }
        rows += 1;
        for ch in line.chars() {
            let mut buf = [0u8; 4];
            let (b, _, bad) = page.encode(ch.encode_utf8(&mut buf));
            if bad { out.push(b'?') } else { out.extend_from_slice(&b) }
        }
    }
    (out, rows)
}

#[cfg(test)]
#[path = "texttables_tests.rs"]
mod tests;
