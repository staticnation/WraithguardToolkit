//! What Play mode's service windows read from the load order (`editPlayServices`;
//! `viewer-shell/cs-ghidra/r52_services.md`): the speaker as the price and persuasion
//! formulas need it (an auto-calculated NPC's numbers worked out), what it carries, teaches,
//! sells and where it travels to, the items and spells asked about, the governing attributes
//! and use values of the 27 skills, and the settings and words the windows use.

use serde_json::{Map, Value, json};

use crate::edit::{EditError, Editor};

/// The settings the windows use, and the game's own words for them (read from the install).
const GMSTS: &[&str] = &[
    "fFatigueBase",
    "fFatigueMult",
    "fPersonalityMod",
    "fLuckMod",
    "fReputationMod",
    "fLevelMod",
    "iPerMinChance",
    "iPerMinChange",
    "fPerDieRollMult",
    "fPerTempMult",
    "fBribe10Mod",
    "fBribe100Mod",
    "fBribe1000Mod",
    "fDispositionMod",
    "fBargainOfferBase",
    "fBargainOfferMulti",
    "iBarterSuccessDisposition",
    "iBarterFailDisposition",
    "fBarterGoldResetDelay",
    "iTrainingMod",
    "iLevelupMajorMult",
    "iLevelupMinorMult",
    "iLevelupMiscMultAttriubte",
    "iLevelupTotal",
    "fTravelMult",
    "fTravelTimeMult",
    "fMagesGuildTravel",
    "fSpellValueMult",
    "fRepairMult",
    "fRepairAmountMult",
    "sAdmire",
    "sIntimidate",
    "sTaunt",
    "sBribe10Gold",
    "sBribe100Gold",
    "sBribe1000Gold",
    "sPersuasion",
    "sBarter",
    "sSpells",
    "sTraining",
    "sTravel",
    "sRepair",
    "sGold",
    "sClose",
    "sCancel",
    "sOK",
    "sOffer",
    "sBuy",
    "sSell",
    "sTotalSold",
    "sTotalCost",
    "sBarterSuccess",
    "sBarterDialog1",
    "sBarterDialog2",
    "sBarterDialog4",
    "sSellerGold",
    "sYourGold",
    "sBarterFailure",
    "sServiceTrainingWords",
    "sNotifyMessage17",
    "sNotifyMessage32",
    "sNotifyMessage1",
    "sRepairServiceTitle",
    "sLevelUpMsg",
    "sNotifyMessage39",
    "fEndFatigueMult",
    "fFatigueReturnBase",
    "fFatigueReturnMult",
    "fRestMagicMult",
];

/// The item record types a window may be asked about.
const ITEM_TAGS: &[&str] = &[
    "WEAP", "ARMO", "CLOT", "MISC", "BOOK", "INGR", "ALCH", "APPA", "LOCK", "PROB", "REPA", "LIGH",
    "LEVI",
];

/// The record types the link reads, warmed before the Editor is locked.
pub const WARM: &[&str] = &[
    "GMST", "NPC_", "CREA", "CLAS", "RACE", "SKIL", "SPEL", "WEAP", "ARMO", "CLOT", "MISC", "BOOK",
    "INGR", "ALCH", "APPA", "LOCK", "PROB", "REPA", "LIGH", "LEVI",
];

const ATTRS: [&str; 8] = [
    "Strength",
    "Intelligence",
    "Willpower",
    "Agility",
    "Speed",
    "Endurance",
    "Personality",
    "Luck",
];
const SKILLS: [&str; 27] = [
    "Block",
    "Armorer",
    "MediumArmor",
    "HeavyArmor",
    "BluntWeapon",
    "LongBlade",
    "Axe",
    "Spear",
    "Athletics",
    "Enchant",
    "Destruction",
    "Alteration",
    "Illusion",
    "Conjuration",
    "Mysticism",
    "Restoration",
    "Alchemy",
    "Unarmored",
    "Security",
    "Sneak",
    "Acrobatics",
    "LightArmor",
    "ShortBlade",
    "Marksman",
    "Mercantile",
    "Speechcraft",
    "HandToHand",
];

fn text(v: Option<&Value>) -> &str {
    v.and_then(Value::as_str).unwrap_or("")
}

fn num(v: Option<&Value>) -> f64 {
    v.and_then(Value::as_f64).unwrap_or(0.0)
}

