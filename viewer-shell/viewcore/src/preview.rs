//! Meshes in the shape the viewport draws them: the drawable parts, the collision
//! geometry, attach points and particle systems of a mesh, packed as the bytes the page
//! reads (`mesh_bytes*`), and its animation as JSON.


/* ---- mesh delivery ------------------------------------------------------------
   The viewport draws; the engine reads. Shipping parsed geometry rather than the
   raw NIF is not extra traffic — it is less, because everything the renderer does
   not use is dropped on the way (2.7 MB of buffers against a 3.6 MB file, for the
   largest Bitter Coast tree).

   Little-endian throughout, and laid out so the page can take typed-array views
   straight onto the buffer instead of copying:

     "GDN2"                       magic
     u8   collision shape         0 hull, 1 visible, 2 bounds, 3 none
     f32  collision radius        already scaled by nothing; the caller applies scale
     f32 x6  collision bounds     min xyz, max xyz
     u32  part count
     per part:
       u16 name length, name bytes
       u16 texture length, texture bytes
       u16 alpha flags
       i16 alpha threshold        -1 when alpha testing is off
       f32 x3 diffuse
       f32 material alpha
       u32 vertex count, u32 triangle count
       f32 x3n positions, f32 x3n normals, f32 x2n uvs, u16 x3t indices
       u8 has vertex colours, then u8 x3n RGB when it is 1     (GDN2, round 11)
     ...and the sections after the parts, each a count first, the last of them the sort
     groups (Gardenfell 0034): per shape under a NiSortAdjustNode set to off or subsort,
     u32 part index, u8 mode (1 off, 2 subsort), u32 group (the node's index), u32 order
     (depth-first). Optional at the end: a payload without it has no groups.
*/

fn put_u16(o: &mut Vec<u8>, v: u16) {
    o.extend_from_slice(&v.to_le_bytes());
}
fn put_u32(o: &mut Vec<u8>, v: u32) {
    o.extend_from_slice(&v.to_le_bytes());
}
fn put_f32(o: &mut Vec<u8>, v: f32) {
    o.extend_from_slice(&v.to_le_bytes());
}
fn put_str(o: &mut Vec<u8>, s: &str) {
    let b = s.as_bytes();
    let n = b.len().min(u16::MAX as usize);
    put_u16(o, n as u16);
    o.extend_from_slice(&b[..n]);
}

/// `geom` is the collision answer for the same mesh, if it had one. It travels with
/// the geometry because the page reports it — the right-click verdict names the
/// shape, and the statistics count them — but it never needs the triangles, which
/// are the expensive half and which only the engine tests against.
pub fn mesh_bytes(parts: &[crate::nif::DrawPart], geom: Option<&crate::nif::MeshGeom>) -> Vec<u8> {
    mesh_bytes_lit(parts, geom, None)
}

/// The same payload, with the mesh's `AttachLight` offset when it has one (round 17m).
pub fn mesh_bytes_lit(
    parts: &[crate::nif::DrawPart],
    geom: Option<&crate::nif::MeshGeom>,
    attach: Option<[f32; 3]>,
) -> Vec<u8> {
    mesh_bytes_full(parts, geom, attach, "")
}

/// The payload with everything (round 17w): the parts, the light's hanging point, and
/// the mesh's particle systems as the JSON `nif::particles_json` writes — an empty
/// string when it has none, which is nearly every mesh.
pub fn mesh_bytes_full(
    parts: &[crate::nif::DrawPart],
    geom: Option<&crate::nif::MeshGeom>,
    attach: Option<[f32; 3]>,
    particles: &str,
) -> Vec<u8> {
    mesh_bytes_all(parts, geom, attach, particles, None)
}

