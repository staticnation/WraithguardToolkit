//! An auto-calculated NPC's numbers, which its record does not store: what the game works out
//! from the race, sex, class and level (`NPCBase::calcActorAutoSpells` 0x4d78f0;
//! `cs-ghidra/archive/r52_services.md` 11). Plain numbers in and out, so that the Editor's services
//! (`editcore::play_services`) and the viewer's scene (`viewcore`: the fight, the AI, the
//! auto-equip pass) work them out in one place.

/// A skill's governing attribute (0..8) and specialization (0 Combat, 1 Magic, 2 Stealth).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Skill {
    pub attribute: usize,
    pub specialization: i64,
}

/// The vanilla skills, for a load order without their records.
pub fn default_skills() -> [Skill; 27] {
    const ATTR: [usize; 27] = [3, 0, 5, 5, 0, 0, 0, 5, 4, 1, 2, 2, 6, 1, 2, 2, 1, 4, 1, 3, 0, 3, 4, 3, 6, 6, 4];
    std::array::from_fn(|i| Skill { attribute: ATTR[i], specialization: (i / 9) as i64 })
}

/// A race as the sums need it, for the NPC's sex: its eight attributes and its skill bonuses
/// (skill, bonus).
#[derive(Clone, Debug, PartialEq)]
pub struct Race {
    pub attributes: [f64; 8],
    pub bonuses: Vec<(usize, f64)>,
}

/// An NPC whose race is not in the load order: 40 in each attribute, no bonus.
impl Default for Race {
    fn default() -> Self {
        Race { attributes: [40.0; 8], bonuses: Vec::new() }
    }
}

/// A class as the sums need it: its two favored attributes, specialization, major and minor skills.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Class {
    pub favored: Vec<usize>,
    pub specialization: i64,
    pub major: Vec<usize>,
    pub minor: Vec<usize>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Sheet {
    pub attributes: [u8; 8],
    pub skills: [u8; 27],
    pub health: i32,
    pub magicka: i32,
    pub fatigue: i32,
}

/// Rounds halves to even, as the game's float to int conversion does, and holds to 0..100.
fn byte(x: f64) -> u8 {
    x.round_ties_even().clamp(0.0, 100.0) as u8
}

/// The sheet. Attributes: the race's, 10 more for each favored one, then per level past the
/// first 1 for each major skill it governs, 0.5 for each minor and 0.2 for each other. Skills:
/// 30 major, 15 minor, 5 other, 5 more in the class's specialization, the race's bonus, then per
/// level past the first 1 (0.1 other) and 0.5 more in the specialization. All held to 100,
/// halves rounding to even. Health: half of Strength and Endurance, then per level 4 (5 with
/// Endurance favored), 1 more for a combat class, 1 less for a magic one. Magicka: Intelligence
/// by `magicka_mult` (`fNPCbaseMagickaMult`), cut to a whole number. Fatigue: Strength,
/// Willpower, Agility and Endurance.
pub fn sheet(race: &Race, class: &Class, level: i64, skills: &[Skill; 27], magicka_mult: f64) -> Sheet {
    let up = (level.max(1) - 1) as f64;
    let attributes: [u8; 8] = std::array::from_fn(|i| {
        let base = race.attributes[i] + if class.favored.contains(&i) { 10.0 } else { 0.0 };
        let per: f64 = (0..27)
            .filter(|k| skills[*k].attribute == i)
            .map(|k| {
                if class.major.contains(&k) {
                    1.0
                } else if class.minor.contains(&k) {
                    0.5
                } else {
                    0.2
                }
            })
            .sum();
        byte(base + up * per)
    });
    let sk: [u8; 27] = std::array::from_fn(|k| {
        let (mut base, mut per) = if class.major.contains(&k) {
            (30.0, 1.0)
        } else if class.minor.contains(&k) {
            (15.0, 1.0)
        } else {
            (5.0, 0.1)
        };
        if skills[k].specialization == class.specialization {
            base += 5.0;
            per += 0.5;
        }
        base += race.bonuses.iter().filter(|(s, _)| *s == k).map(|(_, b)| b).sum::<f64>();
        byte(base + up * per)
    });
    // Strength 0, Intelligence 1, Willpower 2, Agility 3, Endurance 5.
    let a = |i: usize| i32::from(attributes[i]);
    let per_level = if class.favored.contains(&5) { 5 } else { 4 }
        + match class.specialization {
            0 => 1,
            1 => -1,
            _ => 0,
        };
    Sheet {
        attributes,
        skills: sk,
        health: ((a(0) + a(5)) >> 1) + up as i32 * per_level,
        magicka: (f64::from(a(1)) * magicka_mult) as i32,
        fatigue: a(0) + a(2) + a(3) + a(5),
    }
}