fn flags(v: Option<&Value>) -> Vec<String> {
    match v {
        Some(Value::Array(a)) => a
            .iter()
            .filter_map(Value::as_str)
            .map(|s| s.trim().to_uppercase())
            .collect(),
        Some(Value::String(s)) => s
            .split('|')
            .map(|p| p.trim().to_uppercase())
            .filter(|p| !p.is_empty())
            .collect(),
        _ => Vec::new(),
    }
}

fn skill_index(v: Option<&Value>) -> Option<usize> {
    match v {
        Some(Value::String(s)) => SKILLS
            .iter()
            .position(|n| n.eq_ignore_ascii_case(&s.replace(' ', ""))),
        Some(v) => v.as_u64().map(|n| n as usize).filter(|n| *n < 27),
        None => None,
    }
}

fn attr_index(v: Option<&Value>) -> Option<usize> {
    match v {
        Some(Value::String(s)) => ATTRS.iter().position(|n| n.eq_ignore_ascii_case(s)),
        Some(v) => v.as_u64().map(|n| n as usize).filter(|n| *n < 8),
        None => None,
    }
}

/// A skill's record: its governing attribute, specialization and the four use values.
#[derive(Clone, Copy)]
pub struct Skill {
    pub attribute: usize,
    pub specialization: i64,
    pub uses: [f64; 4],
}

/// The vanilla governing attributes and specializations, for a load order without the records.
fn default_skills() -> [Skill; 27] {
    const ATTR: [usize; 27] = [
        3, 0, 5, 5, 0, 0, 0, 5, 4, 1, 2, 2, 6, 1, 2, 2, 1, 4, 1, 3, 0, 3, 4, 3, 6, 6, 4,
    ];
    const SPEC: [i64; 27] = [
        0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2,
    ];
    std::array::from_fn(|i| Skill {
        attribute: ATTR[i],
        specialization: SPEC[i],
        uses: [1.0; 4],
    })
}

/// A class as the sums need it: its two favored attributes, specialization, major and minor skills.
#[derive(Default)]
pub struct Class {
    pub favored: Vec<usize>,
    pub specialization: i64,
    pub major: Vec<usize>,
    pub minor: Vec<usize>,
}

fn class_of(record: &Value) -> Class {
    let d = record.get("data");
    let get = |k: &str| d.and_then(|d| d.get(k));
    let spec = match get("specialization") {
        Some(Value::String(s)) => ["combat", "magic", "stealth"]
            .iter()
            .position(|n| s.eq_ignore_ascii_case(n))
            .map_or(-1, |i| i as i64),
        v => v.and_then(Value::as_i64).unwrap_or(-1),
    };
    Class {
        favored: ["attribute1", "attribute2"]
            .iter()
            .filter_map(|k| attr_index(get(k)))
            .collect(),
        specialization: spec,
        major: (1..=5)
            .filter_map(|i| skill_index(get(&format!("major{i}"))))
            .collect(),
        minor: (1..=5)
            .filter_map(|i| skill_index(get(&format!("minor{i}"))))
            .collect(),
    }
}

/// Rounds halves to even, as the game's float to int conversion does.
fn round_even(x: f64) -> f64 {
    x.round_ties_even()
}

/// An auto-calculated NPC's attributes and skills from its race, sex, class and level, as the
/// game works them out (0x4d78f0; `cs-ghidra/r52_services.md` 11). Attributes: the race's, 10 more
/// for each favored one, then per level past the first 1 for each major skill it governs, 0.5
/// for each minor and 0.2 for each other. Skills: 30 major, 15 minor, 5 other, 5 more in the
/// class's specialization, the race's bonus, then per level past the first 1 (0.1 other) and
/// 0.5 more in the specialization. All held to 100, halves rounding to even.
/// An auto-calculated NPC's reputation, which the game puts in place of the record's: none
/// without a faction, else `iAutoRepFacMod` x (rank + 1) + `iAutoRepLevMod` x (level - 1), in a
/// byte.
pub fn auto_reputation(
    faction: &str,
    rank: i64,
    level: i64,
    per_rank: i64,
    per_level: i64,
) -> i64 {
    if faction.trim().is_empty() {
        return 0;
    }
    (per_rank * (rank + 1) + per_level * (level - 1)).rem_euclid(256)
}