/// Round 17y: and the light hanging under AttachLight, when there is one — its colour and
/// radius, after everything else so no earlier offset moves.
pub fn mesh_bytes_all(
    parts: &[crate::nif::DrawPart],
    geom: Option<&crate::nif::MeshGeom>,
    attach: Option<[f32; 3]>,
    particles: &str,
    light: Option<([f32; 3], f32)>,
) -> Vec<u8> {
    use crate::nif::ColShape;
    let mut o = Vec::with_capacity(4096);
    o.extend_from_slice(b"GDN2");
    let (shape, radius, mn, mx) = match geom {
        Some(g) => (
            match g.shape {
                ColShape::Hull => 0u8,
                ColShape::Visible => 1,
                ColShape::Bounds => 2,
            },
            g.radius,
            g.aabb_min,
            g.aabb_max,
        ),
        None => (3u8, 0.0, [0.0; 3], [0.0; 3]),
    };
    o.push(shape);
    put_f32(&mut o, radius);
    for v in mn.iter().chain(mx.iter()) {
        put_f32(&mut o, *v);
    }
    /* Round 17m: where a light hangs on this mesh. A flag and three floats, before the
       parts, because it is a fact about the mesh rather than about any one shape. */
    match attach {
        Some(a) => {
            o.push(1);
            for v in a {
                put_f32(&mut o, v);
            }
        }
        None => o.push(0),
    }
    put_u32(&mut o, parts.len() as u32);
    for p in parts {
        put_str(&mut o, &p.name);
        put_str(&mut o, &p.tex);
        put_u16(&mut o, p.alpha_flags);
        let t: i16 = p.alpha_threshold.map(|v| v as i16).unwrap_or(-1);
        o.extend_from_slice(&t.to_le_bytes());
        for v in p.diffuse {
            put_f32(&mut o, v);
        }
        put_f32(&mut o, p.mat_alpha);
        let nv = (p.pos.len() / 3) as u32;
        let nt = (p.idx.len() / 3) as u32;
        put_u32(&mut o, nv);
        put_u32(&mut o, nt);
        for v in p.pos.iter().chain(p.nrm.iter()).chain(p.uv.iter()) {
            put_f32(&mut o, *v);
        }
        for v in &p.idx {
            put_u16(&mut o, *v);
        }
        let coloured = p.col.len() == nv as usize * 3;
        o.push(coloured as u8);
        if coloured {
            o.extend_from_slice(&p.col);
        }
        /* Round 17h: the detail map and the UVs it reads, when the shape has one. A
           name and a flag; the page loads the texture like any other. */
        let detailed = !p.detail_tex.is_empty() && p.uv2.len() == nv as usize * 2;
        o.push(detailed as u8);
        if detailed {
            put_str(&mut o, &p.detail_tex);
            for v in &p.uv2 {
                put_f32(&mut o, *v);
            }
        }
        /* Round 17p: the glow map — a flag, then the name and the UV set it asked for.
           The page loads the texture like any other and adds it to the final colour. */
        o.push(!p.glow_tex.is_empty() as u8);
        if !p.glow_tex.is_empty() {
            put_str(&mut o, &p.glow_tex);
            o.push(p.glow_uv_set.min(255) as u8);
        }
        /* Round 17m: the emissive colour, always — three floats is cheaper than a flag
           and a branch, and it is black on nearly everything. */
        for v in p.emissive {
            put_f32(&mut o, v);
        }
        /* And the UV animation, when the shape has one: the controller's clock, then
           the four key curves as (count, then count × time+value). The page runs it. */
        match &p.uv_anim {
            Some(a) => {
                o.push(1);
                put_uv_anim(&mut o, a);
            }
            None => o.push(0),
        }
        /* Round 17w: how the shape is drawn. Bit 0: unlit (NiVertexColorProperty lighting
           mode 0 — texture times vertex colour, no sun); bits 1-2: the vertex colour mode
           (0 ignored, 1 emissive, 2 multiplied); bits 3-4: the NiStencilProperty draw
           mode (0 default, 1 CCW, 2 CW, 3 both sides); bits 5-6 (17x): the day/night
           switch branch. One byte at the end of the part, so every offset before it stands. */
        // Bits 5-6 (round 17x): the branch of a NightDaySwitch — 0 none, 1 off, 2 on, 3 int-day.
        // Bit 7 (round 18dg): the shape does not write depth (NiZBufferProperty, bit 1 clear).
        let flags: u8 = (p.unlit as u8) | ((p.vcol_mode & 3) << 1) | ((p.draw_mode & 3) << 3) | ((p.day_night & 3) << 5) | ((p.no_zwrite as u8) << 7);
        o.push(flags);
    }
    /* Round 17w: the particle systems, as JSON, after the parts. The reader was kept when
       the weather went (17h) for exactly this; the page runs them. A length-prefixed
       string like every other, and two bytes of nothing on a mesh without any. */
    let pj = if particles == "[]" { "" } else { particles };
    put_u32(&mut o, pj.len() as u32);   // four bytes of length: a file of systems is long
    o.extend_from_slice(pj.as_bytes());
    /* Round 17y: what moves, as JSON after the particles — the animated nodes above a
       shape and the fade on its material, by part index. Nothing on nearly every mesh:
       four bytes of zero. After the particles rather than inside the parts so every
       offset before it, and every reader of the old tail, stands. */
    let aj = anims_json(parts);
    put_u32(&mut o, aj.len() as u32);
    o.extend_from_slice(aj.as_bytes());
    /* Round 17y: the AttachLight's own light — a flag, three floats of colour and the
       radius. Glow in the Dahrk's windows carry one for the light they throw into a room. */
    match light {
        Some((c, r)) => {
            o.push(1);
            for v in c {
                put_f32(&mut o, v);
            }
            put_f32(&mut o, r);
        }
        None => o.push(0),
    }
    /* Round 17y: the dark maps, by part - a count, then per entry the part's index, the
       texture's name and its UVs (two floats a vertex). Nearly always a count of nought;
       the lit branch of a Glow in the Dahrk window is what has one. */
    let dark: Vec<(usize, &crate::nif::DrawPart)> = parts
        .iter()
        .enumerate()
        .filter(|(_, p)| !p.dark_tex.is_empty() && p.uv_dark.len() == (p.pos.len() / 3) * 2)
        .collect();
    put_u32(&mut o, dark.len() as u32);
    for (i, p) in dark {
        put_u32(&mut o, i as u32);
        put_str(&mut o, &p.dark_tex);
        for v in &p.uv_dark {
            put_f32(&mut o, *v);
        }
    }
    /* Round 18ag: the skinned shapes under an animated skeleton, by part - a count,
       then per entry the part's index, the bones as JSON (each bone's chain of moving
       nodes in the form `anims_json` writes a part's, its still tail and its skin-to-bone
       transform), and the vertices the page skins from: skin-space positions and
       normals, four bone slots a vertex and four weights. A count of nought on every
       mesh that has no `.kf` beside it, which is nearly all of them; the silt strider's
       feelers are what this exists for. */
    let skins: Vec<(usize, &crate::nif::SkinAnim)> = parts
        .iter()
        .enumerate()
        .filter_map(|(i, p)| p.skin.as_ref().map(|s| (i, s)))
        .filter(|(_, s)| s.pos.len() % 3 == 0 && s.idx.len() == (s.pos.len() / 3) * 4 && s.w.len() == s.idx.len())
        .collect();
    put_u32(&mut o, skins.len() as u32);
    for (i, sk) in skins {
        put_u32(&mut o, i as u32);
        let bj = bones_json(&sk.bones);
        put_u32(&mut o, bj.len() as u32);
        o.extend_from_slice(bj.as_bytes());
        let nv = (sk.pos.len() / 3) as u32;
        put_u32(&mut o, nv);
        for v in &sk.pos {
            put_f32(&mut o, *v);
        }
        let has_n = sk.nrm.len() == sk.pos.len();
        o.push(has_n as u8);
        if has_n {
            for v in &sk.nrm {
                put_f32(&mut o, *v);
            }
        }
        o.extend_from_slice(&sk.idx);
        for v in &sk.w {
            put_f32(&mut o, *v);
        }
    }
    /* Round 18au: the morph-animated shapes - the moths' wingbeat - by part: a count, then
       per entry the part's index, the controller's flags and clock, the target count and
       the vertex count, and per target its weight keys (count, then time+weight pairs)
       and its offsets (three floats a vertex, already in the part's space). The page adds
       the weighted offsets to the positions each frame. Nought on nearly every mesh. */
    let morphs: Vec<(usize, &crate::nif::MorphAnim)> = parts
        .iter()
        .enumerate()
        .filter_map(|(i, p)| p.morph.as_ref().map(|m| (i, m)))
        .filter(|(i, m)| !m.targets.is_empty() && m.targets.iter().all(|t| t.offsets.len() == parts[*i].pos.len()))
        .collect();
    put_u32(&mut o, morphs.len() as u32);
    for (i, m) in morphs {
        put_u32(&mut o, i as u32);
        o.extend_from_slice(&m.flags.to_le_bytes());
        put_f32(&mut o, m.frequency);
        put_f32(&mut o, m.phase);
        put_f32(&mut o, m.start);
        put_f32(&mut o, m.stop);
        put_u32(&mut o, m.targets.len() as u32);
        put_u32(&mut o, (parts[i].pos.len() / 3) as u32);
        for t in &m.targets {
            put_u32(&mut o, t.keys.len() as u32);
            for (time, w) in &t.keys {
                put_f32(&mut o, *time);
                put_f32(&mut o, *w);
            }
            for v in &t.offsets {
                put_f32(&mut o, *v);
            }
        }
    }
    /* Round 18de: the material ambient, by part - a count, then per entry the part's
       index and three floats. Only the parts whose ambient differs from their diffuse
       are listed, which is about one static shape in twelve; the page takes the diffuse
       for the rest, as the shader always did. After the morphs so every reader of the
       older tail stands. */
    let ambients: Vec<(usize, &crate::nif::DrawPart)> = parts.iter().enumerate().filter(|(_, p)| p.ambient != p.diffuse).collect();
    put_u32(&mut o, ambients.len() as u32);
    for (i, p) in ambients {
        put_u32(&mut o, i as u32);
        for v in p.ambient {
            put_f32(&mut o, v);
        }
    }
    /* Round 18df: the vertex alpha, by part - a count, then per entry the part's index,
       its vertex count and that many bytes. Only the parts with a vertex below 255 are
       listed (no vanilla shape; OAAB's root pillars and inflow sheets), so the payload of
       everything else is what it was. After the ambients. */
    let alphas: Vec<(usize, &crate::nif::DrawPart)> = parts.iter().enumerate().filter(|(_, p)| !p.col_alpha.is_empty()).collect();
    put_u32(&mut o, alphas.len() as u32);
    for (i, p) in alphas {
        put_u32(&mut o, i as u32);
        put_u32(&mut o, p.col_alpha.len() as u32);
        o.extend_from_slice(&p.col_alpha);
    }
    /* Round 18df: the decal maps, by part, laid out exactly as the dark maps are - a
       count, then per entry the part's index, the texture's name and its UVs. Nothing in
       vanilla; OAAB's and Tamriel Rebuilt's signs and posters. */
    let decal: Vec<(usize, &crate::nif::DrawPart)> = parts
        .iter()
        .enumerate()
        .filter(|(_, p)| !p.decal_tex.is_empty() && p.uv_decal.len() == (p.pos.len() / 3) * 2)
        .collect();
    put_u32(&mut o, decal.len() as u32);
    for (i, p) in decal {
        put_u32(&mut o, i as u32);
        put_str(&mut o, &p.decal_tex);
        for v in &p.uv_decal {
            put_f32(&mut o, *v);
        }
    }
    /* Round 18df: the clamped base maps, by part - a count, then per entry the part's
       index and one byte: bit 0 clamps S, bit 1 clamps T. Only the parts that clamp at
       all are listed (447 vanilla static shapes); the rest wrap, as every texture did. */
    let clamped: Vec<(usize, &crate::nif::DrawPart)> = parts.iter().enumerate().filter(|(_, p)| p.clamp_st != 0).collect();
    put_u32(&mut o, clamped.len() as u32);
    for (i, p) in clamped {
        put_u32(&mut o, i as u32);
        o.push(p.clamp_st & 3);
    }
    /* Round 18dj: the UV animations of the other maps, by part - a count, then per entry
       the part's index, one byte of the maps the controller moves (1 the dark map, 2 the
       detail, 4 the glow, 8 the decal) and the controller's clock and curves laid out as
       the base map's are. A shape lists one entry per controller, so two maps on one UV
       set share an entry. Nothing on any vanilla shape; the Ghostgate dome's dark map,
       OAAB's lava decal and Tamriel Rebuilt's mushroom glow. After the clamps. */
    let mut others: Vec<(usize, u8, &crate::nif::UvAnim)> = Vec::new();
    for (i, p) in parts.iter().enumerate() {
        for (bits, a) in &p.uv_anims_other {
            others.push((i, *bits, a));
        }
    }
    put_u32(&mut o, others.len() as u32);
    for (i, bits, a) in others {
        put_u32(&mut o, i as u32);
        o.push(bits);
        put_uv_anim(&mut o, a);
    }
    /* Round 18dl: the environment maps, by part - a count, then per entry the part's
       index, the texture's name, one byte of clamp mode (0 clamp both, 1 clamp S, 2
       clamp T, 3 wrap), and one byte saying whether a bump map follows: its name, the
       luma scale and offset, and the four floats of its matrix. Nineteen vanilla statics
       (the Telvanni crystals and portals) and the fake bump-mapping mods' every shape.
       After the other maps' animations. */
    let envs: Vec<(usize, &crate::nif::DrawPart)> = parts.iter().enumerate().filter(|(_, p)| !p.env_tex.is_empty()).collect();
    put_u32(&mut o, envs.len() as u32);
    for (i, p) in envs {
        put_u32(&mut o, i as u32);
        put_str(&mut o, &p.env_tex);
        o.push((p.env_clamp & 3) as u8);
        if p.bump_tex.is_empty() {
            o.push(0);
        } else {
            o.push(1);
            put_str(&mut o, &p.bump_tex);
            put_f32(&mut o, p.bump_luma[0]);
            put_f32(&mut o, p.bump_luma[1]);
            for v in p.bump_mat {
                put_f32(&mut o, v);
            }
        }
    }
    /* Wraithguard: the gloss maps (slot 3), by part - a count, then per entry the part's
       index and the texture's name. After the environment maps. */
    let gloss: Vec<(usize, &crate::nif::DrawPart)> = parts.iter().enumerate().filter(|(_, p)| !p.gloss_tex.is_empty()).collect();
    put_u32(&mut o, gloss.len() as u32);
    for (i, p) in gloss {
        put_u32(&mut o, i as u32);
        put_str(&mut o, &p.gloss_tex);
    }
    /* Gardenfell 18ev: the glow maps that read a UV set of their own - a count, then per
       entry the part's index and its UVs. Only the parts that name a set the shape carries
       (none of vanilla, none of OAAB); a glow on set 0 sends nothing. After the gloss maps
       here (Gardenfell has it after the environment maps; the page reads in this order). */
    let glow_uv: Vec<(usize, &crate::nif::DrawPart)> = parts
        .iter()
        .enumerate()
        .filter(|(_, p)| !p.uv_glow.is_empty() && p.uv_glow.len() == (p.pos.len() / 3) * 2)
        .collect();
    put_u32(&mut o, glow_uv.len() as u32);
    for (i, p) in glow_uv {
        put_u32(&mut o, i as u32);
        for v in &p.uv_glow {
            put_f32(&mut o, *v);
        }
    }
    /* Gardenfell 18ey: the flipbooks - a count, then per entry the part's index, the slot it
       flips, the time the first frame shows and the seconds a frame lasts, the controller's
       clock, and the frames as sized names. Tamriel Rebuilt's water circles, OAAB's flowing
       water; nothing in vanilla. */
    let flips: Vec<(usize, &crate::nif::FlipAnim)> =
        parts.iter().enumerate().filter_map(|(i, p)| p.flip.as_ref().map(|f| (i, f))).collect();
    put_u32(&mut o, flips.len() as u32);
    for (i, f) in flips {
        put_u32(&mut o, i as u32);
        put_u32(&mut o, f.slot);
        put_f32(&mut o, f.tex_start);
        put_f32(&mut o, f.delta);
        put_f32(&mut o, f.frequency);
        put_f32(&mut o, f.phase);
        put_f32(&mut o, f.start);
        put_f32(&mut o, f.stop);
        put_u32(&mut o, f.frames.len() as u32);
        for name in &f.frames {
            put_str(&mut o, name);
        }
    }
    /* Gardenfell 18ez: the billboards - a count, then per entry the part's index, one byte
       of mode, the node's origin in mesh space and the scale above it. The glowbugs; a few
       flares and glows on lamps. Last in the payload. */
    let bbs: Vec<(usize, &crate::nif::Billboard)> =
        parts.iter().enumerate().filter_map(|(i, p)| p.billboard.as_ref().map(|b| (i, b))).collect();
    put_u32(&mut o, bbs.len() as u32);
    for (i, b) in bbs {
        put_u32(&mut o, i as u32);
        o.push(b.mode);
        for v in b.origin {
            put_f32(&mut o, v);
        }
        put_f32(&mut o, b.scale);
    }
    /* Gardenfell 0034: the sort groups - a count, then per entry the part's index, one byte of
       sort mode (1 off, 2 subsort), the NiSortAdjustNode's index (the group) and the shape's
       depth-first order. Only the shapes under such a node, and (Gardenfell 0040) each blended
       NoSorter shape with mode 0, for its tree order alone (the game draws it at once where the
       walk reaches it: cs-ghidra/archive/r37.md 4); four bytes of zero on nearly every mesh. Appended
       after the billboards, so a reader that stops there never sees it and a payload that ends
       there reads as no groups. Then the face windows (below). */
    let no_sorter = |p: &crate::nif::DrawPart| p.alpha_flags & 1 != 0 && p.alpha_flags & 0x2000 != 0;
    let sorts: Vec<(usize, &crate::nif::DrawPart)> =
        parts.iter().enumerate().filter(|(_, p)| p.sort_mode == 1 || p.sort_mode == 2 || no_sorter(p)).collect();
    put_u32(&mut o, sorts.len() as u32);
    for (i, p) in sorts {
        put_u32(&mut o, i as u32);
        o.push(p.sort_mode);
        put_u32(&mut o, p.sort_group);
        put_u32(&mut o, p.sort_order);
    }
    /* Play 2026-12-26: the face windows of the morphs - a count, then per entry the part's index and four floats, the
       file's Blink Start, Blink Stop, Talk Start and Talk Stop text keys (NaN for one it lacks). Only the morphs with one
       of them (a head's); after the sort groups, so a reader that stops there reads none. Then the parts' items. */
    let faces: Vec<(usize, [f32; 4])> = parts
        .iter()
        .enumerate()
        .filter_map(|(i, p)| p.morph.as_ref().filter(|m| m.marks.iter().any(|v| !v.is_nan())).map(|m| (i, m.marks)))
        .collect();
    put_u32(&mut o, faces.len() as u32);
    for (i, k) in faces {
        put_u32(&mut o, i as u32);
        for v in k {
            put_f32(&mut o, v);
        }
    }
    /* Play 2026-12-26: the item of each part a figure wears - a count, then per entry the part's index and the item's id
       (`DrawPart::item`, set by `npc::assemble`), for the inventory figure's click. Only the parts with one. Last. */
    let items: Vec<(usize, &crate::nif::DrawPart)> = parts.iter().enumerate().filter(|(_, p)| !p.item.is_empty()).collect();
    put_u32(&mut o, items.len() as u32);
    for (i, p) in items {
        put_u32(&mut o, i as u32);
        put_str(&mut o, &p.item);
    }
    o
}