/// A spell as the pick reads it: type 0 a spell, its stored cost, SPDT's flags (1 auto-calculated, 4 always succeeds)
/// and its effects: id, skill, attribute, range, area, duration, least, most.
#[derive(Clone, Copy, Debug)]
pub struct Spell<'a> {
    pub kind: i32,
    pub cost: i32,
    pub flags: i32,
    pub effects: &'a [[i32; 8]],
}

/// The pick's game settings: `fAutoSpellChance`, `iAutoSpellTimesCanCast`, `iAutoSpellAttSkillMin`, the six
/// `iAutoSpell<School>Max` in the schools' order (Alteration, Conjuration, Destruction, Illusion, Mysticism,
/// Restoration) and `fEffectCostMult`. The defaults are the game's own.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SpellRules {
    pub chance: f64,
    pub times: i64,
    pub least: i64,
    pub most: [i64; 6],
    pub cost_mult: f64,
}

impl Default for SpellRules {
    fn default() -> Self {
        SpellRules { chance: 50.0, times: 3, least: 70, most: [5; 6], cost_mult: 0.5 }
    }
}

impl SpellRules {
    /// The settings as `get` has them, by their lowercase ids.
    pub fn read(get: impl Fn(&str) -> Option<f64>) -> Self {
        let d = SpellRules::default();
        let whole = |k: &str, or: i64| get(k).map_or(or, |v| v as i64);
        const MOST: [&str; 6] = [
            "iautospellalterationmax",
            "iautospellconjurationmax",
            "iautospelldestructionmax",
            "iautospellillusionmax",
            "iautospellmysticismmax",
            "iautospellrestorationmax",
        ];
        SpellRules {
            chance: get("fautospellchance").unwrap_or(d.chance),
            times: whole("iautospelltimescancast", d.times),
            least: whole("iautospellattskillmin", d.least),
            most: std::array::from_fn(|i| whole(MOST[i], d.most[i])),
            cost_mult: get("feffectcostmult").unwrap_or(d.cost_mult),
        }
    }
}

/// The skill each school is cast with, in the schools' order.
const SCHOOL_SKILL: [usize; 6] = [11, 13, 10, 12, 14, 15];

