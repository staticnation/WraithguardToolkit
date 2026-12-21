//! The audio decoder. A track is a stream of blocks, each a transform of `frame_len`
//! coefficients per channel with its last `frame_len / 16` samples cross-faded into the
//! start of the next block. Two transforms exist: an inverse real DFT (stereo is then
//! coded as one interleaved stream of twice the length) and an inverse DCT (each channel
//! has its own transform).

use crate::bits::BitReader;
use crate::container::AudioTrack;
use crate::error::{BinkError, Result};

/// Where each band starts, as a frequency in Hz (the DLL's table at 0x3006460c); the
/// first band starts at coefficient 2 and the last ends at `frame_len`.
const CRITICAL_FREQS: [u32; 24] = [
    100, 200, 300, 400, 510, 630, 770, 920, 1080, 1270, 1480, 1720, 2000, 2320, 2700, 3150, 3700,
    4400, 5300, 6400, 7700, 9500, 12000, 15500,
];

/// What a run-length code in the coefficient data stands for, in groups of 8
/// coefficients (the DLL's table at 0x300645f8).
const RUN_GROUPS: [usize; 16] = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 32, 64];

/// The largest block count one packet may claim (the first packet of a file holds a
/// second or so of blocks).
const MAX_BLOCKS_PER_PACKET: usize = 4096;

/// A radix-2 complex FFT of a fixed power-of-two size, computing
/// `X[n] = sum_k z[k] * exp(+2*pi*i*n*k/size)` (no scaling).
struct Fft {
    size: usize,
    cos: Vec<f64>,
    sin: Vec<f64>,
    rev: Vec<u32>,
}

impl Fft {
    fn new(size: usize) -> Fft {
        let bits = size.trailing_zeros();
        let rev = (0..size as u32)
            .map(|i| if bits == 0 { 0 } else { i.reverse_bits() >> (32 - bits) })
            .collect();
        let half = size / 2;
        let (mut cos, mut sin) = (Vec::with_capacity(half), Vec::with_capacity(half));
        for i in 0..half {
            let a = 2.0 * std::f64::consts::PI * i as f64 / size as f64;
            cos.push(a.cos());
            sin.push(a.sin());
        }
        Fft {
            size,
            cos,
            sin,
            rev,
        }
    }

    fn run(&self, re: &mut [f64], im: &mut [f64]) {
        let n = self.size;
        for (i, &r) in self.rev.iter().enumerate().take(n) {
            let j = r as usize;
            if j > i {
                re.swap(i, j);
                im.swap(i, j);
            }
        }
        let mut len = 2;
        while len <= n {
            let step = n / len;
            for start in (0..n).step_by(len) {
                for k in 0..len / 2 {
                    let (wr, wi) = (self.cos[k * step], self.sin[k * step]);
                    let (a, b) = (start + k, start + k + len / 2);
                    let tr = re[b] * wr - im[b] * wi;
                    let ti = re[b] * wi + im[b] * wr;
                    re[b] = re[a] - tr;
                    im[b] = im[a] - ti;
                    re[a] += tr;
                    im[a] += ti;
                }
            }
            len *= 2;
        }
    }
}

/// The inverse transforms: both give `frame_len` samples from `frame_len` coefficients.
struct Transforms {
    n: usize,
    dct_fft: Fft,
    rdft_fft: Fft,
}

impl Transforms {
    fn new(n: usize) -> Transforms {
        Transforms {
            n,
            dct_fft: Fft::new(2 * n),
            rdft_fft: Fft::new(n),
        }
    }

    /// `y[n] = sum_k c[k] * cos(pi * (2n + 1) * k / (2N))` with the DC coefficient taken
    /// at weight 1.
    fn dct(&self, c: &[f64], out: &mut [f64]) {
        let n = self.n;
        let mut re = vec![0.0; 2 * n];
        let mut im = vec![0.0; 2 * n];
        for k in 0..n {
            let a = std::f64::consts::PI * k as f64 / (2 * n) as f64;
            re[k] = c[k] * a.cos();
            im[k] = c[k] * a.sin();
        }
        self.dct_fft.run(&mut re, &mut im);
        out[..n].copy_from_slice(&re[..n]);
    }

    /// The inverse real DFT of the packed spectrum: `c[0]` is the DC term, `c[1]` the
    /// Nyquist term, then (real, imaginary) pairs for bins 1 to N/2 - 1:
    /// `y[n] = (c0 + (-1)^n c1) / 2 + sum_k (re_k cos(2 pi k n / N) + im_k sin(2 pi k n / N))`.
    fn rdft(&self, c: &[f64], out: &mut [f64]) {
        let n = self.n;
        let mut re = vec![0.0; n];
        let mut im = vec![0.0; n];
        re[0] = 0.5 * c[0];
        re[n / 2] = 0.5 * c[1];
        for k in 1..n / 2 {
            re[k] = c[2 * k];
            im[k] = -c[2 * k + 1];
        }
        self.rdft_fft.run(&mut re, &mut im);
        out[..n].copy_from_slice(&re[..n]);
    }
}