/// One UV animation as the payload carries it (round 17m): the controller's clock, then
/// the four key curves as (count, then count × time+value).
fn put_uv_anim(o: &mut Vec<u8>, a: &crate::nif::UvAnim) {
    put_f32(o, a.frequency);
    put_f32(o, a.phase);
    put_f32(o, a.start);
    put_f32(o, a.stop);
    for keys in [&a.u_trans, &a.v_trans, &a.u_scale, &a.v_scale] {
        put_u32(o, keys.len() as u32);
        for (t, v) in keys {
            put_f32(o, *t);
            put_f32(o, *v);
        }
    }
}

/// Wraithguard: an animated node's keys as JSON object members (no braces) - `"rot":[[t,w,x,y,z]...],"xyz":
/// [[...],[...],[...]] or null,"xyzOrder":n,"trans":[[t,x,y,z]...],"scale":[[t,s]...]` - as a link carries them
/// (`link_json`) and as the page's animation library takes a group's (`anim_pool`).
pub fn kf_data_members(d: &crate::nif::KfData) -> String {
    use crate::toml::num;
    let keys2 = |k: &[(f32, f32)]| {
        let v: Vec<String> = k.iter().map(|(t, x)| format!("[{},{}]", num(*t), num(*x))).collect();
        format!("[{}]", v.join(","))
    };
    let rot: Vec<String> = d.rot.iter().map(|(t, q)| format!("[{},{},{},{},{}]", num(*t), num(q[0]), num(q[1]), num(q[2]), num(q[3]))).collect();
    let trans: Vec<String> = d.trans.iter().map(|(t, v)| format!("[{},{},{},{}]", num(*t), num(v[0]), num(v[1]), num(v[2]))).collect();
    let xyz = match &d.rot_xyz {
        Some(ch) => format!("[{},{},{}]", keys2(&ch[0]), keys2(&ch[1]), keys2(&ch[2])),
        None => "null".to_string(),
    };
    // Gardenfell 18hu: the XYZ rotation keys' axis order.
    format!("\"rot\":[{}],\"xyz\":{},\"xyzOrder\":{},\"trans\":[{}],\"scale\":{}", rot.join(","), xyz, d.rot_order, trans.join(","), keys2(&d.scales))
}

