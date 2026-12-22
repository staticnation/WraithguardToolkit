// Video: the install's Bink files (`Video/*.bik`), decoded here (`wg-bink`) for the page to draw.
// Part of the command layer (`../commands.rs`, which registers every command and says why
// each is `#[tauri::command(async)]`).

use super::*;

/* ---- videos (cs-ghidra/r50_play_research.md 1) ---------------------------------------------

   The page asks what there is (`video_list`, with Morrowind.ini's names for the logos and the
   intro), opens one (`video_open`) and then takes its frames in order, a few at a time
   (`video_frames`), to play them at the file's rate (the page's player is still to come). One video is open at a
   time: opening another lets the one before go. */

/// The video open: its number and its decoder.
type Open = (u32, std::sync::Arc<Mutex<wg_bink::Bink>>);
static VIDEO: Mutex<Option<Open>> = Mutex::new(None);
static VIDEO_NEXT: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(1);

/// Frames a batch holds at most (at 640 x 480, about 1.2 MB each).
const MOST_FRAMES: u32 = 30;

/// A video's path in the overlay: the game builds `Data Files\Video\<name>`, so a bare name
/// is under `Video`. `None` for a name that is empty or climbs out.
fn video_path(name: &str) -> Option<String> {
    let n = name.trim().trim_matches('"').replace('\\', "/");
    if n.is_empty() || n.starts_with('/') || n.contains(':') || n.split('/').any(|p| p == "..") {
        return None;
    }
    Some(if n.to_ascii_lowercase().starts_with("video/") { n } else { format!("Video/{n}") })
}

/// What Morrowind.ini says of the videos: the three names (`[Movies]`, `None` when not set) and
/// whether `[PreLoad]` names a first cell, without which the game plays no intro.
fn video_ini(text: &str) -> serde_json::Value {
    let mut section = String::new();
    let (mut company, mut logo, mut new_game, mut preload) = (None, None, None, false);
    for line in text.lines() {
        let line = line.trim();
        if line.starts_with('[') && line.ends_with(']') {
            section = line[1..line.len() - 1].to_ascii_lowercase();
            continue;
        }
        let Some((key, value)) = line.split_once('=') else { continue };
        let (key, value) = (key.trim().to_ascii_lowercase(), value.trim());
        if value.is_empty() {
            continue;
        }
        match (section.as_str(), key.as_str()) {
            ("movies", "company logo") => company = Some(value.to_string()),
            ("movies", "morrowind logo") => logo = Some(value.to_string()),
            ("movies", "new game") => new_game = Some(value.to_string()),
            // The game's format is `Cell %d`; `Cell0` is taken too.
            ("preload", "cell 0") | ("preload", "cell0") => preload = true,
            _ => {}
        }
    }
    serde_json::json!({"companyLogo": company, "morrowindLogo": logo, "newGame": new_game, "preload": preload})
}

/// Morrowind.ini beside one of the data folders (the game's own `Data Files` is the lowest
/// root of a setup, so they are asked from the bottom up).
fn video_ini_of(vfs: &Vfs) -> Option<String> {
    vfs.roots.iter().rev().find_map(|r| {
        let bytes = std::fs::read(r.dir.parent()?.join("Morrowind.ini")).ok()?;
        // The names are read as bytes of Windows-1252; only ASCII keys matter here.
        Some(bytes.iter().map(|b| *b as char).collect())
    })
}

/// The install's videos: `{videos: [name...], ini: {companyLogo, morrowindLogo, newGame,
/// preload} | null}`, `ini` null when no Morrowind.ini is beside a data folder.
#[tauri::command(async)]
pub(super) fn video_list(state: State) -> Result<String, String> {
    let v = vfs_of(&state)?;
    let videos: Vec<String> = v.list("video/", &[".bik"]).into_iter().map(|p| p.get(6..).unwrap_or_default().to_string()).collect();
    let ini = video_ini_of(&v).map(|t| video_ini(&t));
    Ok(serde_json::json!({"videos": videos, "ini": ini}).to_string())
}