/// Decoder state for one audio track.
pub struct AudioDecoder {
    dct: bool,
    /// Channels in the output.
    channels: usize,
    /// Channels coded as separate transforms (the real DFT codes stereo as one).
    coded: usize,
    n: usize,
    overlap: usize,
    bands: Vec<usize>,
    root: f64,
    tr: Transforms,
    /// The tail of the last block of each coded channel, to be cross-faded in.
    previous: Vec<Vec<f64>>,
    first: bool,
}

impl AudioDecoder {
    pub fn new(track: &AudioTrack) -> Result<AudioDecoder> {
        let channels = track.channels as usize;
        if channels == 0 || channels > 2 || track.sample_rate == 0 {
            return Err(BinkError::Unsupported("audio track layout".into()));
        }
        let rate = track.sample_rate;
        // The block size follows the rate: 512, 1024 or 2048 coefficients; the real DFT
        // codes both channels as one stream, so its block is twice as long for stereo.
        let mut bits = if rate < 22050 {
            9
        } else if rate < 44100 {
            10
        } else {
            11
        };
        let (coded, rate_coded) = if track.dct {
            (channels, rate)
        } else {
            bits += channels as u32 - 1;
            (1, rate * channels as u32)
        };
        let n = 1usize << bits;
        let overlap = n / 16;
        let half = rate_coded.div_ceil(2);
        let mut num_bands = 1;
        while num_bands < 25 && half > CRITICAL_FREQS[num_bands - 1] {
            num_bands += 1;
        }
        let mut bands = vec![2usize];
        for freq in CRITICAL_FREQS.iter().take(num_bands - 1) {
            bands.push((*freq as usize * n / half as usize) & !1);
        }
        bands.push(n);
        Ok(AudioDecoder {
            dct: track.dct,
            channels,
            coded,
            n,
            overlap,
            bands,
            root: 2.0 / ((n as f64).sqrt() * 32768.0),
            tr: Transforms::new(n),
            previous: vec![vec![0.0; overlap]; coded],
            first: true,
        })
    }

    /// Samples per channel that one block adds to the output.
    pub fn block_samples(&self) -> usize {
        (self.n - self.overlap) * self.coded / self.channels
    }

    /// Starts again with no history (after a seek).
    pub fn reset(&mut self) {
        self.first = true;
        for p in self.previous.iter_mut() {
            p.fill(0.0);
        }
    }

    /// Decodes one frame's audio block data (the packet's bytes after its length word:
    /// a word with the decoded size in bytes, then the blocks, each on a 32-bit boundary)
    /// and appends the samples, interleaved by channel, as floats around -1 to 1.
    pub fn decode_packet(&mut self, data: &[u8], out: &mut Vec<f32>) -> Result<()> {
        if data.len() < 4 {
            return if data.is_empty() {
                Ok(())
            } else {
                Err(BinkError::Truncated("audio block"))
            };
        }
        let bytes = u32::from_le_bytes([data[0], data[1], data[2], data[3]]) as usize;
        let per_block = 2 * (self.n - self.overlap) * self.coded;
        let blocks = bytes.div_ceil(per_block);
        // Each block takes at least a few dozen bits; a larger claim is a damaged word.
        if blocks > MAX_BLOCKS_PER_PACKET || blocks > data.len() * 8 / 64 + 1 {
            return Err(BinkError::Corrupt("audio block count"));
        }
        let mut br = BitReader::new(&data[4..]);
        for b in 0..blocks {
            if b > 0 {
                br.align32()?;
            }
            self.decode_block(&mut br, out)?;
        }
        Ok(())
    }

