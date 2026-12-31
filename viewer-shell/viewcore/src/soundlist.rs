//! What a load order's world plays and where it says so: a sound file's facts, the Sound records
//! as OpenMW plays them, a region's ambient sounds, the music lists and the weather sound
//! settings. The Tauri shell's sound commands (`commands/sound.rs`) and the standalone MCP
//! server's `regions`, `music`, `sound_file` and `sound_records` answer through these, so a
//! sound is described the same way in both. Each answers the JSON text the command sends the page.

use std::sync::Arc;

use crate::json::{string_array, J};
use crate::vfs::Vfs;
use crate::world::{SoundDef, World};

/// The decoded sound at `path`, found as the game finds it (through the overlay; a `.wav` nothing
/// supplies as its `.mp3`): the samples, the path as found and who supplies it (the providers'
/// labels, the winner first).
pub fn decode(vfs: &Vfs, path: &str) -> Result<(Arc<crate::audio::Decoded>, String, Vec<String>), String> {
    let (found, loc) = crate::audio::candidates(path)
        .into_iter()
        .find_map(|c| vfs.resolve(&c).map(|l| (c, l)))
        .ok_or_else(|| crate::msg!("eng.not_in_load_order", path = path))?;
    let from: Vec<String> = vfs.providers(&found, &[]).into_iter().map(|(label, _)| label).collect();
    let bytes = vfs.load(&loc).ok_or_else(|| crate::msg!("eng.could_not_read", path = path))?;
    let d = Arc::new(crate::audio::decode(&bytes).map_err(|e| format!("{found}: {e}"))?);
    Ok((d, found, from))
}

/// What Verify says of the sound a record names (`name`, under `Sound/` whether or not it says
/// so), opened as the game finds it: one that will not decode is an error; a silent or clipped
/// one, or one only OpenMW plays, a warning. `None` for a sound with nothing wrong, and for one
/// nothing supplies (the missing file is Verify's own finding). The program's Verify
/// (`editor_link`) and the standalone MCP server's `verify_edits` both ask here.
pub fn sound_problem(vfs: &Vfs, name: &str) -> Option<(&'static str, String)> {
    let rel = name.trim().replace('\\', "/");
    let path = if rel.to_ascii_lowercase().starts_with("sound/") { rel } else { format!("Sound/{rel}") };
    let loc = crate::audio::candidates(&path).into_iter().find_map(|c| vfs.resolve(&c))?;
    let bytes = vfs.load(&loc)?;
    match crate::audio::decode(&bytes) {
        Err(e) => Some(("error", format!("will not play: {e}"))),
        Ok(d) => d.problem().or_else(|| {
            // OpenMW plays what FFmpeg reads; Morrowind.exe only WAV and MP3.
            matches!(d.container, "ogg" | "flac").then(|| format!("is {}: OpenMW plays it, Morrowind.exe does not", d.container.to_uppercase()))
        })
        .map(|m| ("warning", m)),
    }
}

/// A decoded sound's facts and waveform (`n` buckets, at most 2000): `{container, codec, bits,
/// rate, channels, seconds, peak, rms, peaks: [[min, max]...]}`.
pub fn facts(d: &crate::audio::Decoded, n: usize) -> serde_json::Value {
    let peaks: Vec<[f32; 2]> = crate::audio::peaks(d, n.min(2000)).into_iter().map(|(a, b)| [a, b]).collect();
    serde_json::json!({
        "container": d.container, "codec": d.codec, "bits": d.bits, "rate": d.rate,
        "channels": d.channels, "seconds": d.seconds(), "peak": d.peak(), "rms": d.rms(), "peaks": peaks,
    })
}

/// A sound's facts as the page reads them: [`facts`] with `path` (as found) and `from` added.
pub fn info(vfs: &Vfs, path: &str, n: usize) -> Result<String, String> {
    let (d, found, from) = decode(vfs, path)?;
    let mut o = facts(&d, n);
    o["path"] = found.into();
    o["from"] = from.into();
    Ok(o.to_string())
}

/// The game's loudness of a volume byte (0x4029f0; cs-ghidra/archive/r113_combat_magic_sound_animation.md 1): hundredths of a
/// decibel `13.0706 x byte - 3333`, limited to -9999..0, byte 0 silent, as a gain. Everything that makes a
/// sound quieter (the record's volume, the sliders, a weather's share, a script's volume) is multiplied into
/// the byte before this, so the page sends the product here (`63_wg_sound.js` `loud`).
pub fn loud(byte: f64) -> f64 {
    if byte.is_nan() || byte <= 0.0 {
        return 0.0;
    }
    10f64.powf((13.0706 * byte.min(255.0) - 3333.0).clamp(-9999.0, 0.0) / 2000.0)
}

/// A Sound record as the game plays it: the gain of its volume byte ([`loud`]; OpenMW's
/// `mwsound/soundbuffer.cpp` has 3348 for 3333, at most 0.15 dB off), the ranges (both 0:
/// `fAudioDefaultMin/MaxDistance`) times `fAudioMin/MaxDistanceMult`, the minimum at least 1 and
/// the maximum at least it.
pub fn played(w: &World, d: &SoundDef) -> (f64, f64, f64) {
    let g = |k: &str, def: f32| *w.gmst.get(k).unwrap_or(&def) as f64;
    let gain = loud(d.volume as f64);
    let (mut min, mut max) = (d.min as f64, d.max as f64);
    if min == 0.0 && max == 0.0 {
        min = g("faudiodefaultmindistance", 5.0);
        max = g("faudiodefaultmaxdistance", 40.0);
    }
    min *= g("faudiomindistancemult", 20.0);
    max *= g("faudiomaxdistancemult", 50.0);
    let min = min.max(1.0);
    (gain, min, max.max(min))
}

