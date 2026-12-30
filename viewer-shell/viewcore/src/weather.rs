//! Gardenfell's `weather`: Robin Hjelte's, from `gardenfell-install` (viewer-shell/gardenfell,
//! vendored; carried patches in its `patches/`), re-exported so viewcore's callers keep
//! their paths.

pub use gardenfell_install::weather::*;

// The ten weathers and their `glareView` are carried patch 0004 in his crate.

/// The upstream atmosphere fields with Wraithguard's renderer additions (texture maps).
pub fn atmosphere_json(order_file: &std::path::Path, vfs: &crate::vfs::Vfs, layout: &crate::layout::Layout) -> String {
    atmosphere_json_with(order_file, vfs, layout, &WEATHERS)
}

/// The atmosphere for the requested weathers, using our renderer adapter.
pub fn atmosphere_json_with(order_file: &std::path::Path, vfs: &crate::vfs::Vfs, layout: &crate::layout::Layout, weathers: &[&str]) -> String {
    let ini = gardenfell_bytes::openmwcfg::order_text(order_file);
    format!(
        "{{\"ini\":{},\"adjuster\":{},\"mge\":{},\"renderer\":{},\"wondersOfWater\":{},\"records\":{}}}",
        with_extra_timing(ini_json_with(&ini, weathers), &ini, weathers),
        adjuster_json(vfs),
        mge_json_with(layout, weathers),
        crate::renderer::renderer_json(layout, &ini),
        wonders_json(vfs, layout),
        records_json(&ini, weathers)
    )
}

/// The `[Weather]` keys the page's `timing` reads that Gardenfell's `ini_json_with` does not
/// send: (JSON name, ini key). Sent only when the ini has a numeric value; absent means the
/// page's own defaults (1.0 and 0.8, r20).
const EXTRA_TIMING: [(&str, &str); 5] = [
    ("fogDepthChangeSpeed", "Fog Depth Change Speed"),
    ("sunGlareFaderMax", "Sun Glare Fader Max"),
    // Degrees (r27 item 3); the page's default is 15.
    ("sunGlareFaderAngleMax", "Sun Glare Fader Angle Max"),
    // The weather timer (cs-ghidra/archive/r43_sky.md 1; the game's code default 12) and the rain's
    // fall (r43 4; code default 300).
    ("hoursBetweenWeatherChanges", "Hours Between Weather Changes"),
    ("precipGravity", "Precip Gravity"),
];

/// The weather records' keys the game reads per weather that Gardenfell's reader does not
/// send (cs-ghidra/archive/r43_sky.md 1 and 4): (JSON name, the key after `Weather_<name>_`).
const WEATHER_KEYS: [(&str, &str); 13] = [
    ("transitionDelta", "Transition_Delta"),
    ("windSpeed", "Wind_Speed"),
    ("rainThreshold", "Rain_Threshold"),
    ("maxRaindrops", "Max_Raindrops"),
    ("rainDiameter", "Rain_Diameter"),
    ("rainHeightMin", "Rain_Height_Min"),
    ("rainHeightMax", "Rain_Height_Max"),
    ("rainEntranceSpeed", "Rain_Entrance_Speed"),
    ("thunderFrequency", "Thunder_Frequency"),
    ("thunderThreshold", "Thunder_Threshold"),
    ("flashDecrement", "Flash_Decrement"),
    ("stormThreshold", "Storm_Threshold"),
    // Blight's alone in the game (`[Weather Blight] Disease Chance`, read at 0x44ee14; code default
    // .05, the retail ini .10): the storm's disease roll (cs-ghidra/archive/r73_reading_list.md 6.1).
    ("diseaseChance", "Disease_Chance"),
];