/// Takes a file's bytes as the open video; answers its number and facts.
fn video_keep(bytes: Vec<u8>) -> Result<serde_json::Value, String> {
    let bink = wg_bink::Bink::open(bytes).map_err(|e| e.to_string())?;
    let h = bink.header();
    let (rate, channels) = h.audio.first().map(|a| (a.sample_rate, a.channels)).unwrap_or((0, 0));
    let id = VIDEO_NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let facts = serde_json::json!({"id": id, "width": bink.width(), "height": bink.height(), "fps": bink.fps(), "frames": bink.frame_count(), "rate": rate, "channels": channels});
    *VIDEO.lock().unwrap_or_else(|p| p.into_inner()) = Some((id, std::sync::Arc::new(Mutex::new(bink))));
    Ok(facts)
}

/// Opens a video of the data folders: `{id, width, height, fps, frames, rate, channels}`
/// (`rate` 0: no sound).
#[tauri::command(async)]
pub(super) fn video_open(name: String, state: State) -> Result<String, String> {
    let v = vfs_of(&state)?;
    let path = video_path(&name).ok_or_else(|| viewcore::msg!("eng.not_in_load_order", path = name))?;
    let loc = v.resolve(&path).ok_or_else(|| viewcore::msg!("eng.not_in_load_order", path = path))?;
    let bytes = v.load(&loc).ok_or_else(|| viewcore::msg!("eng.could_not_read", path = path))?;
    video_keep(bytes).map(|f| f.to_string()).map_err(|e| format!("{path}: {e}"))
}

/// The next `count` frames of the open video, packed: `WGVF`, then little-endian `u32`s
/// (frames here, the first one's number, 1 when the video has ended, audio samples), the first
/// audio track's samples (`f32`, interleaved), and each frame's `width * height * 4` RGBA.
fn video_batch(id: u32, count: u32) -> Result<Vec<u8>, String> {
    let bink = VIDEO.lock().unwrap_or_else(|p| p.into_inner()).as_ref().filter(|o| o.0 == id).map(|o| o.1.clone());
    let bink = bink.ok_or("that video is not open")?;
    let mut bink = bink.lock().unwrap_or_else(|p| p.into_inner());
    let first = bink.position() as u32;
    let mut frames = 0u32;
    let mut audio: Vec<f32> = Vec::new();
    let mut pictures: Vec<Vec<u8>> = Vec::new();
    while frames < count.clamp(1, MOST_FRAMES) {
        let Some(frame) = bink.next_frame() else { break };
        let frame = frame.map_err(|e| e.to_string())?;
        if let Some(track) = frame.audio.first() {
            audio.extend_from_slice(track);
        }
        pictures.push(frame.rgba);
        frames += 1;
    }
    let ended = u32::from(bink.position() >= bink.frame_count() as usize);
    let mut out = Vec::with_capacity(20 + audio.len() * 4 + pictures.iter().map(Vec::len).sum::<usize>());
    out.extend_from_slice(b"WGVF");
    for n in [frames, first, ended, audio.len() as u32] {
        out.extend_from_slice(&n.to_le_bytes());
    }
    for s in &audio {
        out.extend_from_slice(&s.to_le_bytes());
    }
    for p in &pictures {
        out.extend_from_slice(p);
    }
    Ok(out)
}

#[tauri::command(async)]
pub(super) fn video_frames(id: u32, count: u32) -> Result<tauri::ipc::Response, String> {
    video_batch(id, count).map(tauri::ipc::Response::new)
}

/// Lets the video go, when it is still the open one.
#[tauri::command(async)]
pub(super) fn video_close(id: u32) -> Result<(), String> {
    let mut open = VIDEO.lock().unwrap_or_else(|p| p.into_inner());
    if open.as_ref().is_some_and(|o| o.0 == id) {
        *open = None;
    }
    Ok(())
}

/* ---- the load screens' pictures (cs-ghidra/r50_play_research.md 2.1) ------------------------

   `LoadScreenManager::initLoadScreens` lists `Data Files\Splash\*.tga` with FindFirstFile: the loose
   files in that folder only, no archive and no folder under it. Over the data folders a later
   folder's file wins by name, as the overlay reads it. The page picks one at random (95_wg_play_splash.js). */