/// The spells the game gives an auto-calculated NPC (`calcActorAutoSpells` 0x4d78f0; `cs-ghidra/archive/r52_services.md` 11), as
/// places in `spells`, which are in the order the load order first has them. They take the place of the record's own.
/// `school` is an effect's school (0..6) and base cost by its id (MGEF); `has` whether the race gives the spell already.
///
/// A spell is taken when it is of type 0 and auto-calculated, the NPC's magicka pays for it `times` over, every skill or
/// attribute that its effects are about is at least `least`, and its chance is at least `chance`: 2 x the skill of its
/// hardest effect's school, less its cost, plus Willpower / 5 and Luck / 10. A school with its number of spells takes only
/// one dearer than its cheapest, which goes; the next cheapest is then looked for among all the NPC has, whatever the
/// school (the game's own slip).
pub fn spells(sheet: &Sheet, spells: &[Spell], school: impl Fn(i32) -> Option<(usize, f64)>, has: impl Fn(usize) -> bool, rules: &SpellRules) -> Vec<usize> {
    let mut out: Vec<usize> = Vec::new();
    let mut full: [bool; 6] = std::array::from_fn(|i| rules.most[i] < 1);
    let mut count = [0i64; 6];
    let mut cheapest: [(i64, Option<usize>); 6] = [(i64::from(i32::MAX), None); 6];
    'spells: for (at, s) in spells.iter().enumerate() {
        let cost = i64::from(s.cost);
        if s.kind != 0 || s.flags & 1 == 0 || cost * rules.times > i64::from(sheet.magicka) || has(at) {
            continue;
        }
        let mut hardest: Option<(f64, usize)> = None;
        for &[id, skill, attribute, range, area, duration, lo, hi] in s.effects {
            let flags = crate::effects::flags(id);
            let of = |list: &[u8], i: i32| usize::try_from(i).ok().and_then(|i| list.get(i)).copied();
            let value = if flags & crate::effects::ATTRIBUTE != 0 {
                of(&sheet.attributes, attribute)
            } else if flags & crate::effects::SKILL != 0 {
                of(&sheet.skills, skill)
            } else {
                None
            };
            if value.is_some_and(|v| i64::from(v) < rules.least) {
                continue 'spells;
            }
            let Some((sch, base)) = school(id).filter(|x| x.0 < 6) else { continue };
            let lasts = if flags & crate::effects::ONCE == 0 { duration } else { duration.max(1) };
            let each = base * 0.05 * f64::from(area) + base * 0.1 * f64::from(lo + hi) * 0.5 * f64::from(lasts);
            let each = if range == 2 { each * 1.5 } else { each } * rules.cost_mult;
            let left = 2.0 * f64::from(sheet.skills[SCHOOL_SKILL[sch]]) - each;
            if hardest.is_none_or(|(v, _)| left < v) {
                hardest = Some((left, sch));
            }
        }
        let Some((_, sch)) = hardest else { continue };
        if full[sch] && cost <= cheapest[sch].0 {
            continue;
        }
        let chance = 2.0 * f64::from(sheet.skills[SCHOOL_SKILL[sch]]) - cost as f64 + 0.2 * f64::from(sheet.attributes[2]) + 0.1 * f64::from(sheet.attributes[7]);
        if s.flags & 4 == 0 && chance < rules.chance {
            continue;
        }
        out.push(at);
        if full[sch] {
            out.retain(|x| Some(*x) != cheapest[sch].1);
            // The first of the cheapest, as the game's search keeps it.
            if let Some(&least) = out.iter().min_by_key(|x| spells[**x].cost) {
                cheapest[sch] = (i64::from(spells[least].cost), Some(least));
            }
        } else {
            count[sch] += 1;
            if cost < cheapest[sch].0 {
                cheapest[sch] = (cost, Some(at));
            }
            full[sch] = count[sch] == rules.most[sch];
        }
    }
    out
}

/// An auto-calculated NPC's reputation, which the game puts in place of the record's: none
/// without a faction, else `iAutoRepFacMod` x (rank + 1) + `iAutoRepLevMod` x (level - 1), in a
/// byte.
pub fn reputation(faction: &str, rank: i64, level: i64, per_rank: i64, per_level: i64) -> i64 {
    if faction.trim().is_empty() {
        return 0;
    }
    (per_rank * (rank + 1) + per_level * (level - 1)).rem_euclid(256)
}

#[cfg(test)]
mod tests {
    use super::*;