/// The snow's keys (cs-ghidra/archive/r52_sky.md 8, `WeatherSnow::simulate` 0x4502a0), read for
/// Snow alone: (JSON name, the key after `Weather_Snow_`). The first six are `[Weather Snow]`'s;
/// the rest are `[Weather]`'s `Snow Gravity Scale`, `Snow High Kill`, `Snow Low Kill` and the
/// `Snow Ripple...` keys, which OpenMW's fallback spelling puts under the same prefix
/// (`Weather_Snow_Gravity_Scale`).
const SNOW_KEYS: [(&str, &str); 14] = [
    ("snowDiameter", "Snow_Diameter"),
    ("snowHeightMin", "Snow_Height_Min"),
    ("snowHeightMax", "Snow_Height_Max"),
    ("snowEntranceSpeed", "Snow_Entrance_Speed"),
    ("maxSnowflakes", "Max_Snowflakes"),
    ("snowThreshold", "Snow_Threshold"),
    ("snowGravityScale", "Gravity_Scale"),
    ("snowHighKill", "High_Kill"),
    ("snowLowKill", "Low_Kill"),
    ("snowRipples", "Ripples"),
    ("snowRippleRadius", "Ripple_Radius"),
    ("snowRipplesPerFlake", "Ripples_Per_Flake"),
    ("snowRippleScale", "Ripple_Scale"),
    ("snowRippleSpeed", "Ripple_Speed"),
];

/// The `[Moons]` keys the game reads for each moon (r43 3, LoadMoonsFromIni 0x43ce50): (JSON
/// name, the key after `Moons_<Masser|Secunda>_`).
const MOON_KEYS: [(&str, &str); 11] = [
    ("size", "Size"),
    ("fadeInStart", "Fade_In_Start"),
    ("fadeInFinish", "Fade_In_Finish"),
    ("fadeOutStart", "Fade_Out_Start"),
    ("fadeOutFinish", "Fade_Out_Finish"),
    ("axisOffset", "Axis_Offset"),
    ("speed", "Speed"),
    ("dailyIncrement", "Daily_Increment"),
    ("fadeStartAngle", "Fade_Start_Angle"),
    ("fadeEndAngle", "Fade_End_Angle"),
    ("earlyFadeAngle", "Moon_Shadow_Early_Fade_Angle"),
];

/// The settings as OpenMW's fallback keys, lowercased, the last of a key winning: an
/// openmw.cfg's `fallback=` lines, or Morrowind.ini's sections spelled that way.
fn fallback_map(text: &str) -> std::collections::HashMap<String, String> {
    let lines: Vec<(String, String)> = text
        .lines()
        .filter_map(|l| l.trim().strip_prefix("fallback=")?.split_once(',').map(|(k, v)| (k.trim().to_string(), v.trim().to_string())))
        .collect();
    let pairs = if lines.is_empty() { ini_fallbacks(text) } else { lines };
    pairs.into_iter().map(|(k, v)| (k.to_ascii_lowercase(), v)).collect()
}

/// Each weather's extra keys and the two moons', only those the ini (or openmw.cfg) has as
/// numbers: `{"weathers":{"Rain":{"transitionDelta":0.015,...}},"moons":{"masser":{...},
/// "secunda":{...}}}`. Absent means the page's code defaults (r43).
pub fn records_json(text: &str, weathers: &[&str]) -> String {
    let f = fallback_map(text);
    let get = |k: &str| f.get(&k.to_ascii_lowercase()).and_then(|v| v.parse::<f32>().ok()).filter(|v| v.is_finite());
    let block = |prefix: &str, keys: &[(&str, &str)]| -> String {
        keys.iter()
            .filter_map(|(name, key)| get(&format!("{prefix}_{key}")).map(|v| format!("\"{name}\":{v}")))
            .collect::<Vec<_>>()
            .join(",")
    };
    let ws: Vec<String> = weathers
        .iter()
        .map(|w| {
            let prefix = format!("Weather_{w}");
            let mut body = block(&prefix, &WEATHER_KEYS);
            if *w == "Snow" {
                let snow = block(&prefix, &SNOW_KEYS);
                if !snow.is_empty() {
                    if !body.is_empty() {
                        body.push(',');
                    }
                    body.push_str(&snow);
                }
            }
            format!("\"{w}\":{{{body}}}")
        })
        .collect();
    format!(
        "{{\"weathers\":{{{}}},\"moons\":{{\"masser\":{{{}}},\"secunda\":{{{}}}}}}}",
        ws.join(","),
        block("Moons_Masser", &MOON_KEYS),
        block("Moons_Secunda", &MOON_KEYS)
    )
}

