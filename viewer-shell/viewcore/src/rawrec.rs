//! Wraithguard's raw plugin walker: records and their subrecords as byte slices, and the
//! cell header and reference run read straight off a CELL body. Kept from viewcore's own
//! reader when `esp` became Gardenfell's (whose raw layer is `gardenfell_tes3::tes3::raw`):
//! the inspector, the NPC assembly and the object index read records this way.

use crate::esp::{cstring, f32le, i32le, is_interior, u32le, Ambi, CellRef, DoorDest, RefLock, RefNum, Tag};

/// One record's header plus a borrow of its body.
pub struct Record<'a> {
    pub tag: Tag,
    pub flags: u32,
    pub body: &'a [u8],
}

/// Walks the top level of a plugin. `want` decides whether a record's body is
/// handed over; records it rejects are skipped without being read.
pub struct Records<'a> {
    buf: &'a [u8],
    pos: usize,
}

impl<'a> Records<'a> {
    pub fn new(buf: &'a [u8]) -> Self {
        Self { buf, pos: 0 }
    }

    pub fn next_filtered(&mut self, want: &dyn Fn(Tag) -> bool) -> Option<Record<'a>> {
        loop {
            if self.pos + 16 > self.buf.len() {
                return None;
            }
            let h = &self.buf[self.pos..self.pos + 16];
            let t: Tag = [h[0], h[1], h[2], h[3]];
            let size = u32le(h, 4) as usize;
            let flags = u32le(h, 12);
            let body_at = self.pos + 16;
            if body_at + size > self.buf.len() {
                return None; // truncated or corrupt: stop cleanly
            }
            self.pos = body_at + size;
            if want(t) {
                return Some(Record { tag: t, flags, body: &self.buf[body_at..body_at + size] });
            }
        }
    }
}

/// Iterates the subrecords of a record body.
pub struct Subs<'a> {
    buf: &'a [u8],
    pos: usize,
}

pub struct Sub<'a> {
    pub tag: Tag,
    pub data: &'a [u8],
}

impl<'a> Subs<'a> {
    #[inline]
    pub fn new(buf: &'a [u8]) -> Self {
        Self { buf, pos: 0 }
    }
}

impl<'a> Iterator for Subs<'a> {
    type Item = Sub<'a>;
    #[inline]
    fn next(&mut self) -> Option<Sub<'a>> {
        if self.pos + 8 > self.buf.len() {
            return None;
        }
        let h = &self.buf[self.pos..self.pos + 8];
        let t: Tag = [h[0], h[1], h[2], h[3]];
        let size = u32le(h, 4) as usize;
        let at = self.pos + 8;
        if at + size > self.buf.len() {
            return None;
        }
        self.pos = at + size;
        Some(Sub { tag: t, data: &self.buf[at..at + size] })
    }
}