/// Round 18ag: one animated node's link as JSON - what `anims_json` writes for each of a
/// part's nodes, shared with the bones of a skinned shape.
fn link_json(l: &crate::nif::AnimLink) -> String {
    use crate::toml::num;
    let m12 = |m: &[f32; 12]| {
        let v: Vec<String> = m.iter().map(|x| num(*x)).collect();
        format!("[{}]", v.join(","))
    };
    format!(
        "{{\"name\":{},\"pre\":{},\"preS\":{},\"local\":{},\"localS\":{},\"flags\":{},\"freq\":{},\"phase\":{},\"start\":{},\"stop\":{},{}}}",
        json_str(&l.name),
        m12(&l.pre.0),
        num(l.pre.1),
        m12(&l.local.0),
        num(l.local.1),
        l.ctrl.flags,
        num(l.ctrl.frequency),
        num(l.ctrl.phase),
        num(l.ctrl.start),
        num(l.ctrl.stop),
        kf_data_members(&l.data)
    )
}

/// Round 18ag: a skinned shape's bones as JSON - per bone its chain of links, the still
/// transform after the last of them, and the skin-to-bone transform.
pub fn bones_json(bones: &[crate::nif::BoneAnim]) -> String {
    use crate::toml::num;
    let m12 = |m: &[f32; 12]| {
        let v: Vec<String> = m.iter().map(|x| num(*x)).collect();
        format!("[{}]", v.join(","))
    };
    let mut out = String::from("[");
    for (i, b) in bones.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        let links: Vec<String> = b.chain.iter().map(link_json).collect();
        out.push_str(&format!(
            "{{\"chain\":[{}],\"post\":{},\"postS\":{},\"trafo\":{},\"trafoS\":{}}}",
            links.join(","),
            m12(&b.post.0),
            num(b.post.1),
            m12(&b.trafo.0),
            num(b.trafo.1)
        ));
    }
    out.push(']');
    out
}