/// "r,g,b" (0-255 each, spaces allowed) as the JSON array the page reads; None unless all
/// three parse. The ini's `Sun Glare Fader Color` (r27 item 3).
fn parse_rgb(v: &str) -> Option<[u8; 3]> {
    let mut it = v.split(',').map(|p| p.trim().parse::<u8>());
    let c = [it.next()?.ok()?, it.next()?.ok()?, it.next()?.ok()?];
    it.next().is_none().then_some(c)
}

/// Adds [`EXTRA_TIMING`] to the `"timing"` object of Gardenfell's ini JSON, read from the same
/// text with Gardenfell's rules (an openmw.cfg's `fallback=Weather_...` lines converted the same
/// way; section and key case-insensitive, surrounding spaces trimmed, `;` lines skipped).
fn with_extra_timing(json: String, text: &str, weathers: &[&str]) -> String {
    use gardenfell_bytes::ini::{lookup, section};
    let converted = gardenfell_install::weather::openmw_to_ini_with(text, weathers);
    let w = section(converted.as_deref().unwrap_or(text), "Weather");
    let mut add = String::new();
    for (name, key) in EXTRA_TIMING {
        if let Some(v) = lookup(&w, key).and_then(|v| v.parse::<f32>().ok()).filter(|v| v.is_finite()) {
            add.push_str(&format!(",\"{name}\":{v}"));
        }
    }
    if let Some(c) = lookup(&w, "Sun Glare Fader Color").and_then(parse_rgb) {
        add.push_str(&format!(",\"sunGlareFaderColor\":[{},{},{}]", c[0], c[1], c[2]));
    }
    let marker = "\"timing\":{";
    match (add.is_empty(), json.find(marker)) {
        (false, Some(at)) => {
            let end = at + marker.len() + json[at + marker.len()..].find('}').unwrap_or(0);
            format!("{}{}{}", &json[..end], add, &json[end..])
        }
        _ => json,
    }
}

/// The load order's fallback settings: openmw.cfg's `fallback=` lines (its chain), or
/// Morrowind.ini's sections spelled as OpenMW spells them (`[Weather Rain]` `Rain Loop
/// Sound ID=Rain` is `Weather_Rain_Rain_Loop_Sound_ID`), in file order.
pub fn fallbacks(order_file: &std::path::Path) -> Vec<(String, String)> {
    if gardenfell_bytes::paths::is_openmw_cfg(order_file) {
        gardenfell_bytes::openmwcfg::read(order_file).fallback
    } else {
        ini_fallbacks(&gardenfell_bytes::openmwcfg::order_text(order_file))
    }
}