/// Parses the reference run of a CELL body.
///
/// MVRF/CNDT precede the FRMR they describe, so a pending marker is carried
/// forward rather than applied to the reference that came before.
pub fn parse_refs(body: &[u8], plugin_idx: i32, masters: &[i32], out: &mut Vec<CellRef>) {
    let mut cur: Option<CellRef> = None;
    let mut pending_move: Option<Option<(i32, i32)>> = None;

    for s in Subs::new(body) {
        match &s.tag {
            b"MVRF" => {
                if let Some(c) = cur.take() {
                    out.push(c);
                }
                pending_move = Some(None);
            }
            b"CNDT" => {
                if let Some(slot) = pending_move.as_mut() {
                    if s.data.len() >= 8 {
                        *slot = Some((i32le(s.data, 0), i32le(s.data, 4)));
                    }
                }
            }
            b"FRMR" => {
                if let Some(c) = cur.take() {
                    out.push(c);
                }
                if s.data.len() >= 4 {
                    let raw = u32le(s.data, 0);
                    cur = Some(CellRef {
                        num: RefNum::resolve(raw, plugin_idx, masters),
                        moved_to: pending_move.take().flatten(),
                        ..Default::default()
                    });
                } else {
                    pending_move = None;
                }
            }
            b"NAME" => {
                if let Some(c) = cur.as_mut() {
                    c.id = cstring(s.data);
                }
            }
            b"XSCL" => {
                if let Some(c) = cur.as_mut() {
                    if s.data.len() >= 4 {
                        c.scale = game_scale(f32le(s.data, 0));
                    }
                }
            }
            b"DELE" => {
                if let Some(c) = cur.as_mut() {
                    c.deleted = true;
                }
            }
            // A save's disabled flag; the Construction Set cannot set it (cs-ghidra/archive/r41_cs.md 2, corrected).
            b"ZNAM" => {
                if let Some(c) = cur.as_mut() {
                    c.disabled = true;
                }
            }
            /* The door's teleport: 24 bytes like DATA, and once only kept apart from it.
               Round 17y keeps it - position and rotation at the far side - and the DNAM
               that follows names the interior it opens into; a door into the exterior has
               no DNAM. */
            b"DODT" => {
                if let Some(c) = cur.as_mut() {
                    if s.data.len() >= 24 {
                        c.door = Some(DoorDest {
                            pos: [f32le(s.data, 0), f32le(s.data, 4), f32le(s.data, 8)],
                            rot: [f32le(s.data, 12), f32le(s.data, 16), f32le(s.data, 20)],
                            cell: String::new(),
                        });
                    }
                }
            }
            b"DNAM" => {
                if let Some(c) = cur.as_mut() {
                    if let Some(d) = c.door.as_mut() {
                        d.cell = cstring(s.data);
                    }
                }
            }
            b"FLTV" => {
                if let Some(c) = cur.as_mut() {
                    if s.data.len() >= 4 {
                        c.lock.get_or_insert_with(Box::<RefLock>::default).level = i32le(s.data, 0);
                    }
                }
            }
            b"KNAM" => {
                if let Some(c) = cur.as_mut() {
                    c.lock.get_or_insert_with(Box::<RefLock>::default).key = cstring(s.data);
                }
            }
            b"TNAM" => {
                if let Some(c) = cur.as_mut() {
                    c.lock.get_or_insert_with(Box::<RefLock>::default).trap = cstring(s.data);
                }
            }
            // The stack size (cs-ghidra/archive/r74_todo_guesses.md 8.3: the tooltip names a stack of 2 or more with it).
            b"NAM9" => {
                if let Some(c) = cur.as_mut() {
                    if s.data.len() >= 4 {
                        c.count = i32le(s.data, 0);
                    }
                }
            }
            b"DATA" => {
                if let Some(c) = cur.as_mut() {
                    if s.data.len() >= 24 {
                        c.pos = [f32le(s.data, 0), f32le(s.data, 4), f32le(s.data, 8)];
                        c.rot = [f32le(s.data, 12), f32le(s.data, 16), f32le(s.data, 20)];
                    }
                }
            }
            _ => {}
        }
    }
    if let Some(c) = cur.take() {
        out.push(c);
    }
}

/// A reference's scale as Morrowind.exe keeps it (`cs-ghidra/archive/r44_cells.md` 2.1, `cs-ghidra/archive/r13.md` 1):
/// the XSCL float goes through the scale setter (0x4f0ea0), which prints it with `%.2f` and
/// reads it back (two decimals, a half rounded away from zero as the CRT prints it) and
/// clamps it to 0.5-2.0; the Construction Set's setter is the same code. A value that is not
/// a number prints as `1.#QNAN`, `1.#INF` or `-1.#IND` in that CRT and reads back as 1 or -1
/// (medium: the game's format call was read, not the CRT).
pub fn game_scale(xscl: f32) -> f32 {
    let two = if xscl.is_finite() {
        // Exact: an f32 has 24 significant bits, times 100 fits an f64's 53.
        ((f64::from(xscl) * 100.0).round() / 100.0) as f32
    } else if xscl.is_sign_negative() {
        -1.0
    } else {
        1.0
    };
    two.clamp(0.5, 2.0)
}

