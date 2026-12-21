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
];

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
                Some(self.values.get(&f).copied().unwrap_or(0.0))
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
    fn in_the_game_every_condition_has_an_answer() {
        let g = GameFacts::from_request(&json!({"values": {"PcCrimeLevel": 200}, "dead": {"Fargoth": 1}}));
        let f = |ftype: &str, func: &str, id: &str| json!({"filter_type": ftype, "function": func, "id": id});
        let npc = json!({"rank": 2});
        assert_eq!(g.answer(&f("Function", "PcCrimeLevel", ""), None, &npc, None), Some(200.0));
        assert_eq!(g.answer(&f("Function", "Weather", ""), None, &npc, None), Some(0.0));
        assert_eq!(g.answer(&f("Function", "FactionRankDifference", ""), None, &npc, None), Some(-3.0));
        assert_eq!(g.answer(&f("Dead", "", "fargoth"), Some(0.0), &npc, None), Some(1.0));
        assert_eq!(g.answer(&f("Local", "", "noLore"), None, &npc, None), None);
    }
}
