//! The loaded world's sounds, music and regions (PLAN, merge-back step 5), as the program reads
//! them: the same commands its Preview plays from (`commands/sound.rs`, over `viewcore`), asked
//! through the window's bridge, so there is one copy of how OpenMW plays a sound. The server
//! checks what it passes on and pages what comes back. Ids, names and file names in the answers
//! come from the plugins and the data folders: data.

use schemars::JsonSchema;
use serde::{Deserialize, Serialize};

/// A region as the load order defines it.
#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct Region {
    pub id: String,
    pub name: String,
    /// Its color on the map, red, green, blue.
    pub color: Vec<u8>,
    /// The weather chances in the record's order (clear, cloudy, foggy, overcast, rain, thunder,
    /// ash, blight, and with Bloodmoon snow and blizzard), as the game reads them.
    pub weather: Vec<i32>,
}

/// A Sound record as OpenMW plays it: its file, the gain and the distances it is heard between.
#[derive(Debug, Clone, Default, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct PlayedSound {
    /// The id as asked for (sound_records).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    /// The Sound record's id.
    pub sound: String,
    /// Its file, under the data folders' Sound/, as the record names it.
    pub file: String,
    /// The same as a data path, as sound_file takes it.
    pub path: Option<String>,
    /// The gain OpenMW gives it (1 is full).
    pub gain: f64,
    /// The distances, in game units, it is heard at full and fades out by.
    pub min: f64,
    pub max: f64,
    /// A region's ambient sound: the chance, out of 100, it plays.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub chance: Option<f64>,
}

impl PlayedSound {
    /// `path` filled in from `file`.
    pub fn with_path(mut self) -> Self {
        let f = self.file.replace('\\', "/");
        self.path = (!f.is_empty()).then(|| format!("Sound/{}", f.trim_start_matches('/')));
        self
    }
}

/// A region and the ambient sounds it plays.
#[derive(Debug, Serialize, JsonSchema)]
pub struct RegionSounds {
    pub region: Region,
    pub sounds: Vec<PlayedSound>,
}

/// A sound file's facts as the program decodes it.
#[derive(Debug, Default, Serialize, Deserialize, JsonSchema)]
#[serde(default)]
pub struct SoundFile {
    /// The path as found (a .wav nothing supplies is looked for as .mp3, as the game does).
    pub path: String,
    /// The data folders or archives that supply it, the one that wins first.
    pub from: Vec<String>,
    pub container: String,
    pub codec: String,
    pub bits: u32,
    pub rate: u32,
    pub channels: u32,
    pub seconds: f64,
    /// The loudest sample and the root mean square, 0 to 1.
    pub peak: f64,
    pub rms: f64,
    /// The waveform: `peaks` buckets of [lowest, highest] (0 unless asked for).
    pub peaks: Vec<[f32; 2]>,
}

/// Sound records and, when asked, the load order's weather sounds.
#[derive(Debug, Serialize, JsonSchema)]
pub struct SoundRecords {
    /// The ids asked for that are Sound records with a file, as played.
    pub sounds: Vec<PlayedSound>,
    /// The ids asked for that are not.
    pub missing: Vec<String>,
    /// With weather: the openmw.cfg (or Morrowind.ini) settings the weather's sounds follow,
    /// key and value (a Sound record's id, or the thunder's timing).
    pub weather: Option<Vec<(String, String)>>,
}

/// A data path for a sound or a piece of music, checked: relative, no `..`, under `sound/` or
/// `music/`, a sound's extension. The program then looks it up in the data folders only.
pub fn sound_path(path: &str) -> Result<String, String> {
    let p = path.trim().replace('\\', "/");
    let lower = p.to_ascii_lowercase();
    let bad = p.is_empty()
        || p.len() > 260
        || p.starts_with('/')
        || p.contains(':')
        || p.chars().any(char::is_control)
        || p.split('/').any(|s| s == ".." || s == ".")
        || !(lower.starts_with("sound/") || lower.starts_with("music/"))
        || ![".wav", ".mp3", ".ogg", ".flac"].iter().any(|e| lower.ends_with(e));
    if bad {
        return Err(format!(
            "{path:?} is not a sound's data path: Sound/... or Music/... as the data folders hold it (a .wav, .mp3, .ogg or .flac), as sound_records' and music's answers name them"
        ));
    }
    Ok(p)
}

/// A name the program's lookups take: an id or a music folder, short and printable.
pub fn plain(what: &str, s: &str) -> Result<String, String> {
    let s = s.trim();
    if s.is_empty() || s.len() > 64 || s.chars().any(char::is_control) {
        return Err(format!("{what}: at most 64 characters"));
    }
    Ok(s.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_sounds_data_path_passes() {
        assert_eq!(sound_path(r"Sound\Fx\envrn\rain.wav").unwrap(), "Sound/Fx/envrn/rain.wav");
        assert!(sound_path("Music/Explore/mx_explore_1.mp3").is_ok());
        for bad in ["", "/etc/passwd.wav", "C:/x/Sound/a.wav", "Sound/../../a.wav", "Textures/a.dds", "Sound/a.exe", "Sound/./a.wav"] {
            assert!(sound_path(bad).is_err(), "{bad}");
        }
        assert!(plain("region", "Ascadian Isles Region").is_ok());
        assert!(plain("region", &"x".repeat(65)).is_err() && plain("region", " ").is_err());
    }
}