/// The parts' animations (round 17y) as one JSON list — `[]` when nothing moves, which
/// the payload writes as no bytes at all.
pub fn anims_json(parts: &[crate::nif::DrawPart]) -> String {
    use crate::toml::num;
    let keys2 = |k: &[(f32, f32)]| {
        let v: Vec<String> = k.iter().map(|(t, x)| format!("[{},{}]", num(*t), num(*x))).collect();
        format!("[{}]", v.join(","))
    };
    let mut out = String::from("[");
    let mut any = false;
    for (i, p) in parts.iter().enumerate() {
        let Some(a) = &p.anim else { continue };
        if any {
            out.push(',');
        }
        any = true;
        out.push_str(&format!("{{\"part\":{i},\"nodes\":["));
        for (k, l) in a.nodes.iter().enumerate() {
            if k > 0 {
                out.push(',');
            }
            out.push_str(&link_json(l));
        }
        out.push_str("],\"alpha\":");
        match &a.alpha {
            Some(al) => out.push_str(&format!(
                "{{\"flags\":{},\"freq\":{},\"phase\":{},\"start\":{},\"stop\":{},\"keys\":{}}}",
                al.flags,
                num(al.frequency),
                num(al.phase),
                num(al.start),
                num(al.stop),
                keys2(&al.keys)
            )),
            None => out.push_str("null"),
        }
        out.push_str(",\"vis\":[");
        for (k, v) in a.vis.iter().enumerate() {
            if k > 0 {
                out.push(',');
            }
            out.push_str(&format!(
                "{{\"flags\":{},\"freq\":{},\"phase\":{},\"start\":{},\"stop\":{},\"keys\":{}}}",
                v.flags,
                num(v.frequency),
                num(v.phase),
                num(v.start),
                num(v.stop),
                keys2(&v.keys)
            ));
        }
        out.push(']');
        out.push('}');
    }
    out.push(']');
    if any { out } else { String::new() }
}

