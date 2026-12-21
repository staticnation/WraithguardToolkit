//! `wg-bink info <file.bik>`: prints the header, the audio tracks and the frame index
//! summary of a Bink file.

use std::process::ExitCode;

use wg_bink::Bink;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        Some("info") if args.len() == 2 => match info(&args[1]) {
            Ok(()) => ExitCode::SUCCESS,
            Err(e) => {
                eprintln!("{e}");
                ExitCode::FAILURE
            }
        },
        Some("decode") if args.len() >= 2 => match decode(&args[1..]) {
            Ok(()) => ExitCode::SUCCESS,
            Err(e) => {
                eprintln!("{e}");
                ExitCode::FAILURE
            }
        },
        _ => {
            eprintln!("usage: wg-bink info <file.bik>");
            eprintln!("       wg-bink decode <file.bik> [--frames N] [--png DIR[:EVERY]] [--yuv FILE] [--wav FILE] [--f32 FILE]");
            ExitCode::from(2)
        }
    }
}

fn info(path: &str) -> Result<(), String> {
    let bytes = std::fs::read(path).map_err(|e| format!("{path}: {e}"))?;
    let size = bytes.len();
    let bink = Bink::open(bytes).map_err(|e| format!("{path}: {e}"))?;
    let h = bink.header();
    println!("file:        {path} ({size} bytes)");
    println!("signature:   BIK{}", h.revision as char);
    println!("picture:     {} x {}", h.width, h.height);
    println!(
        "frames:      {} at {}/{} = {:.3} fps ({:.2} s)",
        h.frame_count,
        h.fps_num,
        h.fps_den,
        bink.fps(),
        h.frame_count as f64 / bink.fps()
    );
    println!(
        "video flags: {:#x} (alpha: {}, grayscale: {})",
        h.video_flags, h.alpha, h.grayscale
    );
    println!("largest frame: {} bytes", h.largest_frame);
    for (i, t) in h.audio.iter().enumerate() {
        println!(
            "audio {i}:     id {} {} Hz, {} ch, {} (flags {:#06x}, max block {})",
            t.id,
            t.sample_rate,
            t.channels,
            if t.dct { "DCT" } else { "RDFT" },
            t.flags,
            t.max_block
        );
    }
    let keys = bink.index().iter().filter(|e| e.keyframe).count();
    let biggest = bink.index().iter().map(|e| e.size).max().unwrap_or(0);
    println!("keyframes:   {keys}; biggest packet in the index {biggest} bytes");
    Ok(())
}