pub fn auto_calc(
    race: Option<&Value>,
    female: bool,
    class: &Class,
    level: i64,
    skills: &[Skill; 27],
) -> ([u8; 8], [u8; 27]) {
    let rd = race.and_then(|r| r.get("data"));
    let sex = usize::from(female);
    let up = (level.max(1) - 1) as f64;
    let mut attr = [0u8; 8];
    for (i, out) in attr.iter_mut().enumerate() {
        let mut base = rd
            .and_then(|d| d.get(ATTRS[i].to_lowercase()))
            .and_then(|a| a.get(sex))
            .and_then(Value::as_f64)
            .unwrap_or(40.0);
        if class.favored.contains(&i) {
            base += 10.0;
        }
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
        *out = round_even(base + up * per).clamp(0.0, 100.0) as u8;
    }
    let bonus = rd.and_then(|d| d.get("skill_bonuses"));
    let mut out = [0u8; 27];
    for (k, o) in out.iter_mut().enumerate() {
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
        for n in 0..7 {
            if skill_index(bonus.and_then(|b| b.get(format!("skill_{n}")))) == Some(k) {
                base += num(bonus.and_then(|b| b.get(format!("bonus_{n}"))));
            }
        }
        *o = round_even(base + up * per).clamp(0.0, 100.0) as u8;
    }
    (attr, out)
}

/// What the game works out for an auto-calculated NPC, in place of what its record holds.
pub(crate) struct AutoStats {
    pub attributes: [u8; 8],
    pub health: i64,
    pub magicka: i64,
    pub fatigue: i64,
    pub reputation: i64,
}

/// What working NPCs out takes from the load order, read once for many of them.
pub(crate) struct AutoTools {
    skills: [Skill; 27],
    magicka: f64,
    per_rank: i64,
    per_level: i64,
}

impl AutoTools {
    /// One NPC's numbers (`cs-ghidra/r52_services.md` 11), its race and class given.
    pub(crate) fn stats(&self, npc: &Value, race: Option<&Value>, class: Option<&Value>) -> AutoStats {
        let class = class.map(class_of).unwrap_or_default();
        let data = |k: &str| npc.get("data").and_then(|d| d.get(k)).and_then(Value::as_i64);
        let level = data("level").unwrap_or(1);
        let female = flags(npc.get("npc_flags")).iter().any(|f| f == "FEMALE");
        let (a, _) = auto_calc(race, female, &class, level, &self.skills);
        let at = |i: usize| i64::from(a[i]);
        let per = 4 + i64::from(class.favored.contains(&5))
            + match class.specialization {
                0 => 1,
                1 => -1,
                _ => 0,
            };
        AutoStats {
            attributes: a,
            health: ((at(0) + at(5)) >> 1) + (level - 1) * per,
            magicka: (at(1) as f64 * self.magicka).trunc() as i64,
            fatigue: at(0) + at(2) + at(3) + at(5),
            reputation: auto_reputation(text(npc.get("faction")), data("rank").unwrap_or(0), level, self.per_rank, self.per_level),
        }
    }
}

impl Editor {
    pub(crate) fn auto_tools(&self) -> AutoTools {
        let gmst = |id: &str, or: f64| {
            self.record_of("GMST", id).as_ref().and_then(crate::dialogue_game::gmst_value).and_then(|v| v.as_f64()).unwrap_or(or)
        };
        AutoTools {
            skills: self.play_skills(),
            magicka: gmst("fNPCbaseMagickaMult", 2.0),
            per_rank: gmst("iAutoRepFacMod", 2.0) as i64,
            per_level: gmst("iAutoRepLevMod", 0.0) as i64,
        }
    }

    fn record_of(&self, tag: &str, id: &str) -> Option<Value> {
        if id.trim().is_empty() {
            return None;
        }
        self.find(tag, id.trim(), None).map(|f| f.record().clone())
    }

    fn play_skills(&self) -> [Skill; 27] {
        let mut out = default_skills();
        for map in self.session.records_all("SKIL") {
            for r in map.values() {
                let Some(i) = skill_index(r.get("skill_id")) else {
                    continue;
                };
                let d = r.get("data");
                let s = &mut out[i];
                if let Some(a) = attr_index(d.and_then(|d| d.get("governing_attribute"))) {
                    s.attribute = a;
                }
                if let Some(v) = d
                    .and_then(|d| d.get("specialization"))
                    .and_then(Value::as_i64)
                {
                    s.specialization = v;
                }
                if let Some(a) = d.and_then(|d| d.get("actions")).and_then(Value::as_array) {
                    for (o, v) in s.uses.iter_mut().zip(a) {
                        *o = v.as_f64().unwrap_or(*o);
                    }
                }
            }
        }
        out
    }