    fn decode_block(&mut self, br: &mut BitReader, out: &mut Vec<f32>) -> Result<()> {
        if self.dct {
            br.skip(2)?;
        }
        let n = self.n;
        let mut decoded: Vec<Vec<f64>> = Vec::with_capacity(self.coded);
        for _ in 0..self.coded {
            let mut c = vec![0.0f64; n];
            c[0] = read_float(br)? * self.root;
            c[1] = read_float(br)? * self.root;
            let bands = self.bands.len() - 1;
            let mut quant = Vec::with_capacity(bands);
            for _ in 0..bands {
                let v = br.read(8)?.min(95);
                quant.push((v as f64 * 0.152_891_647_872_219_53).exp() * self.root);
            }
            let mut band = 0usize;
            let mut q = quant[0];
            let mut i = 2usize;
            while i < n {
                let j = if br.bit()? {
                    i + RUN_GROUPS[br.read(4)? as usize] * 8
                } else {
                    i + 8
                }
                .min(n);
                let width = br.read(4)?;
                if width == 0 {
                    // zeros: only the band bookkeeping advances
                    i = j;
                    while band < bands && self.bands[band] < i {
                        q = quant[band];
                        band += 1;
                    }
                } else {
                    while i < j {
                        if band < bands && self.bands[band] == i {
                            q = quant[band];
                            band += 1;
                        }
                        let v = br.read(width)?;
                        if v != 0 {
                            let m = q * v as f64;
                            c[i] = if br.bit()? { -m } else { m };
                        }
                        i += 1;
                    }
                }
            }
            let mut y = vec![0.0f64; n];
            if self.dct {
                self.tr.dct(&c, &mut y);
            } else {
                self.tr.rdft(&c, &mut y);
            }
            decoded.push(y);
        }

        // Cross-fade the start of each block with the saved tail of the one before it,
        // weighting by the sample's place among the interleaved samples, then emit all but
        // the last `overlap` samples.
        let count = self.overlap * self.coded;
        let keep = n - self.overlap;
        for (ch, y) in decoded.iter_mut().enumerate() {
            let tail: Vec<f64> = y[keep..].to_vec();
            if !self.first {
                let mut j = ch;
                for (v, old) in y.iter_mut().zip(self.previous[ch].iter()) {
                    *v = (old * (count - j) as f64 + *v * j as f64) / count as f64;
                    j += self.coded;
                }
            }
            self.previous[ch] = tail;
        }
        self.first = false;
        if self.dct {
            for i in 0..keep {
                for y in decoded.iter() {
                    out.push(y[i] as f32);
                }
            }
        } else {
            out.extend(decoded[0][..keep].iter().map(|&v| v as f32));
        }
        Ok(())
    }
}

/// A float as the stream stores it: a 5-bit power, a 23-bit mantissa and a sign bit; the
/// value is `mantissa * 2^(power - 23)`.
fn read_float(br: &mut BitReader) -> Result<f64> {
    let power = br.read(5)? as i32;
    let mantissa = br.read(23)? as f64;
    let v = mantissa * 2f64.powi(power - 23);
    Ok(if br.bit()? { -v } else { v })
}