/// `{sound, file, gain, volume, min, max}` of the Sound record `id` (lowercase), `None` when the
/// load order has none or it names no file. `volume` is the record's byte, which the page
/// multiplies its sliders and shares into before [`loud`].
pub fn sound_json(w: &World, id: &str) -> Option<J> {
    let d = w.sounds.get(id)?;
    if d.file.is_empty() {
        return None;
    }
    let (gain, min, max) = played(w, d);
    let mut o = J::obj();
    o.str("sound", id).str("file", &d.file).num("gain", gain).num("volume", d.volume as f64).num("min", min).num("max", max);
    Some(o)
}

/// Sound records by id (a weather's loop): `[{id, sound, file, gain, min, max}]` for those the
/// load order has, as OpenMW plays them.
pub fn records(w: &World, ids: &[String]) -> String {
    let rows: Vec<String> = ids
        .iter()
        .filter_map(|id| {
            let k = id.to_ascii_lowercase();
            let mut o = sound_json(w, &k)?;
            o.str("id", id);
            Some(o.done())
        })
        .collect();
    format!("[{}]", rows.join(","))
}

/// The load order's settings the world's sound follows: every fallback whose key starts
/// `Weather_` and names a sound, the thunder or the environmental sounds' timing, as `{key:
/// value}` - from openmw.cfg's `fallback=` lines, or Morrowind.ini's sections spelled the same
/// way (`[Weather Rain]` `Rain Loop Sound ID` is `Weather_Rain_Rain_Loop_Sound_ID`).
pub fn fallbacks(order_file: &std::path::Path) -> String {
    let mut o = J::obj();
    for (k, v) in crate::weather::fallbacks(order_file) {
        if wanted_fallback(&k) {
            o.str(&k, &v);
        }
    }
    o.done()
}

pub fn wanted_fallback(k: &str) -> bool {
    let l = k.to_ascii_lowercase();
    // And the two under-water ones of Morrowind.ini's [Water] (r113 §4: an animation key's pitch).
    (l.starts_with("weather_") && (l.contains("sound") || l.contains("thunder") || l.contains("using_precip"))) || l == "water_nearwaterunderwaterfreq" || l == "water_nearwaterunderwatervolume"
}

/// The music a folder of the data's `Music/` holds (`explore`, `battle`), as OpenMW's playlists
/// find it: every MP3, WAV, OGG and FLAC under it, loose or packed.
pub fn music(vfs: &Vfs, kind: &str) -> String {
    let k: String = kind.to_ascii_lowercase().chars().filter(|c| c.is_ascii_alphanumeric()).collect();
    string_array(&vfs.list(&format!("music/{k}/"), &[".mp3", ".wav", ".ogg", ".flac"]))
}

/// The load order's regions: `[{id, name, color: [r, g, b], weather: [chance x 8 or 10]}]`, by
/// name; the chances as the game reads them, signed bytes (cs-ghidra/archive/r43_sky.md 1).
pub fn regions(w: &World) -> String {
    let mut list: Vec<&crate::world::RegionDef> = w.region_defs.values().collect();
    list.sort_by_key(|r| (if r.name.is_empty() { r.id.to_ascii_lowercase() } else { r.name.to_ascii_lowercase() }, r.id.to_ascii_lowercase()));
    let rows: Vec<String> = list
        .iter()
        .map(|r| {
            let mut o = J::obj();
            o.str("id", &r.id).str("name", &r.name).raw("color", &format!("[{},{},{}]", r.color[0], r.color[1], r.color[2]));
            let chances: Vec<String> = r.weather.iter().map(|b| (*b as i8).to_string()).collect();
            o.raw("weather", &format!("[{}]", chances.join(",")));
            o.done()
        })
        .collect();
    format!("[{}]", rows.join(","))
}

/// A region's ambient sounds: `[{sound, file, gain, min, max, chance}]`.
pub fn region_sounds(w: &World, region: &str) -> String {
    let rows: Vec<String> = w
        .region_sounds
        .get(&region.to_ascii_lowercase())
        .map(|l| {
            l.iter()
                .filter_map(|(snd, chance)| {
                    let mut o = sound_json(w, snd)?;
                    o.num("chance", *chance as f64);
                    Some(o.done())
                })
                .collect()
        })
        .unwrap_or_default();
    format!("[{}]", rows.join(","))
}

#[cfg(test)]
mod tests {
    use super::loud;

    /// The game's curve (0x4029f0; cs-ghidra/archive/r113_combat_magic_sound_animation.md 1): 255 full, 250 -0.65 dB,
    /// 0 silent, and a product of 255 and 200/255 (a slider at 200) a gain of 0.44, not 0.80.
    #[test]
    fn a_volume_byte_is_loud_as_the_game_makes_it() {
        assert!((loud(255.0) - 1.0).abs() < 1e-3);
        assert!((20.0 * loud(250.0).log10() + 0.65).abs() < 0.01);
        assert_eq!(loud(0.0), 0.0);
        assert!((loud(200.0) - 0.44).abs() < 0.01, "{}", loud(200.0));
        assert!((loud(163.0) - 0.25).abs() < 0.01, "{}", loud(163.0));
        assert!((loud(127.0) - 0.15).abs() < 0.01, "{}", loud(127.0));
        assert!(loud(400.0) <= 1.0 && loud(-1.0) == 0.0);
    }
}
