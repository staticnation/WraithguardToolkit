//! Converting the decoded planes to RGBA.

use crate::video::Plane;

/// BT.601 YCbCr to RGB for one sample. The stream's levels are studio swing (black is 16,
/// white 235, chroma centered on 128 with a range of 224), as the black borders of
/// Morrowind's videos show.
fn yuv(y: u8, u: u8, v: u8) -> [u8; 3] {
    let c = (y as i32 - 16).max(0) * 298;
    let d = u as i32 - 128;
    let e = v as i32 - 128;
    let r = (c + 409 * e + 128) >> 8;
    let g = (c - 100 * d - 208 * e + 128) >> 8;
    let b = (c + 516 * d + 128) >> 8;
    [r.clamp(0, 255) as u8, g.clamp(0, 255) as u8, b.clamp(0, 255) as u8]
}

/// Builds the RGBA picture (width * height * 4 bytes) from the planes: alpha (if
/// present), Y, U, V. Chroma is replicated over 2x2 pixels.
pub fn to_rgba(planes: &[Plane], has_alpha: bool, width: usize, height: usize) -> Vec<u8> {
    let mut out = vec![255u8; width * height * 4];
    let first = usize::from(has_alpha);
    let (Some(py), Some(pu), Some(pv)) = (planes.get(first), planes.get(first + 1), planes.get(first + 2))
    else {
        return out;
    };
    let pa = if has_alpha { planes.first() } else { None };
    for y in 0..height {
        for x in 0..width {
            let yy = py.data.get(y * py.stride + x).copied().unwrap_or(0);
            let ci = (y / 2) * pu.stride + x / 2;
            let u = pu.data.get(ci).copied().unwrap_or(128);
            let v = pv.data.get(ci).copied().unwrap_or(128);
            let [r, g, b] = yuv(yy, u, v);
            let o = (y * width + x) * 4;
            out[o] = r;
            out[o + 1] = g;
            out[o + 2] = b;
            if let Some(a) = pa {
                out[o + 3] = a.data.get(y * a.stride + x).copied().unwrap_or(255);
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gray_stays_gray_and_primaries_move() {
        assert_eq!(yuv(16, 128, 128), [0, 0, 0]);
        assert_eq!(yuv(235, 128, 128), [255, 255, 255]);
        let mid = yuv(126, 128, 128);
        assert!(mid[0] == mid[1] && mid[1] == mid[2] && (127..=130).contains(&mid[0]));
        let red = yuv(80, 100, 240);
        assert!(red[0] > red[1] && red[0] > red[2]);
    }
}