/// A node's name as a JSON string (quotes, backslashes and control characters escaped).
fn json_str(s: &str) -> String {
    let mut o = String::with_capacity(s.len() + 2);
    o.push('"');
    for c in s.chars() {
        match c {
            '"' => o.push_str("\\\""),
            '\\' => o.push_str("\\\\"),
            c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)),
            c => o.push(c),
        }
    }
    o.push('"');
    o
}

#[cfg(test)]
mod link_name_tests {
    use super::*;

    fn link(name: &str) -> crate::nif::AnimLink {
        crate::nif::AnimLink {
            pre: crate::nif::identity(),
            local: crate::nif::identity(),
            ctrl: Default::default(),
            data: Default::default(),
            name: name.to_string(),
        }
    }

    #[test]
    fn a_link_carries_its_node_s_name() {
        let j = link_json(&link("Bip01 Head"));
        assert!(j.starts_with("{\"name\":\"Bip01 Head\",\"pre\":"), "{j}");
        assert!(j.contains("\"scale\":"), "the rest of the link is still written: {j}");
    }

    #[test]
    fn the_name_is_escaped_and_bones_carry_it_too() {
        let j = link_json(&link("a\"b\\c"));
        assert!(j.contains("\"name\":\"a\\\"b\\\\c\""), "{j}");
        let b = crate::nif::BoneAnim {
            name: "Bip01 Head".to_string(),
            chain: vec![link("Bip01 Spine"), link("Bip01 Head")],
            post: crate::nif::identity(),
            trafo: crate::nif::identity(),
        };
        let bj = bones_json(&[b]);
        assert!(bj.contains("\"name\":\"Bip01 Spine\"") && bj.contains("\"name\":\"Bip01 Head\""), "{bj}");
    }
}

