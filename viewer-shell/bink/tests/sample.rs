//! A real-file check, gated on `WG_BINK_SAMPLE=<path to a .bik>`. Without the variable
//! the test passes at once, so the repo's tests need no game files.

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
