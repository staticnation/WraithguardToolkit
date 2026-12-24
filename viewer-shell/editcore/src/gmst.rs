//! The game settings Morrowind.exe knows: their names (MWSE's list), the unpatched exe's own defaults for the number
//! settings, and a category for each, Wraithguard's own grouping by the words in the name (`data/gmst_names.txt`,
//! `cs-ghidra/archive/r36.md`). Verify notes a name the game does not know; the Object Window's Game setting tab shows the
//! category and the default beside the value.

use std::collections::HashMap;
use std::sync::OnceLock;

/// One known setting: its spelling and the exe's default (number settings only).
pub struct Known {
    pub name: &'static str,
    pub default: Option<&'static str>,
}

/// The known settings by lower-case name.
pub fn known() -> &'static HashMap<String, Known> {
    static NAMES: OnceLock<HashMap<String, Known>> = OnceLock::new();
    NAMES.get_or_init(|| {
        include_str!("../data/gmst_names.txt")
            .lines()
            .filter(|l| !l.starts_with('#') && !l.trim().is_empty())
            .filter_map(|l| {
                let mut f = l.split('\t');
                let _index = f.next()?;
                let name = f.next()?;
                Some((name.to_lowercase(), Known { name, default: f.next().filter(|d| !d.is_empty()) }))
            })
            .collect()
    })
}

/// How many settings the Construction Set numbers (its table at 0x6a8128, `cs-ghidra/archive/r59_text_tables.md` 2).
pub const COUNT: usize = 1521;

/// The known settings' names by number, as the Construction Set and the game number them (three of the file's numbers
/// have a second name, another spelling without the exe's spaces: the first is the exe's).
pub fn by_number() -> &'static [&'static str] {
    static NAMES: OnceLock<Vec<&'static str>> = OnceLock::new();
    NAMES.get_or_init(|| {
        let mut names = Vec::with_capacity(COUNT);
        for l in include_str!("../data/gmst_names.txt").lines().filter(|l| !l.starts_with('#')) {
            let mut f = l.split('\t');
            if let (Some(i), Some(name)) = (f.next().and_then(|i| i.parse::<usize>().ok()), f.next())
                && i == names.len()
            {
                names.push(name);
            }
        }
        names
    })
}

/// Whether the game knows a setting of this name (any case).
pub fn is_known(name: &str) -> bool {
    known().contains_key(&name.trim().to_lowercase())
}

/// The unpatched exe's own value for a number setting: what the game uses when no plugin sets it.
pub fn default_of(name: &str) -> Option<&'static str> {
    known().get(&name.trim().to_lowercase()).and_then(|k| k.default)
}

/// The known setting nearest `name` within two edits (letters added, dropped or changed; any case), when one is
/// nearest alone.
pub fn nearest(name: &str) -> Option<&'static str> {
    fn edits(a: &[u8], b: &[u8]) -> usize {
        let mut row: Vec<usize> = (0..=b.len()).collect();
        for (i, ca) in a.iter().enumerate() {
            let mut prev = row[0];
            row[0] = i + 1;
            for (j, cb) in b.iter().enumerate() {
                let cur = row[j + 1];
                row[j + 1] = (prev + usize::from(ca != cb)).min(row[j] + 1).min(cur + 1);
                prev = cur;
            }
        }
        row[b.len()]
    }
    let low = name.trim().to_lowercase();
    let mut best: Vec<(usize, &'static str)> =
        known().iter().filter(|(k, _)| k.len().abs_diff(low.len()) <= 2).map(|(k, n)| (edits(low.as_bytes(), k.as_bytes()), n.name)).filter(|(d, _)| *d <= 2).collect();
    best.sort();
    match best.as_slice() {
        [(d, n), rest @ ..] if rest.first().is_none_or(|(e, _)| e > d) => Some(n),
        _ => None,
    }
}

