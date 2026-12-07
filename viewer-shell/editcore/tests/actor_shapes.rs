//! The JSON an actor's and a garment's records have (tes3conv's schema, from the tes3 crate), which the
//! Editor's AI section and biped grid read and write (`ui/src/53_wg_record_forms.js`): the package rows'
//! `type` tag and keys, the service flags, a travel destination, a biped row's slot name and body part ids.
//! The page's tests build their records from these shapes; this fails if the crate changes them.

use serde_json::{json, Value};
use tes3::esp::*;

fn js<T: serde::Serialize>(x: &T) -> Value {
    serde_json::to_value(x).unwrap()
}

#[test]
fn an_npc_has_its_packages_services_and_destinations_in_these_keys() {
    let npc = Npc {
        id: "n".into(),
        ai_data: AiData { hello: 30, fight: 40, flee: 50, alarm: 60, services: ServiceFlags::BARTERS_WEAPONS | ServiceFlags::OFFERS_TRAINING },
        ai_packages: vec![
            AiPackage::Wander(AiWanderPackage { distance: 512, duration: 5, game_hour: 8, idle2: 60, ..Default::default() }),
            AiPackage::Travel(AiTravelPackage { location: [1.0, 2.0, 3.0], reset: 1 }),
            AiPackage::Escort(AiEscortPackage { location: [4.0, 5.0, 6.0], duration: 2, target: "player".to_string().into(), reset: 0, cell: "Balmora".into() }),
            AiPackage::Follow(AiFollowPackage { target: "fargoth".to_string().into(), ..Default::default() }),
            AiPackage::Activate(AiActivatePackage { target: "door".to_string().into(), reset: 1 }),
        ],
        travel_destinations: vec![TravelDestination { translation: [7.0, 8.0, 9.0], rotation: [0.0, 0.0, 1.5], cell: "Seyda Neen".into() }],
        head: "b_n_dark elf_m_head_01".into(),
        hair: "b_n_dark elf_m_hair_01".into(),
        mesh: "x\\anim.nif".into(),
        ..Default::default()
    };
    let v = js(&TES3Object::Npc(npc));
    let ai = &v["ai_data"];
    assert_eq!(ai["hello"], 30);
    assert_eq!(ai["services"], "BARTERS_WEAPONS | OFFERS_TRAINING", "services are one flags string, as the page's flag boxes read it: {ai}");
    let p = v["ai_packages"].as_array().unwrap();
    let types: Vec<&str> = p.iter().map(|x| x["type"].as_str().unwrap()).collect();
    assert_eq!(types, ["Wander", "Travel", "Escort", "Follow", "Activate"]);
    for k in ["distance", "duration", "game_hour", "idle2", "idle3", "idle4", "idle5", "idle6", "idle7", "idle8", "idle9", "reset"] {
        assert!(p[0].get(k).is_some(), "Wander has {k}: {}", p[0]);
    }
    assert_eq!(p[1]["location"], json!([1.0, 2.0, 3.0]));
    assert_eq!(p[2]["target"], "player");
    assert_eq!(p[2]["cell"], "Balmora");
    assert!(p[3].get("duration").is_some() && p[4].get("target").is_some() && p[4].get("duration").is_none());
    let d = &v["travel_destinations"][0];
    assert_eq!(d["translation"], json!([7.0, 8.0, 9.0]));
    assert_eq!(d["cell"], "Seyda Neen");
    assert!(d.get("rotation").is_some());
    assert_eq!(v["head"], "b_n_dark elf_m_head_01");
    assert_eq!(v["mesh"], "x\\anim.nif", "an NPC's custom animation file is `mesh`: {}", v["mesh"]);
}

#[test]
fn armor_and_clothing_biped_rows_and_a_body_part_have_these_keys() {
    let a = Armor {
        id: "a".into(),
        biped_objects: vec![BipedObject { biped_object_type: BipedObjectType::Chest, male_bodypart: "m".into(), female_bodypart: "f".into() }],
        ..Default::default()
    };
    let v = js(&TES3Object::Armor(a));
    assert_eq!(v["biped_objects"][0], json!({"biped_object_type": "Chest", "male_bodypart": "m", "female_bodypart": "f"}));
    let c = Clothing { id: "c".into(), biped_objects: vec![BipedObject { biped_object_type: BipedObjectType::LeftWrist, ..Default::default() }], ..Default::default() };
    assert_eq!(js(&TES3Object::Clothing(c))["biped_objects"][0]["biped_object_type"], "LeftWrist");
    let b = Bodypart {
        id: "b".into(),
        race: "Dark Elf".into(),
        data: BodypartData { part: BodypartId::Hair, flags: BodypartFlags::FEMALE, bodypart_type: BodypartType::Clothing, ..Default::default() },
        ..Default::default()
    };
    let v = js(&TES3Object::Bodypart(b));
    assert_eq!(v["data"]["part"], "Hair");
    assert_eq!(v["data"]["bodypart_type"], "Clothing");
    assert_eq!(v["data"]["flags"], "FEMALE", "{}", v["data"]);
    assert_eq!(v["race"], "Dark Elf");
}

#[test]
fn a_package_of_a_kind_the_list_lacks_is_taken_and_a_wrong_row_is_not() {
    use editcore::edit::coerce;
    let have = json!([{"type": "Wander", "distance": 512, "duration": 5, "game_hour": 8, "idle2": 60, "idle3": 20, "idle4": 0, "idle5": 0,
        "idle6": 0, "idle7": 0, "idle8": 0, "idle9": 0, "reset": 0}]);
    let travel = json!({"type": "Travel", "location": [1, 2.5, 3], "reset": 1});
    let escort = json!({"type": "Escort", "location": [0, 0, 0], "duration": 2, "target": "fargoth", "reset": 0, "cell": "Balmora"});
    let activate = json!({"type": "Activate", "target": "door", "reset": 0});
    let mut list = have.as_array().unwrap().clone();
    list.extend([travel, escort, activate]);
    let got = coerce(&have, &json!(list), None).expect("every kind can be added to a list of Wanders");
    assert_eq!(got[1]["location"], json!([1.0, 2.5, 3.0]), "{got}");
    assert_eq!(got[2]["cell"], "Balmora");
    assert_eq!(got[3]["target"], "door");
    // a key the kind does not have is still refused, and a row of no known kind keeps the old rule
    let bad = json!([have[0].clone(), {"type": "Travel", "location": [0, 0, 0], "reset": 0, "cell": "x"}]);
    assert!(coerce(&have, &bad, None).is_err());
    let odd = json!([have[0].clone(), {"type": "Dance", "steps": 3}]);
    assert!(coerce(&have, &odd, None).is_err());
    // a list that is not packages is checked as before
    let items = json!([{"a": 1}]);
    assert!(coerce(&items, &json!([{"a": 1}, {"type": "Travel", "location": [0, 0, 0], "reset": 0}]), None).is_err());
    // an empty list takes anything, as it always has
    assert!(coerce(&json!([]), &json!(list), None).is_ok());
}
