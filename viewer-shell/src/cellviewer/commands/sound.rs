// Sound: a file's facts and samples, what the cell's objects and regions play, the music lists.
// Part of the command layer (`../commands.rs`, which registers every command and says why
// each is `#[tauri::command(async)]`); split out by page, 2026-11-09.

use super::*;

/* ---- sounds (SOUND.md step 1: hear a file) ------------------------------------------

   A sound is decoded here (`viewcore::audio`, Symphonia) and played by the page with Web
   Audio. The page asks for what the file is and its waveform (`sound_info`), then the PCM
   (`sound_pcm`); the last one decoded is kept so the two do not decode it twice. Paths are as
   the data folders hold them (`Sound/Fx/...`, `Music/Explore/...`), found as the game finds
   them: through the overlay, and a `.wav` nothing supplies as its `.mp3`. */

pub(super) static SOUND: Mutex<Option<(String, std::sync::Arc<viewcore::audio::Decoded>, String, Vec<String>)>> = Mutex::new(None);

/// The decoded sound at `path`, its resolved path and who supplies it (the providers'
/// labels, the winner first).
pub(super) fn sound_of(path: &str, state: &State) -> Result<(std::sync::Arc<viewcore::audio::Decoded>, String, Vec<String>), String> {
    let key = viewcore::vfs::norm(path);
    if let Some((k, d, found, from)) = SOUND.lock().unwrap_or_else(|p| p.into_inner()).as_ref() {
        if *k == key {
            return Ok((d.clone(), found.clone(), from.clone()));
        }
    }
    let vfs = vfs_of(state)?;
    let (d, found, from) = viewcore::soundlist::decode(&vfs, path)?;
    *SOUND.lock().unwrap_or_else(|p| p.into_inner()) = Some((key, d.clone(), found.clone(), from.clone()));
    Ok((d, found, from))
}

/// A sound's facts and waveform: `{path (as found), container, codec, bits, rate, channels,
/// seconds, peak, rms, from: [provider labels, the winner first], peaks: [[min, max]...]}`,
/// `peaks` `n` buckets (at most 2000).
///
/// Kept in the scans' cache by the file that supplies the sound (its path on disk, or its
/// archive and name in it) while that file is as it was (Static, 2026-11-17, SOUND.md: a sound
/// is decoded once, not again each run): what is decoded is kept, and `path` and `from` are
/// asked of the data folders each time, since a mod added since can supply the same file too.
#[tauri::command(async)]
pub(super) fn sound_info(path: String, n: usize, state: State) -> Result<String, String> {
    let n = n.min(2000);
    let kept = sound_file(&path, &state).map(|(found, from, key, stamp)| (found, from, format!("{key}\0{n}"), stamp));
    let cache = scan_cache();
    // (No `let` chains: check-commands compiles this file as Rust 2021.)
    let hit = match (&kept, cache) {
        (Some((_, _, key, stamp)), Some(c)) => c.get_fact("sound_info", key, stamp).and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).ok()),
        _ => None,
    };
    if let (Some(serde_json::Value::Object(mut o)), Some((found, from, _, _))) = (hit, &kept) {
        o.insert("path".into(), found.clone().into());
        o.insert("from".into(), from.clone().into());
        return Ok(serde_json::Value::Object(o).to_string());
    }
    let (d, found, from) = sound_of(&path, &state)?;
    let facts = viewcore::soundlist::facts(&d, n);
    if let (Some((_, _, key, stamp)), Some(c)) = (&kept, cache) {
        c.put_fact("sound_info", key, stamp, facts.to_string().as_bytes());
    }
    let mut o = facts;
    o["path"] = found.into();
    o["from"] = from.into();
    Ok(o.to_string())
}

/// Where a sound comes from, without reading it: `(path as found, providers, the file's name,
/// its stamp)`; the stamp is the archive's for a sound packed in one. `None` when it is not
/// found or the file cannot be stamped (it is then read, and nothing kept).
fn sound_file(path: &str, state: &State) -> Option<(String, Vec<String>, String, editcore::cache::Stamp)> {
    let v = vfs_of(state).ok()?;
    let (found, loc) = viewcore::audio::candidates(path).into_iter().find_map(|c| v.resolve(&c).map(|l| (c, l)))?;
    let file = match &loc {
        viewcore::vfs::Loc::Disk(p) => p.clone(),
        viewcore::vfs::Loc::Packed { archive, .. } => v.archives.get(*archive)?.path.clone(),
    };
    let stamp = editcore::cache::stamp(&file)?;
    let from: Vec<String> = v.providers(&found, &[]).into_iter().map(|(label, _)| label).collect();
    Some((found, from, loc.ident(&v), stamp))
}

pub(super) use viewcore::soundlist::played as sound_played;