/// The groups, in the order they are tried: the first whose words the name has (any case) is its group. Wraithguard's
/// own grouping, read off the names; text settings (an `s` name) are Text whatever they say.
const GROUPS: [(&str, &[&str]); 13] = [
    ("Services", &["repair", "travel", "magesguild", "spellvalue", "spellmaking", "enchantmentvalue", "training", "alchemymod", "barter"]),
    ("Werewolf", &["werewolf"]),
    ("Fatigue", &["fatigue"]),
    ("Movement", &["walk", "run", "jump", "swim", "fly", "fall", "encumb", "strom", "breath", "suffocation", "headtrack", "vanity", "activatedist", "infodist"]),
    ("Combat", &["combat", "damage", "weapon", "block", "knock", "handtohand", "projectile", "thrown", "swing", "armor", "unarmored", "helm", "pauldron", "cuirass", "gauntlet", "greaves", "boots", "shield", "maxmod", "wound", "difficulty", "healthbar"]),
    ("Magic", &["spell", "magic", "enchant", "effect", "potion", "ingredient", "soul", "wort", "constant"]),
    ("Social", &["disp", "bribe", "bargain", "persuasion", "perdie", "pertemp", "permin", "reputation", "personalitymod", "luckmod", "levelmod", "autorep"]),
    ("Crime and sneaking", &["crime", "alarm", "bounty", "prison", "pickpocket", "sneak", "picklock", "trap", "pickmin", "pickmax"]),
    ("Sound", &["audio"]),
    ("AI", &["fight", "flee", "greet", "idle", "ai", "voice", "numbercreatures"]),
    ("Levelling", &["levelup", "skillbonus", "specialization", "leveluphealth"]),
    ("Graphics", &["water", "reflect"]),
    ("Respawning", &["corpse", "respawn", "months"]),
];

/// A setting's group: Text for a text (`s`) setting, else the first group whose words its name has, else Other.
pub fn category(name: &str) -> &'static str {
    let low = name.trim().to_lowercase();
    if low.starts_with('s') {
        return "Text";
    }
    let stem = low.get(1..).unwrap_or("");
    GROUPS.iter().find(|(_, words)| words.iter().any(|w| stem.contains(w))).map_or("Other", |(g, _)| g)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_defaults_and_groups() {
        assert!(is_known("fMinWalkSpeed") && is_known("FMINWALKSPEED") && is_known("fWereWolfIntellegence"));
        assert!(!is_known("fMinWalkSpeeed"));
        assert_eq!(by_number().len(), COUNT);
        assert_eq!((by_number()[0], by_number()[464], by_number()[COUNT - 1]), ("sMonthMorningstar", "fRepairMult", "sWitchhunter"));
        assert_eq!(nearest("fMinWalkSpeeed"), Some("fMinWalkSpeed"));
        assert_eq!(default_of("fMinWalkSpeed"), Some("150"));
        assert_eq!(default_of("iGreetDistanceMultiplier"), Some("10"));
        assert_eq!(default_of("fMagicItemRechargePerSecond"), Some("0.00277777"));
        assert_eq!(default_of("sMonthMorningstar"), None, "text settings carry no default here");
        assert_eq!(known().values().filter(|k| k.default.is_some()).count(), 341, "every i and f setting of the exe's table");
        assert!(known().values().all(|k| k.default.is_none() || matches!(k.name.as_bytes()[0], b'i' | b'f')));
        for (name, group) in [
            ("fMinWalkSpeed", "Movement"),
            ("fRepairMult", "Services"),
            ("fWereWolfRunMult", "Werewolf"),
            ("fFatigueRunBase", "Fatigue"),
            ("iHelmWeight", "Combat"),
            ("fEnchantmentMult", "Magic"),
            ("fDispRaceMod", "Social"),
            ("iCrimeKilling", "Crime and sneaking"),
            ("iGreetDistanceMultiplier", "AI"),
            ("iLevelupTotal", "Levelling"),
            ("fAudioDefaultMinDistance", "Sound"),
            ("fCorpseClearDelay", "Respawning"),
            ("sMonthMorningstar", "Text"),
            ("fMaxHeadTrackDistance", "Movement"),
            ("fAudioVoiceDefaultMaxDistance", "Sound"),
            ("iAutoRepFacMod", "Social"),
        ] {
            assert_eq!(category(name), group, "{name}");
        }
        // How many land in Other: kept small, so the grouping says something.
        let other: Vec<&str> = known().values().filter(|k| category(k.name) == "Other").map(|k| k.name).collect();
        assert!(other.len() <= 25, "{} in Other: {other:?}", other.len());
    }
}