/// Morrowind.ini's `[Section]` `Key=value` lines as OpenMW's fallback keys.
pub fn ini_fallbacks(text: &str) -> Vec<(String, String)> {
    let mut sec = String::new();
    let mut out = Vec::new();
    for line in text.lines() {
        let t = line.trim();
        if t.starts_with(';') {
            continue;
        }
        if let Some(n) = t.strip_prefix('[').and_then(|r| r.strip_suffix(']')) {
            sec = n.trim().replace(' ', "_");
        } else if let Some((k, v)) = t.split_once('=') {
            if !sec.is_empty() {
                out.push((format!("{}_{}", sec, k.trim().replace(' ', "_")), v.trim().to_string()));
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    #[test]
    fn morrowind_ini_reads_as_openmw_s_fallbacks() {
        let f = super::ini_fallbacks("[Weather Rain]\r\nRain Loop Sound ID=Rain\r\n; x=y\r\n[Weather]\r\nMinimum Time Between Environmental Sounds=1.0\r\n");
        assert_eq!(f, vec![
            ("Weather_Rain_Rain_Loop_Sound_ID".to_string(), "Rain".to_string()),
            ("Weather_Minimum_Time_Between_Environmental_Sounds".to_string(), "1.0".to_string()),
        ]);
    }

    #[test]
    fn atmosphere_keeps_openmw_texture_map_settings() {
        let dir = std::env::temp_dir().join(format!("wg_weather_maps_{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let order = dir.join("openmw.cfg");
        std::fs::write(&order, "fallback=Weather_Blizzard_Cloud_Speed,7.5\n").unwrap();
        std::fs::write(dir.join("settings.cfg"), "[Shaders]\nauto use object normal maps = true\nauto use terrain normal maps = false\nauto use terrain specular maps = true\nnormal map pattern = _custom_n\nterrain specular map pattern = _custom_spec\n").unwrap();
        let layout = crate::layout::Layout { order_file: order.clone(), ..Default::default() };
        let json = super::atmosphere_json_with(&order, &crate::vfs::Vfs::default(), &layout, &super::ALL_WEATHERS);
        std::fs::remove_dir_all(&dir).unwrap();
        let parsed = crate::json::parse(&json).unwrap();
        let maps = parsed.get("renderer").unwrap().get("maps").expect("map settings reach the page");
        assert_eq!(maps.get("objectNormal").and_then(|v| v.as_bool()), Some(true));
        assert_eq!(maps.get("terrainNormal").and_then(|v| v.as_bool()), Some(false));
        assert_eq!(maps.get("terrainSpecular").and_then(|v| v.as_bool()), Some(true));
        assert_eq!(maps.get("normalPattern").and_then(|v| v.as_str()), Some("_custom_n"));
        assert_eq!(maps.get("terrainSpecularPattern").and_then(|v| v.as_str()), Some("_custom_spec"));
        assert!(parsed.get("wondersOfWater").is_some());
        assert!(parsed.get("ini").unwrap().get("weathers").unwrap().get("Blizzard").is_some());
    }

    fn timing_of(order_name: &str, body: &str) -> crate::json::Val {
        /* A folder of its own per call: the tests run in parallel, and two calls with the same
        file name shared one folder by name and process, each removing it under the other. */
        static SEQ: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
        let n = SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!("wg_weather_extra_{}_{}_{}", order_name.replace('.', "_"), std::process::id(), n));
        std::fs::create_dir_all(&dir).unwrap();
        let order = dir.join(order_name);
        std::fs::write(&order, body).unwrap();
        let layout = crate::layout::Layout { order_file: order.clone(), ..Default::default() };
        let json = super::atmosphere_json_with(&order, &crate::vfs::Vfs::default(), &layout, &super::ALL_WEATHERS);
        let _ = std::fs::remove_dir_all(&dir);
        crate::json::parse(&json).unwrap().get("ini").unwrap().get("timing").unwrap().clone()
    }

    #[test]
    fn fog_and_glare_keys_are_sent_when_the_ini_has_them() {
        let t = timing_of("Morrowind.ini", "[weather]\r\n; Fog Depth Change Speed=9\r\n fog depth change speed = 2.5 \r\nSun Glare Fader Max=0.5\r\nSunrise Time=6\r\n");
        assert_eq!(t.get("fogDepthChangeSpeed").and_then(|v| v.as_f64()), Some(2.5));
        assert_eq!(t.get("sunGlareFaderMax").and_then(|v| v.as_f64()), Some(0.5));
        assert_eq!(t.get("sunrise").and_then(|v| v.as_f64()), Some(6.0));
    }

    #[test]
    fn fog_and_glare_keys_are_left_out_when_absent_or_not_numbers() {
        let t = timing_of("Morrowind.ini", "[Weather]\nSunrise Time=6\nSun Glare Fader Max=lots\n");
        assert!(t.get("fogDepthChangeSpeed").is_none());
        assert!(t.get("sunGlareFaderMax").is_none());
        assert!(t.get("sunset").is_some());
    }

    #[test]
    fn fog_and_glare_keys_come_through_openmw_cfg_fallbacks() {
        let t = timing_of("openmw.cfg", "fallback=Weather_Fog_Depth_Change_Speed,3\nfallback=Weather_Sun_Glare_Fader_Max, 0.25\n");
        assert_eq!(t.get("fogDepthChangeSpeed").and_then(|v| v.as_f64()), Some(3.0));
        assert_eq!(t.get("sunGlareFaderMax").and_then(|v| v.as_f64()), Some(0.25));
        let none = timing_of("openmw.cfg", "fallback=Weather_Sunrise_Time,6\n");
        assert!(none.get("fogDepthChangeSpeed").is_none() && none.get("sunGlareFaderMax").is_none());
        assert!(none.get("sunGlareFaderAngleMax").is_none() && none.get("sunGlareFaderColor").is_none());
    }

    #[test]
    fn glare_fader_angle_and_color_come_through_when_present() {
        let t = timing_of("Morrowind.ini", "[Weather]\nSun Glare Fader Angle Max=30.0\nSun Glare Fader Color=222, 95,39\n");
        assert_eq!(t.get("sunGlareFaderAngleMax").and_then(|v| v.as_f64()), Some(30.0));
        let c = t.get("sunGlareFaderColor").and_then(|v| v.as_arr()).expect("color array");
        let c: Vec<f64> = c.iter().filter_map(|v| v.as_f64()).collect();
        assert_eq!(c, vec![222.0, 95.0, 39.0]);
        let t = timing_of("openmw.cfg", "fallback=Weather_Sun_Glare_Fader_Color,10,20,30\nfallback=Weather_Sun_Glare_Fader_Angle_Max,12.5\n");
        assert_eq!(t.get("sunGlareFaderAngleMax").and_then(|v| v.as_f64()), Some(12.5));
        assert!(t.get("sunGlareFaderColor").is_some());
    }

    #[test]
    fn weather_records_and_moons_come_from_the_ini_or_openmw_cfg() {
        let ini = "[Weather]\r\nHours Between Weather Changes=20\r\nPrecip Gravity=575\r\n[Weather Rain]\r\nTransition Delta=.015\r\nMax Raindrops=450\r\nRain Threshold=0.6\r\nWind Speed=.3\r\n[Weather Thunderstorm]\r\nThunder Frequency=.4\r\nFlash Decrement=4\r\n[Moons]\r\nMasser Size=94\r\nMasser Moon Shadow Early Fade Angle=0.5\r\nSecunda Axis Offset=50\r\n";
        let t = timing_of("Morrowind.ini", ini);
        assert_eq!(t.get("hoursBetweenWeatherChanges").and_then(|v| v.as_f64()), Some(20.0));
        assert_eq!(t.get("precipGravity").and_then(|v| v.as_f64()), Some(575.0));
        let r = crate::json::parse(&super::records_json(ini, &super::ALL_WEATHERS)).unwrap();
        let w = |n: &str, k: &str| r.get("weathers").unwrap().get(n).unwrap().get(k).and_then(|v| v.as_f64());
        assert_eq!(w("Rain", "maxRaindrops"), Some(450.0));
        assert!((w("Rain", "transitionDelta").unwrap() - 0.015).abs() < 1e-6);
        assert_eq!(w("Thunderstorm", "flashDecrement"), Some(4.0));
        assert_eq!(w("Clear", "transitionDelta"), None, "absent keys are left out");
        let m = |n: &str, k: &str| r.get("moons").unwrap().get(n).unwrap().get(k).and_then(|v| v.as_f64());
        assert_eq!(m("masser", "size"), Some(94.0));
        assert_eq!(m("masser", "earlyFadeAngle"), Some(0.5));
        assert_eq!(m("secunda", "axisOffset"), Some(50.0));
        let cfg = "fallback=Weather_Blizzard_Transition_Delta,0.03\nfallback=Moons_Secunda_Speed,1.2\nfallback=Weather_Rain_Max_Raindrops,lots\n";
        let r = crate::json::parse(&super::records_json(cfg, &super::ALL_WEATHERS)).unwrap();
        assert!((r.get("weathers").unwrap().get("Blizzard").unwrap().get("transitionDelta").unwrap().as_f64().unwrap() - 0.03).abs() < 1e-6);
        assert!(r.get("weathers").unwrap().get("Rain").unwrap().get("maxRaindrops").is_none(), "not a number");
        assert!((r.get("moons").unwrap().get("secunda").unwrap().get("speed").unwrap().as_f64().unwrap() - 1.2).abs() < 1e-6);
    }

    #[test]
    fn blight_disease_chance_comes_from_the_ini_or_openmw_cfg() {
        let ini = "[Weather Blight]\r\nStorm Threshold=.70\r\nDisease Chance=0.10\r\n";
        let r = crate::json::parse(&super::records_json(ini, &super::ALL_WEATHERS)).unwrap();
        let w = |n: &str| r.get("weathers").unwrap().get(n).unwrap().get("diseaseChance").and_then(|v| v.as_f64());
        assert!((w("Blight").unwrap() - 0.1).abs() < 1e-6);
        assert_eq!(w("Ashstorm"), None, "Blight's own line");
        let cfg = "fallback=Weather_Blight_Disease_Chance,0.25\n";
        let r = crate::json::parse(&super::records_json(cfg, &super::ALL_WEATHERS)).unwrap();
        assert!((r.get("weathers").unwrap().get("Blight").unwrap().get("diseaseChance").unwrap().as_f64().unwrap() - 0.25).abs() < 1e-6);
    }

    #[test]
    fn snow_keys_come_from_both_ini_sections_or_openmw_cfg() {
        // Morrowind.ini: the flakes' numbers under [Weather Snow], the fall, kills and ripples under [Weather].
        let ini = "[Weather]\r\nSnow Ripples=0\r\nSnow Ripple Radius=1024\r\nSnow Gravity Scale=0.1\r\nSnow High Kill=700\r\nSnow Low Kill=150\r\n[Weather Snow]\r\nSnow Diameter=800\r\nSnow Height Min=400\r\nSnow Height Max=700\r\nSnow Entrance Speed=6\r\nMax Snowflakes=750\r\nSnow Threshold=0.5\r\nWind Speed=0\r\n";
        let r = crate::json::parse(&super::records_json(ini, &super::ALL_WEATHERS)).unwrap();
        let w = |n: &str, k: &str| r.get("weathers").unwrap().get(n).unwrap().get(k).and_then(|v| v.as_f64());
        assert_eq!(w("Snow", "maxSnowflakes"), Some(750.0));
        assert_eq!(w("Snow", "snowDiameter"), Some(800.0));
        assert_eq!(w("Snow", "snowHeightMax"), Some(700.0));
        assert_eq!(w("Snow", "snowEntranceSpeed"), Some(6.0));
        assert!((w("Snow", "snowThreshold").unwrap() - 0.5).abs() < 1e-6);
        assert!((w("Snow", "snowGravityScale").unwrap() - 0.1).abs() < 1e-6);
        assert_eq!(w("Snow", "snowLowKill"), Some(150.0));
        assert_eq!(w("Snow", "snowRipples"), Some(0.0));
        assert_eq!(w("Snow", "windSpeed"), Some(0.0), "and the record's own keys beside them");
        assert_eq!(w("Rain", "snowGravityScale"), None, "Snow's alone");
        let cfg = "fallback=Weather_Snow_Gravity_Scale,0.1\nfallback=Weather_Snow_Max_Snowflakes,750\nfallback=Weather_Snow_Snow_Threshold,0.5\n";
        let r = crate::json::parse(&super::records_json(cfg, &super::ALL_WEATHERS)).unwrap();
        let w = |k: &str| r.get("weathers").unwrap().get("Snow").unwrap().get(k).and_then(|v| v.as_f64());
        assert_eq!(w("maxSnowflakes"), Some(750.0));
        assert!((w("snowGravityScale").unwrap() - 0.1).abs() < 1e-6 && (w("snowThreshold").unwrap() - 0.5).abs() < 1e-6);
    }

    #[test]
    fn glare_fader_color_that_is_not_three_bytes_is_left_out() {
        for bad in ["1,2", "1,2,3,4", "a,b,c", "300,1,1", ""] {
            let t = timing_of("Morrowind.ini", &format!("[Weather]\nSunrise Time=6\nSun Glare Fader Color={bad}\n"));
            assert!(t.get("sunGlareFaderColor").is_none(), "{bad}");
        }
    }
}
