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
        _ => {
            eprintln!("usage: wg-bink info <file.bik>");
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
