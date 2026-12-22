//! Wraithguard (carried patch 0004): the ten weathers are opt-in. The plain readers keep
//! round 17h's Clear only; the `*_with` readers given `ALL_WEATHERS` read every block.

use gardenfell_bytes::json::parse;
use gardenfell_install::weather::{ini_json, ini_json_with, openmw_to_ini_with, ALL_WEATHERS};

const INI: &str = "[Weather]\nSunrise Time=6\n\
[Weather Clear]\nCloud Speed=1.25\nGlare View=1\n\
[Weather Foggy]\nCloud Speed=1.25\nGlare View=0.25\n\
[Weather Blizzard]\nCloud Speed=7.5\nGlare View=0\n";

#[test]
fn the_plain_reader_is_still_clear_only() {
    let v = parse(&ini_json(INI)).unwrap();
    let w = v.get("weathers").unwrap();
    assert!(w.get("Clear").is_some());
    assert!(w.get("Foggy").is_none() && w.get("Blizzard").is_none(), "round 17h unchanged");
}

#[test]
fn all_weathers_reads_every_block_and_its_glare_view() {
    let v = parse(&ini_json_with(INI, &ALL_WEATHERS)).unwrap();
    let w = v.get("weathers").unwrap();
    let glare = |n: &str| w.get(n).unwrap().get("glareView").unwrap().as_f64().unwrap();
    assert_eq!(glare("Clear"), 1.0);
    assert_eq!(glare("Foggy"), 0.25);
    assert_eq!(glare("Blizzard"), 0.0);
    assert!(w.get("Rain").is_none(), "a weather the ini has no block for is left out");
}

#[test]
fn openmw_fallbacks_go_to_their_own_weather() {
    let cfg = "fallback=Weather_Clear_Cloud_Speed,1.25\nfallback=Weather_Cloudy_Glare_View,0.5\n";
    let ini = openmw_to_ini_with(cfg, &ALL_WEATHERS).unwrap();
    assert!(ini.contains("[Weather Cloudy]\nGlare View=0.5"), "{ini}");
}

/// Patch 0044: `Clouds Maximum Percent` per weather and `Timescale Clouds` in the timings, from Morrowind.ini and from
/// openmw.cfg's fallbacks alike (Morrowind.exe `updateClouds` 0x43ec20, Wraithguard `cs-ghidra/r52_sky.md` 7).
#[test]
fn clouds_maximum_percent_and_timescale_clouds_are_read() {
    let ini = "[Weather]\nTimescale Clouds=1\n\
[Weather Clear]\nCloud Speed=1.25\nClouds Maximum Percent=1.0\n\
[Weather Thunderstorm]\nCloud Speed=3\nClouds Maximum Percent=0.66\n\
[Weather Foggy]\nCloud Speed=1.25\n";
    let cfg = "fallback=Weather_Timescale_Clouds,1\n\
fallback=Weather_Clear_Clouds_Maximum_Percent,1.0\n\
fallback=Weather_Thunderstorm_Clouds_Maximum_Percent,0.66\n\
fallback=Weather_Foggy_Cloud_Speed,1.25\n";
    for (what, text) in [("Morrowind.ini", ini), ("openmw.cfg", cfg)] {
        let v = parse(&ini_json_with(text, &ALL_WEATHERS)).unwrap();
        assert_eq!(v.get("timing").unwrap().get("timescaleClouds").unwrap().as_bool(), Some(true), "{what}");
        let w = v.get("weathers").unwrap();
        let cmp = |n: &str| w.get(n).unwrap().get("cloudsMaxPercent").unwrap().as_f64().unwrap();
        assert!((cmp("Thunderstorm") - 0.66).abs() < 1e-6, "{what}");
        assert_eq!(cmp("Clear"), 1.0, "{what}");
        assert_eq!(cmp("Foggy"), 1.0, "{what}: a weather without the key has 1");
    }
    let off = parse(&ini_json_with("[Weather]\nTimescale Clouds=0\n[Weather Clear]\nCloud Speed=1\n", &ALL_WEATHERS)).unwrap();
    assert_eq!(off.get("timing").unwrap().get("timescaleClouds").unwrap().as_bool(), Some(false));
    let none = parse(&ini_json_with("[Weather Clear]\nCloud Speed=1\n", &ALL_WEATHERS)).unwrap();
    assert_eq!(none.get("timing").unwrap().get("timescaleClouds").unwrap().as_bool(), Some(false), "no key: off");
}