/// The loose `.tga` names directly in `Splash`, sorted (an empty folder: none).
fn splash_names(v: &Vfs) -> Vec<String> {
    let mut names: Vec<String> = v
        .list("splash/", &[".tga"])
        .into_iter()
        .filter(|p| p.get(7..).is_some_and(|n| !n.is_empty() && !n.contains('/')) && v.resolve_disk(p).is_some())
        .map(|p| p.get(7..).unwrap_or_default().to_string())
        .collect();
    names.sort_by_key(|n| n.to_ascii_lowercase());
    names
}

/// The install's load screen pictures: `{splash: [name...]}`, each under `Splash`.
#[tauri::command(async)]
pub(super) fn splash_list(state: State) -> Result<String, String> {
    let v = vfs_of(&state)?;
    Ok(serde_json::json!({"splash": splash_names(&v)}).to_string())
}

#[cfg(test)]
mod video_tests {
    use super::*;

    /// Bits as Bink reads them, lowest first.
    #[derive(Default)]
    struct Bits {
        bytes: Vec<u8>,
        used: usize,
    }
    impl Bits {
        fn put(&mut self, value: u32, n: u32) {
            for i in 0..n {
                if self.used % 8 == 0 {
                    self.bytes.push(0);
                }
                let at = self.used / 8;
                self.bytes[at] |= (((value >> i) & 1) as u8) << (self.used % 8);
                self.used += 1;
            }
        }
        /// One plane of fill blocks (block type 6) in the given colors.
        fn plane(&mut self, colors: &[u8]) {
            for _ in 0..23 {
                self.put(0, 4); // every tree: shape 0
            }
            self.put(colors.len() as u32, 10);
            self.put(1, 1);
            self.put(6, 4);
            self.put(0, 10);
            self.put(colors.len() as u32, 10);
            self.put(0, 1);
            for &c in colors {
                self.put(u32::from(c >> 4), 4);
                self.put(u32::from(c & 15), 4);
            }
            for _ in 0..6 {
                self.put(0, 10);
            }
            while self.used % 32 != 0 {
                self.put(0, 1);
            }
        }
    }

    /// A 16 x 16 file of `frames` flat gray frames, no sound.
    fn synth(frames: u32) -> Vec<u8> {
        let mut b = Bits::default();
        b.put(0, 32);
        b.plane(&[128; 4]);
        b.plane(&[128]);
        b.plane(&[128]);
        b.put(0, 32);
        b.put(0, 32);
        let payload = b.bytes;
        let mut d = Vec::from(*b"BIKi");
        for n in [0, frames, payload.len() as u32, frames, 16, 16, 30, 1, 0, 0] {
            d.extend_from_slice(&u32::to_le_bytes(n));
        }
        let index_end = d.len() + 4 * (frames as usize + 1);
        for i in 0..=frames as usize {
            let off = (index_end + i * payload.len()) as u32;
            d.extend_from_slice(&(off | u32::from(i == 0)).to_le_bytes());
        }
        for _ in 0..frames {
            d.extend_from_slice(&payload);
        }
        d
    }

    fn word(b: &[u8], at: usize) -> u32 {
        u32::from_le_bytes([b[at], b[at + 1], b[at + 2], b[at + 3]])
    }

    #[test]
    fn frames_come_in_batches_until_the_end() {
        let facts = video_keep(synth(3)).unwrap();
        let id = facts["id"].as_u64().unwrap() as u32;
        assert_eq!((facts["width"].as_u64(), facts["frames"].as_u64(), facts["rate"].as_u64()), (Some(16), Some(3), Some(0)));
        assert!((facts["fps"].as_f64().unwrap() - 30.0).abs() < 1e-9);
        let a = video_batch(id, 2).unwrap();
        assert_eq!(&a[..4], b"WGVF");
        assert_eq!([word(&a, 4), word(&a, 8), word(&a, 12), word(&a, 16)], [2, 0, 0, 0]);
        assert_eq!(a.len(), 20 + 2 * 16 * 16 * 4);
        assert_eq!(a[20 + 3], 255, "opaque");
        let b = video_batch(id, 8).unwrap();
        assert_eq!([word(&b, 4), word(&b, 8), word(&b, 12)], [1, 2, 1]);
        assert!(video_batch(id + 1000, 1).is_err());
        assert!(video_keep(vec![0; 64]).is_err());
        video_close(id).unwrap();
        assert!(video_batch(id, 1).is_err());
    }