/// Converts float samples to 16-bit with rounding and clipping.
pub fn to_i16(samples: &[f32]) -> Vec<i16> {
    samples
        .iter()
        .map(|&s| (s * 32768.0).round().clamp(-32768.0, 32767.0) as i16)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::huff::tests::BitWriter;

    fn track(dct: bool, channels: u8, rate: u32) -> AudioTrack {
        AudioTrack {
            sample_rate: rate,
            channels,
            dct,
            id: 0,
            max_block: 0,
            flags: 0,
        }
    }

    #[test]
    fn the_fft_matches_the_direct_sum() {
        let n = 16;
        let f = Fft::new(n);
        let mut re: Vec<f64> = (0..n).map(|i| (i as f64 * 0.7).sin() + 0.3 * i as f64).collect();
        let mut im: Vec<f64> = (0..n).map(|i| (i as f64 * 1.3).cos()).collect();
        let (r0, i0) = (re.clone(), im.clone());
        f.run(&mut re, &mut im);
        for k in 0..n {
            let (mut sr, mut si) = (0.0, 0.0);
            for j in 0..n {
                let a = 2.0 * std::f64::consts::PI * (j * k) as f64 / n as f64;
                sr += r0[j] * a.cos() - i0[j] * a.sin();
                si += r0[j] * a.sin() + i0[j] * a.cos();
            }
            assert!((re[k] - sr).abs() < 1e-9 && (im[k] - si).abs() < 1e-9);
        }
    }

    #[test]
    fn the_transforms_match_their_definitions() {
        let n = 64;
        let t = Transforms::new(n);
        let c: Vec<f64> = (0..n).map(|i| ((i * 7 + 3) % 11) as f64 - 5.0).collect();
        let mut y = vec![0.0; n];
        t.dct(&c, &mut y);
        for (m, got) in y.iter().enumerate() {
            let want: f64 = (0..n)
                .map(|k| {
                    c[k] * (std::f64::consts::PI * (2 * m + 1) as f64 * k as f64 / (2 * n) as f64)
                        .cos()
                })
                .sum();
            assert!((got - want).abs() < 1e-9, "dct {m}");
        }
        t.rdft(&c, &mut y);
        for (m, got) in y.iter().enumerate() {
            let mut want = 0.5 * c[0] + 0.5 * c[1] * if m % 2 == 0 { 1.0 } else { -1.0 };
            for k in 1..n / 2 {
                let a = 2.0 * std::f64::consts::PI * (k * m) as f64 / n as f64;
                want += c[2 * k] * a.cos() + c[2 * k + 1] * a.sin();
            }
            assert!((got - want).abs() < 1e-9, "rdft {m}");
        }
    }

    #[test]
    fn block_sizes_follow_the_rate_and_the_transform() {
        let d = AudioDecoder::new(&track(true, 2, 44100)).unwrap();
        assert_eq!((d.n, d.overlap, d.block_samples()), (2048, 128, 1920));
        let r = AudioDecoder::new(&track(false, 2, 44100)).unwrap();
        assert_eq!((r.n, r.overlap, r.block_samples()), (4096, 256, 1920));
        assert_eq!(AudioDecoder::new(&track(true, 1, 22050)).unwrap().n, 1024);
        assert_eq!(AudioDecoder::new(&track(true, 1, 11025)).unwrap().n, 512);
        assert!(AudioDecoder::new(&track(true, 3, 44100)).is_err());
        assert!(AudioDecoder::new(&track(true, 2, 0)).is_err());
    }

    /// A block holding only a DC value of 1.0: every coefficient after the two floats is
    /// sent as zeros in the longest runs.
    fn dc_block(w: &mut BitWriter, dct: bool, n: usize, bands: usize) {
        if dct {
            w.put(0, 2);
        }
        // 1.0 = mantissa 2^22 at power 1; then 0.0
        w.put(1, 5);
        w.put(1 << 22, 23);
        w.put(0, 1);
        w.put(0, 29);
        for _ in 0..bands {
            w.put(0, 8);
        }
        let mut i = 2;
        while i < n {
            w.put(1, 1); // run of groups
            w.put(15, 4); // 64 groups of 8 = 512
            w.put(0, 4); // width 0: zeros
            i += 512;
        }
    }

    #[test]
    fn a_dc_block_decodes_to_a_flat_signal_and_blocks_cross_fade_flat() {
        for dct in [true, false] {
            let mut d = AudioDecoder::new(&track(dct, 1, 22050)).unwrap();
            let n = d.n;
            let bands = d.bands.len() - 1;
            let mut w = BitWriter::default();
            w.put(2 * (n - n / 16) as u32 * 2, 32); // two blocks of 16-bit mono
            dc_block(&mut w, dct, n, bands);
            // pad to the next 32-bit boundary before the second block
            let mut bytes = w.bytes.clone();
            while bytes.len() % 4 != 0 {
                bytes.push(0);
            }
            let mut w2 = BitWriter::default();
            dc_block(&mut w2, dct, n, bands);
            bytes.extend(w2.finish());
            let mut out = Vec::new();
            d.decode_packet(&bytes, &mut out).unwrap();
            assert_eq!(out.len(), 2 * (n - n / 16));
            let root = 2.0 / ((n as f64).sqrt() * 32768.0);
            let want = if dct { root } else { 0.5 * root } as f32;
            for (i, v) in out.iter().enumerate() {
                assert!((v - want).abs() < 1e-9, "dct {dct} sample {i}: {v} vs {want}");
            }
        }
    }

    #[test]
    fn damaged_packets_are_errors_not_panics() {
        let mut seed = 7u32;
        let mut next = || {
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (seed >> 24) as u8
        };
        for round in 0..40usize {
            let len = 1 + round * 53;
            let mut data: Vec<u8> = (0..len).map(|_| next()).collect();
            if data.len() >= 4 && round % 2 == 0 {
                data[..4].copy_from_slice(&(7680u32).to_le_bytes());
            }
            for (dct, ch) in [(true, 2), (false, 2), (true, 1)] {
                let mut d = AudioDecoder::new(&track(dct, ch, 44100)).unwrap();
                let mut out = Vec::new();
                let _ = d.decode_packet(&data, &mut out);
            }
        }
        let mut d = AudioDecoder::new(&track(true, 2, 44100)).unwrap();
        let mut out = Vec::new();
        assert!(d.decode_packet(&[1, 2], &mut out).is_err());
        assert!(d.decode_packet(&[], &mut out).is_ok());
        assert!(d.decode_packet(&[0xFF, 0xFF, 0xFF, 0x7F, 0, 0, 0, 0], &mut out).is_err());
    }

    #[test]
    fn samples_convert_to_16_bit_with_clipping() {
        assert_eq!(to_i16(&[0.0, 0.5, -1.0, 2.0, -2.0]), vec![0, 16384, -32768, 32767, -32768]);
    }
}
