//! What Play mode tells the dialogue's picker about the running game
//! (`viewer-shell/cs-ghidra/archive/r52_dialogue.md`): every condition answered, the disposition as
//! the game computes it, and the globals a greeting sets for a guard's fine.

use serde_json::Value;
use std::collections::HashMap;

use crate::dialogue_graph::PlayState;

/// The settings Play's window reads with a conversation: the days in prison and the game's
/// own words for the window and the jail message (read from the install, never shipped).
pub const PLAY_GMSTS: &[&str] = &[
    "iDaysinPrisonMod", "sGoodbye", "sOK", "sJournalEntry", "sInPrisonTitle", "sNotifyMessage39", "sNotifyMessage42", "sNotifyMessage43", "sNotifyMessage44",
    "sSkillBlock", "sSkillArmorer", "sSkillMediumarmor", "sSkillHeavyarmor", "sSkillBluntweapon", "sSkillLongblade", "sSkillAxe", "sSkillSpear",
    "sSkillAthletics", "sSkillEnchant", "sSkillDestruction", "sSkillAlteration", "sSkillIllusion", "sSkillConjuration", "sSkillMysticism",
    "sSkillRestoration", "sSkillAlchemy", "sSkillUnarmored", "sSkillSecurity", "sSkillSneak", "sSkillAcrobatics", "sSkillLightarmor",
    "sSkillShortblade", "sSkillMarksman", "sSkillMercantile", "sSkillSpeechcraft", "sSkillHandtohand",
    // The window's own words, and how often a voice line is said (r52 3, 4).
    "sDisposition", "sPersuasion", "sBarter", "sSpells", "sTraining", "sTravel", "sSpellmaking", "sEnchanting", "sRepair", "sCompanionShare",
    "fVoiceIdleOdds", "iVoiceAttackOdds", "iVoiceHitOdds",
];

/// The services a speaker offers, in the order the window's left pane lists them
/// (`ui_MenuDialog_updateDialogueTopics` 0x5be6c0, r52 3): Barter for any item bit in the
/// mask 0x27ff (bits 0 to 10 and 13: enchanted items alone, bit 12, is not barter), Spells,
/// Training, Spellmaking, Enchanting, Repair from the AI data's flags, and Travel when the
/// record has destinations. Persuasion and Companion Share are the page's (they need the
/// actor and its script).
pub fn services(record: &Value) -> Vec<&'static str> {
    const BITS: [&str; 18] = [
        "BARTERS_WEAPONS", "BARTERS_ARMOR", "BARTERS_CLOTHING", "BARTERS_BOOKS", "BARTERS_INGREDIENTS", "BARTERS_LOCKPICKS", "BARTERS_PROBES",
        "BARTERS_LIGHTS", "BARTERS_APPARATUS", "BARTERS_REPAIR_ITEMS", "BARTERS_MISC_ITEMS", "OFFERS_SPELLS", "BARTERS_ENCHANTED_ITEMS",
        "BARTERS_ALCHEMY", "OFFERS_TRAINING", "OFFERS_SPELLMAKING", "OFFERS_ENCHANTING", "OFFERS_REPAIRS",
    ];
    let flags = record.get("ai_data").and_then(|a| a.get("services"));
    let names: Vec<String> = match flags {
        Some(Value::Array(a)) => a.iter().filter_map(Value::as_str).map(|s| s.trim().to_uppercase()).collect(),
        Some(Value::String(s)) => s.split('|').map(|p| p.trim().to_uppercase()).filter(|p| !p.is_empty()).collect(),
        Some(Value::Number(n)) => {
            let v = n.as_u64().unwrap_or(0);
            BITS.iter().enumerate().filter(|(i, _)| v & (1 << i) != 0).map(|(_, b)| (*b).to_string()).collect()
        }
        _ => Vec::new(),
    };
    let mask: u32 = names.iter().filter_map(|n| BITS.iter().position(|b| b == n)).fold(0, |m, i| m | (1 << i));
    let travels = record.get("travel_destinations").and_then(Value::as_array).is_some_and(|a| !a.is_empty());
    let has = |bits: u32| mask & bits != 0;
    [
        (has(0x27ff), "Barter"),
        (has(0x800), "Spells"),
        (travels, "Travel"),
        (has(0x4000), "Training"),
        (has(0x8000), "Spellmaking"),
        (has(0x10000), "Enchanting"),
        (has(0x20000), "Repair"),
    ]
    .into_iter()
    .filter_map(|(on, name)| on.then_some(name))
    .collect()
}

