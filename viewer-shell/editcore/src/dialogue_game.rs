//! What Play mode tells the dialogue's picker about the running game
//! (`viewer-shell/cs-ghidra/r52_dialogue.md`): every condition answered, the disposition as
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
}

impl GameFacts {
    /// From the request's `state.game`.
    pub fn from_request(g: &Value) -> GameFacts {
        let map = |k: &str| -> HashMap<String, f64> {
            g.get(k).and_then(Value::as_object).map(|m| m.iter().filter_map(|(k, v)| v.as_f64().map(|x| (k.to_lowercase(), x))).collect()).unwrap_or_default()
        };
        let num = |k: &str| g.get(k).and_then(Value::as_f64);
        GameFacts {
            values: map("values"),
            dead: map("dead"),
            personality: num("personality").unwrap_or(50.0),
            bounty: num("bounty").unwrap_or(0.0).max(0.0),
            gold: num("gold").unwrap_or(0.0),
            diseased: g.get("diseased").and_then(Value::as_bool).unwrap_or(false),
            weapon_drawn: g.get("weaponDrawn").and_then(Value::as_bool).unwrap_or(false),
            base_disposition: num("baseDisposition").map(|x| x.trunc() as i64),
        }
    }

    /// The value one condition compares, when the rehearsal's own reading (`known`) has none.
    /// Kills are always the game's count. NotId and its like, and the speaker's locals, are
    /// left to the picker.
    pub fn answer(&self, flt: &Value, known: Option<f64>, npc: &Value, npc_rank: Option<i64>) -> Option<f64> {
        let id = || flt.get("id").and_then(Value::as_str).unwrap_or("").to_lowercase();
        match flt.get("filter_type").and_then(Value::as_str) {
            Some("Dead") => Some(self.dead.get(&id()).copied().unwrap_or(0.0)),
            Some("Global" | "Journal" | "Item" | "NotCell") => Some(known.unwrap_or(0.0)),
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
        let toward = |other: &str| -> f64 {
            faction
                .and_then(|f| f.get("reactions"))
                .and_then(Value::as_array)
                .and_then(|a| a.iter().find(|r| low(r.get("faction")) == other))
                .and_then(|r| r.get("reaction").and_then(Value::as_f64))
                .unwrap_or(0.0)
        };
        let joined: Vec<(String, i64)> = if st.factions.is_empty() {
            st.pc_faction.iter().map(|f| (f.to_lowercase(), st.pc_rank.unwrap_or(0))).collect()
        } else {
            st.factions.iter().map(|(f, r)| (f.clone(), *r)).collect()
        };
        // The player's own rank in this faction, else the lowest reaction toward one joined.
        let with = joined.iter().find(|(f, _)| *f == mine).map(|(f, r)| (toward(f), *r)).or_else(|| {
            joined.iter().map(|(f, r)| (toward(f), *r)).min_by(|a, b| a.0.total_cmp(&b.0))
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