/// The sounds placed objects loop (SOUND.md step 2): for each object id asked about that
/// is a light with a sound, or an activator, door or container whose script loops one on
/// itself (`PlayLoopSound3D`; `...VP`'s volume times the record's), `{id, sound, file, gain,
/// min, max, via: "light"|"script"}` as OpenMW plays it - as bytes (`WGTB`, Static
/// 2026-11-17: JSON only where it is needed; every object of the scene is asked about):
/// `emitters` `sssddds`, those fields in that order. Read by 63_wg_sound.js.
#[tauri::command(async)]
pub(super) fn sound_emitters(ids: Vec<String>, state: State) -> Result<tauri::ipc::Response, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let mut rows = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for id in ids {
        let k = id.to_ascii_lowercase();
        if !seen.insert(k.clone()) {
            continue;
        }
        let (snd, vol, via) = if let Some(snd) = w.light_sounds.get(&k) {
            (snd, 1.0f32, "light")
        } else if let Some((snd, vol)) = w.object_scripts.get(&k).and_then(|sc| w.script_loops.get(sc)) {
            (snd, *vol, "script")
        } else {
            continue;
        };
        let Some(d) = w.sounds.get(snd).filter(|d| !d.file.is_empty()) else { continue };
        // The script's volume is multiplied into the record's byte before the game's curve (r113 1).
        let (_, min, max) = sound_played(&w, d);
        let gain = viewcore::soundlist::loud(d.volume as f64 * vol.clamp(0.0, 1.0) as f64);
        rows.push((k, snd, &d.file, gain, min, max, via));
    }
    let mut tb = Tables::new();
    tb.table("emitters", "sssddds", rows.len());
    for (id, snd, file, gain, min, max, via) in &rows {
        tb.s(id).s(snd).s(file).d(*gain).d(*min).d(*max).s(via);
    }
    Ok(tauri::ipc::Response::new(tb.done()))
}

/// The load order's settings the world's sound follows (SOUND.md step 3): every fallback
/// whose key starts `Weather_` and names a sound, the thunder or the environmental sounds'
/// timing, as `{key: value}` - from openmw.cfg's `fallback=` lines, or Morrowind.ini's
/// sections spelled the same way (`[Weather Rain]` `Rain Loop Sound ID` is
/// `Weather_Rain_Rain_Loop_Sound_ID`).
#[tauri::command(async)]
pub(super) fn sound_fallbacks(state: State) -> Result<String, String> {
    let order = { state.app().order_file.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install_is"))?;
    Ok(viewcore::soundlist::fallbacks(&order))
}

/// Sound records by id (a weather's loop, SOUND.md step 3): `[{id, sound, file, gain, min,
/// max}]` for those the load order has, as OpenMW plays them.
#[tauri::command(async)]
pub(super) fn sound_records(ids: Vec<String>, state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    Ok(viewcore::soundlist::records(&w, &ids))
}

/// Wraithguard: a creature's sound for each SNDG type (`viewcore::anim::SOUND_GEN_NAMES`: Left,
/// Right, SwimLeft, SwimRight, Moan, Roar, Scream, Land), for the Preview's `SoundGen:` text
/// keys (`ui/src/91_wg_animsound.js`): `{id: [soundId x 8]}`, "" for a type it has none of,
/// keyed by the id as asked (lowercased).
#[tauri::command(async)]
pub(super) fn sound_gens(ids: Vec<String>, state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    let mut out = serde_json::Map::new();
    for id in ids {
        let gens = w.creature_sound_gens(&id);
        out.insert(id.to_ascii_lowercase(), serde_json::Value::from(gens.to_vec()));
    }
    Ok(serde_json::Value::Object(out).to_string())
}

/// The music a folder of the data's `Music/` holds (`explore`, `battle`), as OpenMW's
/// playlists find it: every MP3, WAV, OGG and FLAC under it, loose or packed.
#[tauri::command(async)]
pub(super) fn music_list(kind: String, state: State) -> Result<String, String> {
    let v = vfs_of(&state)?;
    Ok(viewcore::soundlist::music(&v, &kind))
}

/// The load order's regions for the cell map (TODO, "The world"): `[{id, name, color:
/// [r, g, b], weather: [chance x 8 or 10]}]`, by name; the chances as the game reads them,
/// signed bytes (cs-ghidra/archive/r43_sky.md 1), for the Preview's weather (25_sky.js).
#[tauri::command(async)]
pub(super) fn regions_list(state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    Ok(viewcore::soundlist::regions(&w))
}

/// A region's ambient sounds (SOUND.md step 3): `[{sound, file, gain, min, max, chance}]`.
#[tauri::command(async)]
pub(super) fn region_sounds(region: String, state: State) -> Result<String, String> {
    let w = { state.app().world.clone() }.ok_or_else(|| viewcore::msg!("eng.no_install"))?;
    Ok(viewcore::soundlist::region_sounds(&w, &region))
}

/// A sound's samples for the page to play (`viewcore::audio::pcm_bytes`: `WGS1`, the header,
/// interleaved little-endian `i16`).
#[tauri::command(async)]
pub(super) fn sound_pcm(path: String, state: State) -> Result<tauri::ipc::Response, String> {
    let (d, _, _) = sound_of(&path, &state)?;
    Ok(tauri::ipc::Response::new(viewcore::audio::pcm_bytes(&d)))
}