/// The running game, as far as Play knows it.
#[derive(Clone, Debug, Default)]
pub struct GameFacts {
    /// Function conditions by name, lower case (`pccrimelevel`, `talkedtopc`, ...).
    pub values: HashMap<String, f64>,
    /// Kills by actor id, lower case.
    pub dead: HashMap<String, f64>,
    pub personality: f64,
    pub bounty: f64,
    pub gold: f64,
    pub diseased: bool,
    pub weapon_drawn: bool,
    /// The reference's own disposition byte, when something has changed it.
    pub base_disposition: Option<i64>,
    /// The player's eight attributes and 27 skills as their sheet has them, in the game's order:
    /// what Rank Requirement compares (r52 1.2: base values).
    pub base_attributes: Vec<f64>,
    pub base_skills: Vec<f64>,
}

impl GameFacts {
    /// From the request's `state.game`.
    pub fn from_request(g: &Value) -> GameFacts {
        let map = |k: &str| -> HashMap<String, f64> {
            g.get(k).and_then(Value::as_object).map(|m| m.iter().filter_map(|(k, v)| v.as_f64().map(|x| (k.to_lowercase(), x))).collect()).unwrap_or_default()
        };
        let num = |k: &str| g.get(k).and_then(Value::as_f64);
        let list = |k: &str| -> Vec<f64> { g.get(k).and_then(Value::as_array).map(|a| a.iter().map(|v| v.as_f64().unwrap_or(0.0)).collect()).unwrap_or_default() };
        GameFacts {
            values: map("values"),
            dead: map("dead"),
            personality: num("personality").unwrap_or(50.0),
            bounty: num("bounty").unwrap_or(0.0).max(0.0),
            gold: num("gold").unwrap_or(0.0),
            diseased: g.get("diseased").and_then(Value::as_bool).unwrap_or(false),
            weapon_drawn: g.get("weaponDrawn").and_then(Value::as_bool).unwrap_or(false),
            base_disposition: num("baseDisposition").map(|x| x.trunc() as i64),
            base_attributes: list("baseAttributes"),
            base_skills: list("baseSkills"),
        }
    }

    /// The value one condition compares, when the rehearsal's own reading (`known`) has none.
    /// Kills are always the game's count. NotId and its like (Not Cell too: a match fails, the
    /// operator and number not looked at), and the speaker's locals, are left to the picker.
    pub fn answer(&self, flt: &Value, known: Option<f64>, npc: &Value, npc_rank: Option<i64>) -> Option<f64> {
        let id = || flt.get("id").and_then(Value::as_str).unwrap_or("").to_lowercase();
        match flt.get("filter_type").and_then(Value::as_str) {
            Some("Dead") => Some(self.dead.get(&id()).copied().unwrap_or(0.0)),
            Some("Global" | "Journal" | "Item") => Some(known.unwrap_or(0.0)),
            Some("Function") => known.or_else(|| {
                let f = flt.get("function").and_then(Value::as_str).unwrap_or("").to_lowercase();
                // Not a member of the speaker's faction: the player's rank counts as -1.
                if f == "factionrankdifference" {
                    return Some((-1 - npc_rank.or_else(|| npc.get("rank").and_then(Value::as_i64)).unwrap_or(0)) as f64);
                }
                // The page sends no weather indoors, where the game fails the condition.
                let none = if f == "weather" { f64::NAN } else { 0.0 };
                Some(self.values.get(&f).copied().unwrap_or(none))
            }),
            _ => known,
        }
    }
}

/// A game setting's value (`{type, data}`).
pub fn gmst_value(record: &Value) -> Option<Value> {
    record.get("value")?.get("data").cloned()
}