    fn play_item(&self, id: &str) -> Option<Value> {
        let (tag, r) = ITEM_TAGS
            .iter()
            .find_map(|t| self.record_of(t, id).map(|r| (*t, r)))?;
        if tag == "LEVI" {
            let each = flags(r.get("leveled_item_flags"));
            return Some(
                json!({"tag": tag, "list": r.get("items").cloned().unwrap_or(json!([])), "chanceNone": num(r.get("chance_none")),
                "allLevels": each.iter().any(|f| f.contains("ALL_LEVELS") || f.contains("ALL_PC_LEVELS")),
                "each": each.iter().any(|f| f.contains("EACH"))}),
            );
        }
        let d = r.get("data");
        let get = |k: &str| num(d.and_then(|d| d.get(k)));
        let kind = |k: &str| text(d.and_then(|d| d.get(k))).to_string();
        Some(json!({
            "tag": tag, "name": text(r.get("name")), "value": get("value"), "weight": get("weight"), "health": get("health"),
            "uses": get("uses"), "quality": get("quality"), "enchanted": !text(r.get("enchanting")).is_empty(),
            "key": flags(d.and_then(|d| d.get("flags"))).iter().any(|f| f == "KEY"),
            "type": if tag == "WEAP" { kind("weapon_type") } else if tag == "ARMO" { kind("armor_type") } else { String::new() },
        }))
    }