#[cfg(test)]
mod sort_group_tests {
    use super::*;
    use crate::nif::DrawPart;

    fn part(name: &str, mode: u8, group: u32, order: u32) -> DrawPart {
        DrawPart { name: name.to_string(), sort_mode: mode, sort_group: group, sort_order: order, ..Default::default() }
    }

    /// The sort section is last but the face windows' and the items' counts (nought each here): a count, then 13 bytes an entry.
    fn sort_tail(b: &[u8], n: usize) -> Vec<(u32, u8, u32, u32)> {
        assert_eq!(&b[b.len() - 8..], &[0; 8], "no face windows, no items");
        let at = b.len() - 8 - 4 - n * 13;
        assert_eq!(u32::from_le_bytes(b[at..at + 4].try_into().unwrap()) as usize, n);
        (0..n)
            .map(|k| {
                let o = at + 4 + k * 13;
                let u = |a: usize| u32::from_le_bytes(b[a..a + 4].try_into().unwrap());
                (u(o), b[o + 4], u(o + 5), u(o + 9))
            })
            .collect()
    }

    #[test]
    fn sort_modes_groups_and_orders_round_trip_in_the_tail() {
        let parts = vec![part("a", 0, u32::MAX, 4), part("b", 1, 7, 5), part("c", 2, 9, 8), part("d", 1, 7, 6)];
        let b = mesh_bytes(&parts, None);
        // Mode 0 is not written; the others keep their part index, mode, group and order.
        assert_eq!(sort_tail(&b, 3), vec![(1, 1, 7, 5), (2, 2, 9, 8), (3, 1, 7, 6)]);
    }