/// The disposition of an NPC toward the player (`NPC::getDisposition`, r52 2): the base byte
/// with the race, personality, faction, crime, disease and drawn weapon terms, cut to a
/// whole number and held in 0..100.
pub fn disposition(base: i64, npc: &Value, faction: Option<&Value>, st: &PlayState, gmst: impl Fn(&str, f64) -> f64) -> i64 {
    let Some(g) = st.game.as_deref() else { return base };
    let low = |v: Option<&Value>| v.and_then(Value::as_str).unwrap_or("").to_lowercase();
    let mut d = base as f64;
    if st.pc_race.as_ref().is_some_and(|r| !r.is_empty() && r.to_lowercase() == low(npc.get("race"))) {
        d += gmst("fDispRaceMod", 5.0);
    }
    d += gmst("fDispPersonalityMult", 0.5) * (g.personality - gmst("fDispPersonalityBase", 50.0));
    let mine = low(npc.get("faction"));
    if !mine.is_empty() {
        // The player's own rank in this faction when a member not expelled, else the lowest reaction toward
        // a faction joined and not expelled, with the rank there (r52 2). A joined faction with no entry in
        // this faction's list is skipped, and on a tie the first in the list wins (r73).
        let standing = st.standing();
        // A member whose own faction has no entry toward itself takes 0 with its rank, not the other joined
        // factions (r73_reading_list 1.5).
        let with = standing.iter().find(|(f, _)| *f == mine).map(|(f, r)| (reaction(faction, f), *r)).or_else(|| {
            toward(faction, &standing).into_iter().reduce(|a, b| if b.0 < a.0 { b } else { a })
        });
        if let Some((reaction, rank)) = with {
            d += gmst("fDispFactionMod", 3.0) * reaction * (gmst("fDispFactionRankMult", 0.5) * rank.max(0) as f64 + gmst("fDispFactionRankBase", 1.0));
        }
    }
    d -= gmst("fDispCrimeMod", 0.0) * g.bounty;
    if g.diseased {
        d += gmst("fDispDiseaseMod", -10.0);
    }
    if g.weapon_drawn {
        d += gmst("fDispWeaponDrawn", -5.0);
    }
    (d.trunc() as i64).clamp(0, 100)
}

/// The reactions of a faction (its record) toward the factions the player has joined and is not
/// expelled from (`standing`), with the player's rank in each, in the order of the faction's list:
/// a joined faction the list has no entry for is skipped, not taken at 0 (r73).
fn toward(faction: Option<&Value>, standing: &[(String, i64)]) -> Vec<(f64, i64)> {
    let list = faction.and_then(|f| f.get("reactions")).and_then(Value::as_array);
    list.into_iter()
        .flatten()
        .filter_map(|r| {
            let other = r.get("faction").and_then(Value::as_str)?.trim();
            let rank = standing.iter().find(|(f, _)| f.eq_ignore_ascii_case(other))?.1;
            Some((r.get("reaction").and_then(Value::as_f64).unwrap_or(0.0), rank))
        })
        .collect()
}

/// The reaction of a faction (its record) toward another (lower id): 0 where its list has none.
fn reaction(faction: Option<&Value>, other: &str) -> f64 {
    faction
        .and_then(|f| f.get("reactions"))
        .and_then(Value::as_array)
        .and_then(|a| a.iter().find(|r| r.get("faction").and_then(Value::as_str).is_some_and(|f| f.trim().eq_ignore_ascii_case(other))))
        .and_then(|r| r.get("reaction").and_then(Value::as_f64))
        .unwrap_or(0.0)
}

/// An attribute or a skill named in a faction record (its name, or its number), as an index in
/// the game's order; `None` for none (-1) or a name not known.
fn stat_index(v: &Value, names: &[&str]) -> Option<usize> {
    match v {
        Value::Number(n) => n.as_i64().filter(|i| *i >= 0 && (*i as usize) < names.len()).map(|i| i as usize),
        Value::String(s) => names.iter().position(|n| n.eq_ignore_ascii_case(s.trim())),
        _ => None,
    }
}

