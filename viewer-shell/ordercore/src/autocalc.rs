//! An auto-calculated NPC's numbers, which its record does not store: what the game works out
//! from the race, sex, class and level (`NPCBase::calcActorAutoSpells` 0x4d78f0;
//! `cs-ghidra/r52_services.md` 11). Plain numbers in and out, so that the Editor's services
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