    #[test]
    fn names_stay_in_the_video_folder() {
        assert_eq!(video_path("mw_end.bik").as_deref(), Some("Video/mw_end.bik"));
        assert_eq!(video_path("Video\\bethesda logo.bik").as_deref(), Some("Video/bethesda logo.bik"));
        for bad in ["", "../x.bik", "a/../../x.bik", "/etc/x", "C:\\x.bik"] {
            assert_eq!(video_path(bad), None, "{bad}");
        }
    }

    #[test]
    fn the_ini_names_the_videos_and_the_intro_condition() {
        let v = video_ini("[Movies]\r\nCompany Logo=bethesda logo.bik\r\nNew Game=mw_intro.bik\r\n[PreLoad]\r\nCell 0=Imperial Prison Ship\r\n");
        assert_eq!(v["companyLogo"], "bethesda logo.bik");
        assert_eq!(v["newGame"], "mw_intro.bik");
        assert!(v["morrowindLogo"].is_null());
        assert_eq!(v["preload"], true);
        assert_eq!(video_ini("[PreLoad]\nCell 0=\n[Other]\nCell0=x\n")["preload"], false);
    }

    #[test]
    fn the_splash_pictures_are_the_loose_tgas_in_splash() {
        let base = std::env::temp_dir().join(format!("wg_splash_{}", std::process::id()));
        let (low, high) = (base.join("low"), base.join("high"));
        for (dir, files) in [(&low, &["Splash/a.tga", "Splash/B.TGA", "Splash/sub/c.tga", "Splash/d.dds"][..]), (&high, &["splash/b.tga", "Splash/e.tga", "Textures/f.tga"][..])] {
            for f in files {
                let p = dir.join(f);
                std::fs::create_dir_all(p.parent().unwrap()).unwrap();
                std::fs::write(p, b"x").unwrap();
            }
        }
        let v = Vfs::with_roots(&[("high".into(), high.clone()), ("low".into(), low.clone())]);
        let names = splash_names(&v);
        let _ = std::fs::remove_dir_all(&base);
        // `b` once, as the later folder spells it; nothing under a folder in Splash, no other kind of file.
        assert_eq!(names, ["a.tga", "b.tga", "e.tga"]);
        assert!(splash_names(&Vfs::with_roots(&[])).is_empty(), "an empty folder: none");
    }

    /// With `WG_BINK_SAMPLE=<a .bik>`: the whole file through the command's batches.
    #[test]
    fn a_real_file_comes_through_whole() {
        let Some(path) = std::env::var_os("WG_BINK_SAMPLE") else { return };
        let facts = video_keep(std::fs::read(path).unwrap()).unwrap();
        let (id, frames) = (facts["id"].as_u64().unwrap() as u32, facts["frames"].as_u64().unwrap() as u32);
        let size = facts["width"].as_u64().unwrap() * facts["height"].as_u64().unwrap() * 4;
        let started = std::time::Instant::now();
        let (mut seen, mut samples) = (0, 0);
        loop {
            let b = video_batch(id, 8).unwrap();
            seen += word(&b, 4);
            samples += u64::from(word(&b, 16));
            assert_eq!(b.len() as u64, 20 + u64::from(word(&b, 16)) * 4 + u64::from(word(&b, 4)) * size);
            if word(&b, 12) == 1 {
                break;
            }
        }
        assert_eq!(seen, frames);
        eprintln!("{seen} frames, {samples} samples in {:?}; {facts}", started.elapsed());
    }
}