const ATTRIBUTES: [&str; 8] = ["Strength", "Intelligence", "Willpower", "Agility", "Speed", "Endurance", "Personality", "Luck"];
const SKILLS: [&str; 27] = [
    "Block", "Armorer", "MediumArmor", "HeavyArmor", "BluntWeapon", "LongBlade", "Axe", "Spear", "Athletics", "Enchant", "Destruction",
    "Alteration", "Illusion", "Conjuration", "Mysticism", "Restoration", "Alchemy", "Unarmored", "Security", "Sneak", "Acrobatics",
    "LightArmor", "ShortBlade", "Marksman", "Mercantile", "Speechcraft", "HandToHand",
];

/// The function conditions that read the player's standing in the speaker's faction
/// (`faction`, its record; r52 1.2): Reaction Low and High (the lowest and highest reaction of the
/// speaker's faction toward one the player has joined and is not expelled from, skipping one its
/// list has no entry for (r73), 0 with none),
/// PC Expelled (from the speaker's faction) and Rank Requirement (what the player meets of the
/// speaker's faction's next rank: 0 neither, 1 the skills and attributes, 2 the reputation, 3 both).
pub fn faction_values(npc_faction: &str, faction: Option<&Value>, st: &PlayState, g: &GameFacts) -> Vec<(&'static str, f64)> {
    let mine = npc_faction.trim().to_lowercase();
    // A joined faction with no entry in the speaker's faction's list is skipped (r73).
    let reactions: Vec<f64> = if mine.is_empty() { Vec::new() } else { toward(faction, &st.standing()).into_iter().map(|(r, _)| r).collect() };
    let low = reactions.iter().copied().reduce(f64::min).unwrap_or(0.0);
    let high = reactions.iter().copied().reduce(f64::max).unwrap_or(0.0);
    let expelled = !mine.is_empty() && st.expelled.contains(&mine);
    vec![
        ("reactionlow", low),
        ("reactionhigh", high),
        ("pcexpelled", f64::from(expelled)),
        ("rankrequirement", if mine.is_empty() || expelled { 0.0 } else { rank_requirement(&mine, faction, st, g) }),
    ]
}

/// Rank Requirement for a faction the player is not expelled from (r52 1.2): the rank after the
/// player's (rank 0 when not joined); 0 at rank 10 or a rank with no name. The skills and attributes
/// are met with both favored attributes at the rank's two values, one favored skill at its first
/// value, and three favored skills (or every one listed, when fewer) at its second; the reputation
/// with the player's reputation in the faction at the rank's.
fn rank_requirement(mine: &str, faction: Option<&Value>, st: &PlayState, g: &GameFacts) -> f64 {
    let Some(rec) = faction else { return 0.0 };
    let next = st.factions.get(mine).copied().or_else(|| st.pc_faction.as_ref().filter(|f| f.eq_ignore_ascii_case(mine)).map(|_| st.pc_rank.unwrap_or(0))).map_or(0, |r| r.max(0) + 1);
    if next >= 10 {
        return 0.0;
    }
    let named = rec.get("rank_names").and_then(Value::as_array).and_then(|a| a.get(next as usize)).and_then(Value::as_str).is_some_and(|n| !n.trim().is_empty());
    let data = rec.get("data");
    let Some(need) = data.and_then(|d| d.get("requirements")).and_then(Value::as_array).and_then(|a| a.get(next as usize)) else { return 0.0 };
    if !named {
        return 0.0;
    }
    let num = |v: Option<&Value>| v.and_then(Value::as_f64).unwrap_or(0.0);
    let attr = |i: usize| g.base_attributes.get(i).copied().unwrap_or(0.0);
    let skill = |i: usize| g.base_skills.get(i).copied().unwrap_or(0.0);
    let wants = need.get("attributes").and_then(Value::as_array);
    let favored_attrs = data.and_then(|d| d.get("favored_attributes")).and_then(Value::as_array);
    let attrs_ok = (0..2).all(|k| {
        let min = num(wants.and_then(|w| w.get(k)));
        match favored_attrs.and_then(|a| a.get(k)).and_then(|v| stat_index(v, &ATTRIBUTES)) {
            Some(i) => attr(i) >= min,
            None => true,
        }
    });
    let listed: Vec<f64> = data
        .and_then(|d| d.get("favored_skills"))
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|v| stat_index(v, &SKILLS))
        .map(skill)
        .collect();
    let (first, second) = (num(need.get("primary_skill")), num(need.get("favored_skill")));
    let skills_ok = listed.iter().any(|v| *v >= first) && listed.iter().filter(|v| **v >= second).count() >= listed.len().min(3);
    let rep_ok = st.faction_rep.get(mine).copied().unwrap_or(0.0) >= num(need.get("reputation"));
    match (attrs_ok && skills_ok, rep_ok) {
        (true, true) => 3.0,
        (true, false) => 1.0,
        (false, true) => 2.0,
        (false, false) => 0.0,
    }
}