/// Reads the cell's own header fields, stopping at the first FRMR.
///
/// A CELL body repeats NAME and DATA for every reference it contains, so reading
/// past the first FRMR overwrites the cell's name and grid with the last
/// reference's.
pub struct CellHeader {
    pub name: String,
    pub flags: u32,
    pub grid: (i32, i32),
    pub region: String,
    pub has_data: bool,
    /// Water level, for an interior that has any. Exteriors have their sea at zero
    /// and never carry either spelling.
    ///
    /// Two spellings, one meaning. Morrowind.esm writes the level as an `INTV`
    /// integer — every one of its 1,134 interiors carries one and not a single
    /// `WHGT` — while the Tribunal-era Construction Set writes `WHGT` as a float
    /// and no `INTV`. Reading only `WHGT` put every vanilla room's water at zero:
    /// Addamasartus is `INTV -760`, so its pool became a flood to the ceiling.
    pub water: Option<f32>,
    /// Round 17y: an interior's own light — the `AMBI` subrecord: ambient colour, the
    /// colour of its "sunlight", fog colour and fog density. A room has no sky, so this
    /// is all the light it has; exteriors carry none.
    pub ambi: Option<Ambi>,
    pub refs_at: usize,
}

pub fn parse_cell_header(body: &[u8]) -> CellHeader {
    let mut h = CellHeader {
        name: String::new(),
        flags: 0,
        grid: (0, 0),
        region: String::new(),
        has_data: false,
        water: None,
        ambi: None,
        refs_at: body.len(),
    };
    /* Held aside rather than written straight into the header: a level can arrive
       before the `DATA` that says whether this is even an interior, and an exterior
       carrying one must not be read as a room with water. `WHGT` and `INTV` are one
       field to the game, the last read wins (`cs-ghidra/archive/r44_cells.md` 1.2). */
    let mut level: Option<f32> = None;
    let mut pos = 0usize;
    while pos + 8 <= body.len() {
        let t: Tag = [body[pos], body[pos + 1], body[pos + 2], body[pos + 3]];
        let size = u32le(body, pos + 4) as usize;
        let at = pos + 8;
        if at + size > body.len() {
            break;
        }
        if &t == b"FRMR" || &t == b"MVRF" {
            h.refs_at = pos;
            settle_water(&mut h, level);
            return h;
        }
        match &t {
            b"NAME" => h.name = cstring(&body[at..at + size]),
            b"RGNN" => h.region = cstring(&body[at..at + size]),
            b"WHGT" if size >= 4 => {
                level = Some(f32le(body, at));
            }
            b"INTV" if size >= 4 => {
                level = Some(i32le(body, at) as f32);
            }
            b"DATA" if size >= 12 => {
                h.flags = u32le(body, at);
                h.grid = (i32le(body, at + 4), i32le(body, at + 8));
                h.has_data = true;
            }
            // Four little-endian dwords: three RGBA colours (R in the low byte) and a float.
            b"AMBI" if size >= 16 => {
                let col = |o: usize| [body[at + o], body[at + o + 1], body[at + o + 2]];
                h.ambi = Some(Ambi {
                    ambient: col(0),
                    sunlight: col(4),
                    fog: col(8),
                    fog_density: f32le(body, at + 12),
                });
            }
            _ => {}
        }
        pos = at + size;
    }
    settle_water(&mut h, level);
    h
}

/// The level counts only for a plain interior: Morrowind.exe reads WHGT and INTV only for a
/// cell that is an interior and does not behave like an exterior (0x80); such a cell and an
/// exterior have their water at 0 (`cs-ghidra/archive/r44_cells.md` 1.2 and 3).
fn settle_water(h: &mut CellHeader, level: Option<f32>) {
    h.water = if is_interior(h.flags) && h.flags & 0x80 == 0 { level } else { None };
}

#[cfg(test)]
mod znam_tests {
    use super::*;

    /// The level of a plain interior only, the last of WHGT and INTV read winning.
    #[test]
    fn an_interiors_water_is_the_last_level_read_and_none_behaving_like_an_exterior() {
        let header = |flags: u32, levels: &[(&[u8; 4], [u8; 4])]| {
            let mut body = Vec::new();
            let mut sub = |tag: &[u8; 4], data: &[u8]| {
                body.extend_from_slice(tag);
                body.extend_from_slice(&(data.len() as u32).to_le_bytes());
                body.extend_from_slice(data);
            };
            sub(b"NAME", b"Room\0");
            let mut data = flags.to_le_bytes().to_vec();
            data.extend_from_slice(&[0; 8]);
            sub(b"DATA", &data);
            for (t, v) in levels {
                sub(t, v);
            }
            parse_cell_header(&body).water
        };
        let (w, i) = ((b"WHGT", (-12.5f32).to_le_bytes()), (b"INTV", (-760i32).to_le_bytes()));
        assert_eq!(header(1, &[w, i]), Some(-760.0));
        assert_eq!(header(1, &[i, w]), Some(-12.5));
        assert_eq!(header(1 | 0x80, &[w]), None);
        assert_eq!(header(0, &[i]), None);
    }

