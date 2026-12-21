//! Real-file checks, gated on `WG_BINK_SAMPLE=<path to a .bik>`. Without the variable the
//! tests pass at once, so the repo's tests need no game files.

use wg_bink::Bink;

fn sample() -> Option<Vec<u8>> {
    let path = std::env::var_os("WG_BINK_SAMPLE")?;
    Some(std::fs::read(path).expect("WG_BINK_SAMPLE must name a readable file"))
}

#[test]
fn every_packet_of_a_real_file_splits() {
    let Some(bytes) = sample() else { return };
    let bink = Bink::open(bytes).expect("opens");
    assert!(bink.width() > 0 && bink.height() > 0);
    for n in 0..bink.frame_count() as usize {
        let p = bink.packet(n).expect("packet splits");
        assert_eq!(p.audio.len(), bink.header().audio.len());
    }
}

#[test]
fn the_first_frames_of_a_real_file_decode() {
    let Some(bytes) = sample() else { return };
    let mut bink = Bink::open(bytes).expect("opens");
    let (w, h) = (bink.width() as usize, bink.height() as usize);
    let mut seen = 0;
    while seen < 120 {
        let Some(frame) = bink.next_frame() else { break };
        let frame = frame.expect("frame decodes");
        assert_eq!(frame.rgba.len(), w * h * 4);
        seen += 1;
    }
    assert!(seen > 0);
}

#[test]
fn damaged_copies_of_a_real_file_are_errors_not_panics() {
    let Some(bytes) = sample() else { return };
    let mut seed = 99u32;
    let mut next = || {
        seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        seed >> 8
    };
    // Truncations of the file.
    for cut in [10usize, 44, 200, 5_000, bytes.len() / 3, bytes.len() / 2] {
        if let Ok(mut b) = Bink::open(bytes[..cut.min(bytes.len())].to_vec()) {
            while let Some(r) = b.next_frame() {
                let _ = r;
            }
        }
    }
    // Garbled bytes inside the first frames.
    for _ in 0..20 {
        let mut copy = bytes.clone();
        for _ in 0..40 {
            let at = 4_000 + (next() as usize) % 60_000.min(copy.len() - 4_000);
            copy[at] ^= (next() & 0xFF) as u8;
        }
        if let Ok(mut b) = Bink::open(copy) {
            for _ in 0..30 {
                match b.next_frame() {
                    Some(r) => {
                        let _ = r;
                    }
                    None => break,
                }
            }
        }
    }
}

#[test]
fn the_audio_of_a_real_file_decodes_to_sane_samples() {
    let Some(bytes) = sample() else { return };
    let mut bink = Bink::open(bytes).expect("opens");
    let tracks = bink.header().audio.clone();
    let mut totals = vec![0usize; tracks.len()];
    let mut peak = 0f32;
    while let Some(frame) = bink.next_frame() {
        let frame = frame.expect("frame decodes");
        assert_eq!(frame.audio.len(), tracks.len());
        for (t, a) in frame.audio.iter().enumerate() {
            assert!(a.iter().all(|v| v.is_finite()));
            assert_eq!(a.len() % tracks[t].channels as usize, 0);
            totals[t] += a.len();
            peak = a.iter().fold(peak, |m, v| m.max(v.abs()));
        }
    }
    for (t, total) in totals.iter().enumerate() {
        // at least a quarter second of sound per track, and not wildly out of range
        assert!(*total >= tracks[t].sample_rate as usize * tracks[t].channels as usize / 4);
    }
    if !tracks.is_empty() {
        assert!(peak > 0.0 && peak < 16.0, "peak {peak}");
    }
}