/// The globals a greeting, PayFine and jail set for the fine (`crimeCalcFineGlobals`, r52 7.1).
pub fn fine_globals(bounty: f64, gold: f64, gmst: impl Fn(&str, f64) -> f64) -> Vec<(&'static str, f64)> {
    let part = |mult: f64| {
        let x = mult * bounty;
        if x > 0.0 && x < 1.0 { 1.0 } else { x }
    };
    let discount = part(gmst("fCrimeGoldDiscountMult", 0.5));
    let turn_in = part(gmst("fCrimeGoldTurnInMult", 0.9));
    let has = |x: f64| f64::from(gold >= x);
    vec![
        ("pchascrimegold", has(bounty)),
        ("crimegolddiscount", discount),
        ("pchasgolddiscount", has(discount)),
        ("crimegoldturnin", turn_in),
        ("pchasturnin", has(turn_in)),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn state(game: Value) -> PlayState {
        PlayState::from_request("Balmora", 50, false, Some(&json!({"pcRace": "Dark Elf", "game": game})))
    }

    #[test]
    fn the_fines_globals_follow_the_gold_carried() {
        let g = fine_globals(100.0, 60.0, |_, d| d);
        assert_eq!(g, [("pchascrimegold", 0.0), ("crimegolddiscount", 50.0), ("pchasgolddiscount", 1.0), ("crimegoldturnin", 90.0), ("pchasturnin", 0.0)]);
        assert_eq!(fine_globals(1.0, 0.0, |_, d| d)[1], ("crimegolddiscount", 1.0));
        assert_eq!(fine_globals(0.0, 0.0, |_, d| d)[1], ("crimegolddiscount", 0.0));
    }

    #[test]
    fn disposition_takes_the_games_terms() {
        let npc = json!({"race": "dark elf", "faction": "Temple"});
        let fact = json!({"reactions": [{"faction": "Temple", "reaction": 3}, {"faction": "Thieves Guild", "reaction": -2}]});
        let st = state(json!({"personality": 70, "bounty": 0}));
        assert_eq!(disposition(40, &npc, Some(&fact), &st, |_, d| d), 40 + 5 + 10);
        let mut member = state(json!({"weaponDrawn": true}));
        member.pc_faction = Some("Temple".into());
        member.pc_rank = Some(2);
        // 40 + race 5 + faction 3 x 3 x (0.5 x 2 + 1) - weapon 5.
        assert_eq!(disposition(40, &npc, Some(&fact), &member, |_, d| d), 40 + 5 + 18 - 5);
        member.pc_faction = Some("Thieves Guild".into());
        assert_eq!(disposition(40, &npc, Some(&fact), &member, |_, d| d), 40 + 5 - 12 - 5);
    }

    #[test]
    fn an_expelled_member_counts_as_an_outsider_in_disposition() {
        let npc = json!({"race": "dark elf", "faction": "Temple"});
        let fact = json!({"reactions": [{"faction": "Temple", "reaction": 3}, {"faction": "Thieves Guild", "reaction": -2}]});
        let mut st = PlayState::from_request("Balmora", 50, false, Some(&json!({"pcRace": "Nord", "factions": {"temple": 2, "thieves guild": 1}, "expelled": ["Temple"], "game": {}})));
        // Expelled from the Temple: the Thieves Guild's reaction and rank, 3 x -2 x (0.5 x 1 + 1).
        assert_eq!(disposition(40, &npc, Some(&fact), &st, |_, d| d), 40 - 9);
        st.expelled.clear();
        assert_eq!(disposition(40, &npc, Some(&fact), &st, |_, d| d), 40 + 18);
    }

    #[test]
    fn a_joined_faction_with_no_reaction_entry_is_skipped() {
        // r73: the Mages Guild has no entry in the Temple's list, so it does not pull the lowest to 0.
        let npc = json!({"race": "dark elf", "faction": "Temple"});
        let fact = json!({"reactions": [{"faction": "Imperial Legion", "reaction": 2}, {"faction": "Temple", "reaction": 3}]});
        let st = PlayState::from_request("Balmora", 50, false, Some(&json!({"pcRace": "Nord", "factions": {"mages guild": 5, "imperial legion": 1}, "game": {}})));
        // The Legion's 2 at rank 1: 3 x 2 x (0.5 x 1 + 1).
        assert_eq!(disposition(40, &npc, Some(&fact), &st, |_, d| d), 40 + 9);
        let at = faction_values("Temple", Some(&fact), &st, st.game.as_deref().unwrap());
        assert_eq!(at[..2], [("reactionlow", 2.0), ("reactionhigh", 2.0)]);
        // Only factions with no entry: no reaction, 0.
        let st = PlayState::from_request("Balmora", 50, false, Some(&json!({"pcRace": "Nord", "factions": {"mages guild": 5}, "game": {}})));
        assert_eq!(disposition(40, &npc, Some(&fact), &st, |_, d| d), 40);
        assert_eq!(faction_values("Temple", Some(&fact), &st, st.game.as_deref().unwrap())[..2], [("reactionlow", 0.0), ("reactionhigh", 0.0)]);
    }

    #[test]
    fn a_tie_between_reactions_takes_the_first_in_the_speakers_list() {
        // r73: equal reactions toward two joined factions; the first in the Temple's list gives the rank.
        let npc = json!({"race": "dark elf", "faction": "Temple"});
        let fact = json!({"reactions": [{"faction": "Thieves Guild", "reaction": -2}, {"faction": "Fighters Guild", "reaction": -2}]});
        let st = PlayState::from_request("Balmora", 50, false, Some(&json!({"pcRace": "Nord", "factions": {"fighters guild": 0, "thieves guild": 4}, "game": {}})));
        // The Thieves Guild at rank 4: 3 x -2 x (0.5 x 4 + 1); the Fighters Guild (first by id) would give -6.
        assert_eq!(disposition(40, &npc, Some(&fact), &st, |_, d| d), 40 - 18);
        let fact = json!({"reactions": [{"faction": "Fighters Guild", "reaction": -2}, {"faction": "Thieves Guild", "reaction": -2}]});
        assert_eq!(disposition(40, &npc, Some(&fact), &st, |_, d| d), 40 - 6);
    }

    #[test]
    fn the_faction_conditions_read_reputation_and_expulsion() {
        let rank = |a: i32, b: i32, first: i32, second: i32, rep: i32| json!({"attributes": [a, b], "primary_skill": first, "favored_skill": second, "reputation": rep});
        let fact = json!({
            "rank_names": ["Associate", "Apprentice", "Journeyman", ""],
            "reactions": [{"faction": "Fighters Guild", "reaction": 3}, {"faction": "Thieves Guild", "reaction": -4}],
            "data": {
                "favored_attributes": ["Intelligence", "Willpower"],
                "requirements": [rank(30, 30, 10, 0, 0), rank(30, 30, 20, 10, 5), rank(35, 35, 30, 20, 10), rank(40, 40, 40, 30, 20)],
                "favored_skills": ["Alteration", "Destruction", "Mysticism", "None", "None", "None", "None"],
            },
        });
        let mut attrs = vec![50.0; 8];
        let mut skills = vec![5.0; 27];
        skills[11] = 32.0; // Alteration
        skills[10] = 22.0; // Destruction
        skills[14] = 21.0; // Mysticism
        let req = json!({"factions": {"mages guild": 1, "fighters guild": 0, "thieves guild": 0}, "factionReputation": {"Mages Guild": 10}, "game": {"baseAttributes": attrs, "baseSkills": skills}});
        let mut st = PlayState::from_request("Balmora", 50, false, Some(&req));
        let at = |st: &PlayState| faction_values("Mages Guild", Some(&fact), st, st.game.as_deref().unwrap());
        // Rank 1 to rank 2: 30, then three favored skills at 20, and reputation 10.
        assert_eq!(at(&st), [("reactionlow", -4.0), ("reactionhigh", 3.0), ("pcexpelled", 0.0), ("rankrequirement", 3.0)]);
        st.faction_rep.insert("mages guild".into(), 9.0);
        assert_eq!(at(&st)[3], ("rankrequirement", 1.0), "the skills and attributes only");
        attrs[1] = 34.0;
        st.game.as_mut().unwrap().base_attributes = attrs.clone();
        st.faction_rep.insert("mages guild".into(), 10.0);
        assert_eq!(at(&st)[3], ("rankrequirement", 2.0), "the reputation only");
        // The next rank has no name: 0.
        st.factions.insert("mages guild".into(), 2);
        assert_eq!(at(&st)[3], ("rankrequirement", 0.0));
        // Expelled: 0, and its own faction no longer counts among the reactions.
        st.factions.insert("mages guild".into(), 1);
        st.expelled.insert("thieves guild".into());
        st.expelled.insert("mages guild".into());
        assert_eq!(at(&st), [("reactionlow", 3.0), ("reactionhigh", 3.0), ("pcexpelled", 1.0), ("rankrequirement", 0.0)]);
        // Not joined: the first rank's requirements.
        let st = PlayState::from_request("Balmora", 50, false, Some(&json!({"pcFaction": "-", "game": {"baseAttributes": vec![50; 8], "baseSkills": vec![12; 27]}})));
        assert_eq!(at(&st), [("reactionlow", 0.0), ("reactionhigh", 0.0), ("pcexpelled", 0.0), ("rankrequirement", 3.0)]);
        // A speaker in no faction.
        assert_eq!(faction_values("", None, &st, st.game.as_deref().unwrap())[3], ("rankrequirement", 0.0));
    }

    #[test]
    fn the_services_follow_the_ai_flags() {
        assert_eq!(services(&json!({"ai_data": {"services": "BARTERS_WEAPONS | OFFERS_TRAINING"}})), ["Barter", "Training"]);
        // Enchanted items alone is not in the barter mask (0x27ff).
        assert_eq!(services(&json!({"ai_data": {"services": "BARTERS_ENCHANTED_ITEMS"}})), Vec::<&str>::new());
        assert_eq!(services(&json!({"ai_data": {"services": ["BARTERS_ALCHEMY", "OFFERS_SPELLS", "OFFERS_REPAIRS"]}, "travel_destinations": [{}]})), ["Barter", "Spells", "Travel", "Repair"]);
        assert_eq!(services(&json!({"ai_data": {"services": 0x4800}})), ["Spells", "Training"]);
        assert_eq!(services(&json!({"ai_data": {"services": "BARTERS_WEAPONS | OFFERS_TRAINING"}, "travel_destinations": [{}]})), ["Barter", "Travel", "Training"]);
        assert!(services(&json!({})).is_empty());
    }

    #[test]
    fn in_the_game_every_condition_has_an_answer() {
        let g = GameFacts::from_request(&json!({"values": {"PcCrimeLevel": 200}, "dead": {"Fargoth": 1}}));
        let f = |ftype: &str, func: &str, id: &str| json!({"filter_type": ftype, "function": func, "id": id});
        let npc = json!({"rank": 2});
        assert_eq!(g.answer(&f("Function", "PcCrimeLevel", ""), None, &npc, None), Some(200.0));
        assert!(g.answer(&f("Function", "Weather", ""), None, &npc, None).is_some_and(f64::is_nan), "indoors: no weather");
        assert_eq!(g.answer(&f("Function", "PcVampire", ""), None, &npc, None), Some(0.0));
        assert_eq!(g.answer(&f("Function", "FactionRankDifference", ""), None, &npc, None), Some(-3.0));
        assert_eq!(g.answer(&f("Dead", "", "fargoth"), Some(0.0), &npc, None), Some(1.0));
        assert_eq!(g.answer(&f("Local", "", "noLore"), None, &npc, None), None);
    }
}