    /* A mage of Destruction 50 and Alteration 20, Willpower 50, Luck 40, 60 magicka: which of a list he gets. */
    #[test]
    fn the_spells_a_mage_gets() {
        let mut m = Sheet { attributes: [40, 60, 50, 40, 40, 40, 40, 40], skills: [5; 27], health: 40, magicka: 60, fatigue: 170 };
        (m.skills[10], m.skills[11]) = (50, 20);
        let fire = |most: i32| [[14, -1, -1, 2, 0, 1, 1, most]];
        let (f1, f2, f3) = (fire(5), fire(9), fire(12));
        let drain_luck = [[17, -1, 7, 1, 0, 5, 1, 2]];
        let shield = [[3, -1, -1, 0, 0, 5, 5, 5]];
        let s = |cost: i32, flags: i32, effects| Spell { kind: 0, cost, flags, effects };
        let list = [s(5, 1, &f1[..]), s(6, 0, &f1[..]), s(21, 1, &f1[..]), s(8, 1, &f2[..]), s(5, 1, &drain_luck[..]), s(4, 1, &shield[..]), s(12, 1, &f3[..]), Spell { kind: 5, ..s(1, 1, &f1[..]) }];
        let mgef = |id: i32| match id {
            3 => Some((0, 2.0)),
            14 | 17 => Some((2, 5.0)),
            _ => None,
        };
        let mut rules = SpellRules { chance: 50.0, ..Default::default() };
        // Not one that is not auto-calculated, dearer than a third of his magicka, against a Luck under 70, or a power.
        // Alteration: 40 - 4 + 10 + 4 is 50, just enough.
        assert_eq!(spells(&m, &list, mgef, |_| false, &rules), vec![0, 3, 5, 6]);
        rules.chance = 51.0;
        assert_eq!(spells(&m, &list, mgef, |at| at == 3, &rules), vec![0, 6], "the shield is too hard, the race has the other");
        // One Destruction spell: a dearer one takes the cheaper one's place.
        rules.most[2] = 1;
        assert_eq!(spells(&m, &list, mgef, |_| false, &rules), vec![6]);
        rules.most[2] = 0;
        assert!(spells(&m, &list[..1], |_| None, |_| false, &rules).is_empty(), "no school known, no spell");
    }

    /* Level 5 (4 past the first), race 40s with Destruction +10; a magic class favoring
       Intelligence and Willpower, major Destruction (10) and Long Blade (5), minor Sneak (19). */
    #[test]
    fn a_made_up_mage() {
        let race = Race { bonuses: vec![(10, 10.0)], ..Default::default() };
        let class = Class { favored: vec![1, 2], specialization: 1, major: vec![10, 5], minor: vec![19] };
        let s = sheet(&race, &class, 5, &default_skills(), 2.0);
        // Strength: Long Blade major 4 x 1, four other skills (Armorer, Blunt, Axe, Acrobatics) 4 x 0.8 -> 47.2.
        assert_eq!(s.attributes[0], 47);
        // Destruction: 30 + 5 + 10 + 4 x 1.5; Long Blade: 30 + 4; Sneak: 15 + 4; Block: 5 + 0.4.
        assert_eq!((s.skills[10], s.skills[5], s.skills[19], s.skills[0]), (51, 34, 19, 5));
        let a = s.attributes.map(i32::from);
        assert_eq!(s.health, ((a[0] + a[5]) >> 1) + 4 * 3, "a magic class: 3 a level");
        assert_eq!(s.magicka, a[1] * 2);
        assert_eq!(s.fatigue, a[0] + a[2] + a[3] + a[5]);
        let tough = Class { favored: vec![5], specialization: 0, ..Default::default() };
        let t = sheet(&Race::default(), &tough, 3, &default_skills(), 2.0);
        let a = t.attributes.map(i32::from);
        assert_eq!(t.health, ((a[0] + a[5]) >> 1) + 2 * 6, "Endurance favored and a combat class: 6");
        assert_eq!(reputation("Mages Guild", 3, 5, 2, 0), 8);
        assert_eq!(reputation("", 3, 5, 2, 0), 0);
    }
}