    /// `editPlayServices`: `speaker` (empty for none) as the windows need it, `items` and
    /// `spells` by id, and `class` (the player's, for level progress).
    pub fn play_services(
        &self,
        speaker: &str,
        items: &[String],
        spells: &[String],
        class: &str,
    ) -> Result<Value, EditError> {
        let skills = self.play_skills();
        let mut gmst = Map::new();
        for id in GMSTS {
            if let Some(v) = self
                .record_of("GMST", id)
                .as_ref()
                .and_then(crate::dialogue_game::gmst_value)
            {
                gmst.insert((*id).to_string(), v);
            }
        }
        let mut want: Vec<String> = items.to_vec();
        let mut want_spells: Vec<String> = spells.to_vec();
        let mut who = Value::Null;
        if !speaker.trim().is_empty() {
            let (creature, r) = match self.record_of("NPC_", speaker) {
                Some(r) => (false, r),
                None => match self.record_of("CREA", speaker) {
                    Some(r) => (true, r),
                    None => {
                        return Err(EditError(format!(
                            "{speaker} is not an NPC or creature of this load order"
                        )));
                    }
                },
            };
            let d = r.get("data");
            let get = |k: &str| d.and_then(|d| d.get(k));
            let level = get("level").and_then(Value::as_i64).unwrap_or(1);
            let auto = !creature
                && flags(r.get("npc_flags"))
                    .iter()
                    .any(|f| f == "AUTO_CALCULATE");
            let stats = get("stats").filter(|s| s.is_object());
            let (attributes, sk) = if creature {
                let a: Vec<Value> = ATTRS
                    .iter()
                    .map(|n| json!(num(get(&n.to_lowercase()))))
                    .collect();
                (json!(a), Value::Null)
            } else if let (false, Some(s)) = (auto, stats) {
                (
                    s.get("attributes").cloned().unwrap_or(Value::Null),
                    s.get("skills").cloned().unwrap_or(Value::Null),
                )
            } else {
                let class = self
                    .record_of("CLAS", text(r.get("class")))
                    .map(|c| class_of(&c))
                    .unwrap_or_default();
                let female = flags(r.get("npc_flags")).iter().any(|f| f == "FEMALE");
                let (a, s) = auto_calc(
                    self.record_of("RACE", text(r.get("race"))).as_ref(),
                    female,
                    &class,
                    level,
                    &skills,
                );
                (json!(a), json!(s))
            };
            for pair in r
                .get("inventory")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
            {
                want.push(text(pair.get(1)).to_string());
            }
            let known: Vec<String> = r
                .get("spells")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect();
            want_spells.extend(known.iter().cloned());
            who = json!({
                "id": text(r.get("id")), "name": text(r.get("name")), "creature": creature, "autoCalc": auto, "level": level,
                "reputation": if auto {
                    let gmst = |id: &str, or: i64| self.record_of("GMST", id).as_ref().and_then(crate::dialogue_game::gmst_value)
                        .and_then(|v| v.as_f64()).map_or(or, |v| v as i64);
                    json!(auto_reputation(text(r.get("faction")), get("rank").and_then(Value::as_i64).unwrap_or(0), level,
                        gmst("iAutoRepFacMod", 2), gmst("iAutoRepLevMod", 0)))
                } else { json!(num(get("reputation"))) }, "gold": num(get("gold")), "disposition": num(get("disposition")),
                "attributes": attributes, "skills": sk, "services": crate::dialogue_game::services(&r),
                "serviceFlags": flags(r.get("ai_data").and_then(|a| a.get("services"))),
                "inventory": r.get("inventory").cloned().unwrap_or(json!([])), "spells": known,
                "travel": r.get("travel_destinations").and_then(Value::as_array).into_iter().flatten().map(|t| json!({
                    "cell": text(t.get("cell")), "pos": t.get("translation").cloned().unwrap_or(json!([0, 0, 0])),
                    "rot": t.get("rotation").cloned().unwrap_or(json!([0, 0, 0]))})).collect::<Vec<_>>(),
            });
        }
        let mut got = Map::new();
        // A leveled list's entries are asked about too, and theirs.
        let mut at = 0;
        while at < want.len() && at < 4000 {
            let id = want[at].trim().to_lowercase();
            at += 1;
            if id.is_empty() || got.contains_key(&id) {
                continue;
            }
            if let Some(item) = self.play_item(&id) {
                for e in item
                    .get("list")
                    .and_then(Value::as_array)
                    .into_iter()
                    .flatten()
                {
                    want.push(text(e.get(0)).to_string());
                }
                got.insert(id, item);
            }
        }
        let mut said = Map::new();
        for id in want_spells {
            let id = id.trim().to_lowercase();
            if let Some(r) = self.record_of("SPEL", &id) {
                let d = r.get("data");
                said.insert(id, json!({"name": text(r.get("name")), "cost": num(d.and_then(|d| d.get("cost"))), "type": text(d.and_then(|d| d.get("spell_type")))}));
            }
        }
        let class = self.record_of("CLAS", class).map(|c| {
            let c = class_of(&c);
            json!({"favored": c.favored, "major": c.major, "minor": c.minor})
        });
        Ok(json!({
            "speaker": who, "items": got, "spells": said, "class": class, "gmst": gmst,
            "skills": skills.iter().map(|s| json!({"attribute": s.attribute, "uses": s.uses})).collect::<Vec<_>>(),
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// An auto-calculated NPC: race values, favored attributes, majors, minors, specialization,
    /// the race's skill bonus and the level.
    #[test]
    fn an_auto_calculated_npc_gets_its_numbers_from_race_class_and_level() {
        let race = json!({"data": {"strength": [40, 30], "intelligence": [40, 40], "willpower": [30, 30], "agility": [30, 30], "speed": [50, 50],
            "endurance": [30, 30], "personality": [40, 45], "luck": [40, 40], "skill_bonuses": {"skill_0": "Mercantile", "bonus_0": 10}}});
        let class = Class {
            favored: vec![6, 1],
            specialization: 2,
            major: vec![24, 25],
            minor: vec![0],
        };
        let (a, s) = auto_calc(Some(&race), true, &class, 5, &default_skills());
        // Personality: 45 + 10 and, per level, 1 for Mercantile and Speechcraft each, 0.2 for Illusion.
        assert_eq!(a[6], 64);
        assert_eq!(
            a[0], 34,
            "female Strength 30, and 0.2 a level for each of its five skills, none the class's"
        );
        // Mercantile: 30 + 5 (stealth) + 10 (race) + 4 x 1.5.
        assert_eq!(s[24], 51);
        assert_eq!(s[25], 41);
        // Block (minor, combat): 15 + 4.
        assert_eq!(s[0], 19);
        // Sneak (other, stealth): 5 + 5 + 4 x 0.6 = 12.4.
        assert_eq!(s[19], 12);
        assert_eq!(auto_reputation("Mages Guild", 3, 5, 2, 0), 8);
        assert_eq!(auto_reputation("", 3, 5, 2, 0), 0);
    }
}