    #[test]
    fn a_no_sorter_shape_carries_its_tree_order_with_mode_0() {
        // Gardenfell 0040 (cs-ghidra/archive/r37.md 4): a blended NoSorter shape (alpha flags bit 0 and bit 13) is drawn at once in
        // tree order, so its order is written, with mode 0; a shape that only blends, or only has the bit, is not.
        let with = |name: &str, flags: u16, order: u32| DrawPart { alpha_flags: flags, ..part(name, 0, u32::MAX, order) };
        let parts = vec![with("blend", 0x00ed, 3), with("nosort", 0x20ed, 4), with("bit only", 0x2000, 5), part("off", 1, 2, 6)];
        let b = mesh_bytes(&parts, None);
        assert_eq!(sort_tail(&b, 2), vec![(1, 0, u32::MAX, 4), (3, 1, 2, 6)]);
    }

    #[test]
    fn a_mesh_with_no_sort_node_ends_in_a_count_of_nought() {
        let b = mesh_bytes(&[part("a", 0, u32::MAX, 0)], None);
        assert_eq!(&b[b.len() - 12..], &[0; 12], "no sort groups, no face windows, no items");
    }

    /// Play 2026-12-26: a head's blink and talk windows and the items a figure wears end the payload.
    #[test]
    fn a_head_s_face_windows_and_a_figure_s_items_end_the_payload() {
        let tri = |name: &str| DrawPart {
            pos: vec![0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0],
            nrm: vec![0.0; 9],
            uv: vec![0.0; 6],
            idx: vec![0, 1, 2],
            ..part(name, 0, u32::MAX, 0)
        };
        let mut head = tri("head");
        head.morph = Some(crate::nif::MorphAnim {
            flags: 8,
            stop: 1.0,
            targets: vec![crate::nif::MorphTarget { keys: vec![(0.0, 0.0), (1.0, 1.0)], offsets: vec![0.0; 9] }],
            // The stock heads' own form, with the colon (cs-ghidra/archive/r130_animation.md 1b).
            marks: crate::nif::face_marks(&[(0.1, "Talk: Start".into()), (0.4, "Talk: Stop\r\nBlink: Start".into()), (0.6, "blink: stop".into())]),
            ..Default::default()
        });
        let mut shirt = tri("shirt");
        shirt.item = "common_shirt_01".into();
        let b = mesh_bytes(&[tri("skin"), head, shirt], None);
        // Items: a count, then the part's index and its id (u16 length, bytes).
        let id = b"common_shirt_01";
        let items = &b[b.len() - (4 + 4 + 2 + id.len())..];
        assert_eq!((u32::from_le_bytes(items[0..4].try_into().unwrap()), u32::from_le_bytes(items[4..8].try_into().unwrap())), (1, 2));
        assert_eq!(&items[10..], id);
        // Face windows: a count, then the part's index and Blink Start, Blink Stop, Talk Start, Talk Stop.
        let at = b.len() - items.len() - (4 + 20);
        let u = |a: usize| u32::from_le_bytes(b[a..a + 4].try_into().unwrap());
        let f = |a: usize| f32::from_le_bytes(b[a..a + 4].try_into().unwrap());
        assert_eq!((u(at), u(at + 4)), (1, 1));
        assert_eq!([f(at + 8), f(at + 12), f(at + 16), f(at + 20)], [0.4, 0.6, 0.1, 0.4]);
    }

    /// The payload the page's test (`ui/tests/editor/sort_adjust.test.js`) decodes: three small
    /// parts, the first and third in one mode-1 group. Run with `WG_WRITE_FIXTURE=1` to
    /// rewrite it after a deliberate format change.
    #[test]
    fn the_page_s_fixture_is_what_the_encoder_writes() {
        let tri = |name: &str, x: f32, mode: u8, group: u32, order: u32| DrawPart {
            pos: vec![x, 0.0, 0.0, x + 2.0, 0.0, 0.0, x, 2.0, 0.0],
            nrm: vec![0.0, 0.0, 1.0, 0.0, 0.0, 1.0, 0.0, 0.0, 1.0],
            uv: vec![0.0; 6],
            idx: vec![0, 1, 2],
            ..part(name, mode, group, order)
        };
        let parts = vec![tri("a", 0.0, 1, 7, 5), tri("b", 10.0, 0, u32::MAX, 6), tri("c", 20.0, 1, 7, 8)];
        let hex: String = mesh_bytes(&parts, None).iter().map(|b| format!("{b:02x}")).collect::<Vec<_>>().join("") + "\n";
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../ui/tests/fixture/sort_groups.gdn2.hex");
        if std::env::var_os("WG_WRITE_FIXTURE").is_some() {
            std::fs::write(&path, &hex).unwrap();
        }
        assert_eq!(std::fs::read_to_string(&path).unwrap(), hex, "rerun with WG_WRITE_FIXTURE=1 to rewrite {path:?}");
    }
}