/// Decodes every frame (or the first N) and prints the timing; `--png DIR[:EVERY]` also
/// writes every EVERY-th frame (default 60) as a PNG, `--yuv FILE` writes the raw planes
/// of each frame (to compare against another decoder), `--wav FILE` writes the first audio
/// track as a 16-bit WAV and `--f32 FILE` as raw little-endian floats.
fn decode(args: &[String]) -> Result<(), String> {
    let path = &args[0];
    let mut limit = usize::MAX;
    let mut png: Option<(String, usize)> = None;
    let mut yuv: Option<std::fs::File> = None;
    let (mut wav, mut raw): (Option<String>, Option<String>) = (None, None);
    let mut i = 1;
    while i < args.len() {
        match args[i].as_str() {
            "--wav" => {
                wav = Some(args.get(i + 1).ok_or("--wav FILE")?.clone());
                i += 2;
            }
            "--f32" => {
                raw = Some(args.get(i + 1).ok_or("--f32 FILE")?.clone());
                i += 2;
            }
            "--frames" => {
                limit = args.get(i + 1).and_then(|s| s.parse().ok()).ok_or("--frames N")?;
                i += 2;
            }
            "--png" => {
                let v = args.get(i + 1).ok_or("--png DIR[:EVERY]")?;
                png = Some(match v.rsplit_once(':') {
                    Some((d, n)) if n.parse::<usize>().is_ok() => (d.to_string(), n.parse().unwrap_or(60)),
                    _ => (v.clone(), 60),
                });
                i += 2;
            }
            "--yuv" => {
                let v = args.get(i + 1).ok_or("--yuv FILE")?;
                yuv = Some(std::fs::File::create(v).map_err(|e| format!("{v}: {e}"))?);
                i += 2;
            }
            other => return Err(format!("unknown option {other}")),
        }
    }
    let bytes = std::fs::read(path).map_err(|e| format!("{path}: {e}"))?;
    let mut bink = Bink::open(bytes).map_err(|e| format!("{path}: {e}"))?;
    if let Some((dir, _)) = &png {
        std::fs::create_dir_all(dir).map_err(|e| format!("{dir}: {e}"))?;
    }
    let mut pcm: Vec<f32> = Vec::new();
    let started = std::time::Instant::now();
    let (mut ok, mut failed) = (0usize, 0usize);
    while ok + failed < limit {
        let Some(r) = bink.next_frame() else { break };
        match r {
            Ok(f) => {
                if let Some(a) = f.audio.first() {
                    pcm.extend_from_slice(a);
                }
                if let Some((dir, every)) = &png {
                    if (f.index as usize) % every < 1 {
                        if let Some(p) = wg_bink::png::encode_rgba(f.width, f.height, &f.rgba) {
                            let name = format!("{dir}/frame_{:05}.png", f.index);
                            std::fs::write(&name, p).map_err(|e| format!("{name}: {e}"))?;
                        }
                    }
                }
                if let Some(out) = yuv.as_mut() {
                    use std::io::Write;
                    for (_, _, plane) in bink.last_planes() {
                        out.write_all(&plane).map_err(|e| e.to_string())?;
                    }
                }
                ok += 1;
            }
            Err(e) => {
                if failed < 5 {
                    eprintln!("frame {}: {e}", bink.position() - 1);
                }
                failed += 1;
            }
        }
    }
    let secs = started.elapsed().as_secs_f64();
    println!(
        "decoded {ok} frames ({failed} failed) in {secs:.2} s = {:.1} frames/s",
        ok as f64 / secs.max(1e-9)
    );
    if let Some(track) = bink.header().audio.first() {
        println!(
            "audio: {} samples per channel, {} Hz, {} channel(s), {:.2} s",
            pcm.len() / track.channels as usize,
            track.sample_rate,
            track.channels,
            pcm.len() as f64 / (track.channels as f64 * track.sample_rate as f64)
        );
        if let Some(p) = &raw {
            let b: Vec<u8> = pcm.iter().flat_map(|v| v.to_le_bytes()).collect();
            std::fs::write(p, b).map_err(|e| format!("{p}: {e}"))?;
        }
        if let Some(p) = &wav {
            let data: Vec<u8> = wg_bink::audio::to_i16(&pcm)
                .iter()
                .flat_map(|v| v.to_le_bytes())
                .collect();
            let (ch, rate) = (track.channels as u32, track.sample_rate);
            let mut w = Vec::with_capacity(44 + data.len());
            w.extend_from_slice(b"RIFF");
            w.extend_from_slice(&(36 + data.len() as u32).to_le_bytes());
            w.extend_from_slice(b"WAVEfmt ");
            w.extend_from_slice(&16u32.to_le_bytes());
            w.extend_from_slice(&1u16.to_le_bytes());
            w.extend_from_slice(&(ch as u16).to_le_bytes());
            w.extend_from_slice(&rate.to_le_bytes());
            w.extend_from_slice(&(rate * ch * 2).to_le_bytes());
            w.extend_from_slice(&((ch * 2) as u16).to_le_bytes());
            w.extend_from_slice(&16u16.to_le_bytes());
            w.extend_from_slice(b"data");
            w.extend_from_slice(&(data.len() as u32).to_le_bytes());
            w.extend_from_slice(&data);
            std::fs::write(p, w).map_err(|e| format!("{p}: {e}"))?;
        }
    }
    Ok(())
}