    /// XSCL as the game keeps it: two decimals, then clamped to 0.5-2.0 (`cs-ghidra/archive/r44_cells.md` 2.1).
    #[test]
    fn a_reference_scale_is_two_decimals_within_half_and_double() {
        let cases: [(f32, f32); 9] =
            [(1.0, 1.0), (1.234, 1.23), (1.235, 1.24), (1.005, 1.0), (0.125 + 1.0, 1.13), (0.3, 0.5), (0.494, 0.5), (2.004, 2.0), (7.5, 2.0)];
        for (raw, want) in cases {
            assert_eq!(game_scale(raw), want, "{raw}");
        }
        assert_eq!((game_scale(f32::NAN), game_scale(f32::INFINITY), game_scale(f32::NEG_INFINITY)), (1.0, 1.0, 0.5));
        let mut body = Vec::new();
        let mut sub = |tag: &[u8; 4], data: &[u8]| {
            body.extend_from_slice(tag);
            body.extend_from_slice(&(data.len() as u32).to_le_bytes());
            body.extend_from_slice(data);
        };
        sub(b"FRMR", &1u32.to_le_bytes());
        sub(b"NAME", b"rock\0");
        sub(b"XSCL", &3.0f32.to_le_bytes());
        sub(b"DATA", &[0; 24]);
        let mut out = Vec::new();
        parse_refs(&body, 0, &[], &mut out);
        assert_eq!(out[0].scale, 2.0);
    }

    /// A save's disabled flag (`ZNAM`, cs-ghidra/archive/r41_cs.md 2, corrected) marks only its own reference.
    #[test]
    fn a_znam_marks_its_reference_disabled() {
        let mut body = Vec::new();
        let mut sub = |tag: &[u8; 4], data: &[u8]| {
            body.extend_from_slice(tag);
            body.extend_from_slice(&(data.len() as u32).to_le_bytes());
            body.extend_from_slice(data);
        };
        sub(b"FRMR", &1u32.to_le_bytes());
        sub(b"NAME", b"lamp\0");
        sub(b"DATA", &[0; 24]);
        sub(b"FRMR", &2u32.to_le_bytes());
        sub(b"NAME", b"ghost\0");
        sub(b"ZNAM", &[0]);
        sub(b"DATA", &[0; 24]);
        let mut out = Vec::new();
        parse_refs(&body, 0, &[], &mut out);
        assert_eq!(out.iter().map(|r| (r.id.as_str(), r.disabled)).collect::<Vec<_>>(), vec![("lamp", false), ("ghost", true)]);
    }

    /// A reference's stack size (`NAM9`, cs-ghidra/archive/r74_todo_guesses.md 8.3), 1 with none.
    #[test]
    fn a_nam9_is_its_references_count() {
        let mut body = Vec::new();
        let mut sub = |tag: &[u8; 4], data: &[u8]| {
            body.extend_from_slice(tag);
            body.extend_from_slice(&(data.len() as u32).to_le_bytes());
            body.extend_from_slice(data);
        };
        sub(b"FRMR", &1u32.to_le_bytes());
        sub(b"NAME", b"iron arrow\0");
        sub(b"NAM9", &5i32.to_le_bytes());
        sub(b"DATA", &[0; 24]);
        sub(b"FRMR", &2u32.to_le_bytes());
        sub(b"NAME", b"sword\0");
        sub(b"DATA", &[0; 24]);
        let mut out = Vec::new();
        parse_refs(&body, 0, &[], &mut out);
        assert_eq!(out.iter().map(|r| r.count).collect::<Vec<_>>(), vec![5, 1]);
    }
}
