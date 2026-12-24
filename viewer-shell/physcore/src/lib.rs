//! Wraithguard: physics for placing objects - the Editor's Physics drop.
//!
//! The objects being placed fall, tumble and come to rest on the scene as OpenMW collides
//! with it: every other object's collision shape (its hull, or its visible mesh where it
//! has none) and the land, as triangle meshes. What falls is the convex hull of its own
//! collision shape. OpenMW itself never moves objects with physics (it collides, it does
//! not simulate them), so this is an editor's tool, as the Construction Kit's drop is: the
//! surfaces are the game's, the settling is Rapier's (dimforge, Apache-2.0).
//!
//! Units are the game's: 64 to the meter, so gravity is 9.8 m/s squared as 627.2 units a
//! second squared, the float the game's physics-settings object holds (`cs-ghidra/archive/r26.md` 8;
//! the jump reads it too). Rapier is told its lengths are that many to the meter.
//!
//! Rotations are Morrowind's `rot` (x, y, z radians) as the viewer turns them into a
//! matrix (`refMatrix` in `ui/src/18_cellpreview.js`): [`matrix`] and [`angles`] are that
//! and its inverse.
//!
//! Kinetic events (Static, 2026-11-18): a body can start moving ([`Body::vel`], a throw), a
//! blast pushes the bodies within its reach outward ([`Blast`]), and the objects around can
//! join in as bodies, so what is struck scatters. Which of them never move, but still collide,
//! is the [`Blacklist`]'s to say: mesh path patterns, record types and a size.

use rapier3d::glamx::{Mat3, Quat, Vec3};
use rapier3d::prelude::*;

/// Units to the meter: 64, the 627.2 gravity being 9.8 x 64 (`cs-ghidra/archive/r26.md` 8).
pub const UNITS_PER_METER: f32 = 64.0;

/// The game's gravity, units per second squared, downward (-627.2 in the exe).
pub const GRAVITY: f32 = 627.2;

/// The game's terminal fall speed, units per second: it clamps velocity z at -4005.5 each frame
/// (physics settings +0x18, `cs-ghidra/archive/r28.md` 3). Reached after 6.39 s of free fall.
pub const TERMINAL_FALL: f32 = 4005.5;

/// How the drop runs.
#[derive(Clone, Debug)]
pub struct Settings {
    /// Units per second squared, downward.
    pub gravity: f32,
    pub friction: f32,
    /// Bounce, 0 to 1.
    pub restitution: f32,
    /// The longest it runs, in seconds.
    pub max_seconds: f32,
    /// Only falling: no tumbling (rotations locked).
    pub drop_only: bool,
    /// Frames kept for showing the fall, per second.
    pub fps: f32,
    /// A body's hollows kept (a bowl, a cart): its triangles split into convex parts
    /// (V-HACD) instead of one hull round them all. Slower.
    pub hollow: bool,
    /// A blast at the start: every body within its reach pushed outward.
    pub blast: Option<Blast>,
}

impl Default for Settings {
    fn default() -> Self {
        Settings { gravity: GRAVITY, friction: 0.7, restitution: 0.05, max_seconds: 6.0, drop_only: false, fps: 30.0, hollow: true, blast: None }
    }
}

/// A blast: at `at` (world units), reaching `radius`, giving a body at its middle `strength`
/// units a second. The push falls off to nothing at the edge, points away from the middle
/// with a lift (a third of it upward, so things are thrown rather than slid), and is more
/// for a light body and less for a heavy one (by the square root of the mass, against the
/// middle mass of the bodies it reaches, between half and twice as much).
#[derive(Clone, Copy, Debug)]
pub struct Blast {
    pub at: [f32; 3],
    pub radius: f32,
    pub strength: f32,
}

/// What never moves, though it still collides: a mesh whose path matches a pattern (`*` any
/// run, `?` one character, case and slash direction ignored, from `meshes/` on), a record of a
/// type in `tags` (`STAT`, `DOOR`), or anything wider than `max_size` units (0: no limit).
#[derive(Clone, Debug, Default)]
pub struct Blacklist {
    pub patterns: Vec<String>,
    pub tags: Vec<String>,
    pub max_size: f32,
}

impl Blacklist {
    /// Morrowind's buildings, their walls, docks and bridges, and the land's rocks and trees;
    /// doors and actors; anything wider than 512 units (about 7 m: a house, a big rock).
    pub fn morrowind() -> Blacklist {
        Blacklist {
            patterns: ["x/ex_*", "i/in_*", "*_wall*", "*_bridge*", "*_dock*", "*terrain_*", "*_rock_*", "f/flora_tree*", "*_tree_*"].map(String::from).to_vec(),
            tags: ["DOOR", "NPC_", "CREA", "LEVC"].map(String::from).to_vec(),
            max_size: 512.0,
        }
    }

    /// Why an object never moves, or `None` when it may: `model` its mesh's path, `tag` its
    /// record's type, `size` its widest side in world units.
    pub fn holds(&self, model: &str, tag: &str, size: f32) -> Option<String> {
        let path = model.replace('\\', "/").to_lowercase();
        let path = path.strip_prefix("meshes/").unwrap_or(&path);
        if let Some(p) = self.patterns.iter().find(|p| glob(&p.replace('\\', "/").to_lowercase(), path)) {
            return Some(format!("its mesh matches {p}"));
        }
        if let Some(t) = self.tags.iter().find(|t| t.eq_ignore_ascii_case(tag)) {
            return Some(format!("it is a {t}"));
        }
        if self.max_size > 0.0 && size > self.max_size {
            return Some(format!("it is {} units wide, over {}", size.round(), self.max_size.round()));
        }
        None
    }
}

/// `*` (any run) and `?` (one character) against the whole of `text`.
pub fn glob(pattern: &str, text: &str) -> bool {
    let (p, t): (Vec<char>, Vec<char>) = (pattern.chars().collect(), text.chars().collect());
    let (mut pi, mut ti, mut star, mut mark) = (0usize, 0usize, None::<usize>, 0usize);
    while ti < t.len() {
        if pi < p.len() && (p[pi] == '?' || p[pi] == t[ti]) {
            pi += 1;
            ti += 1;
        } else if pi < p.len() && p[pi] == '*' {
            star = Some(pi);
            mark = ti;
            pi += 1;
        } else if let Some(s) = star {
            pi = s + 1;
            mark += 1;
            ti = mark;
        } else {
            return false;
        }
    }
    while pi < p.len() && p[pi] == '*' {
        pi += 1;
    }
    pi == p.len()
}

/// Something that does not move: triangles in world units, three vertices each.
pub struct Static {
    pub tris: Vec<[f32; 9]>,
}

/// Something that falls: its collision's vertices in its own units, where it stands
/// (`pos`), its `rot` and its scale.
#[derive(Clone, Debug)]
pub struct Body {
    pub key: String,
    /// Its shape in its own units: triangles, three points each (a hull takes them as
    /// points; the hollow shape as the triangles).
    pub points: Vec<[f32; 3]>,
    pub pos: [f32; 3],
    pub rot: [f32; 3],
    pub scale: f32,
    /// How it is moving at the start, units a second (a throw); none for a drop.
    pub vel: [f32; 3],
}

/// Where each body is at one moment: `(pos, rot)` in the order the bodies were given.
pub type Frame = Vec<([f32; 3], [f32; 3])>;

/// What the drop came to.
#[derive(Debug)]
pub struct Outcome {
    /// The fall, `fps` frames a second, the first where they started.
    pub frames: Vec<Frame>,
    /// Seconds simulated.
    pub seconds: f32,
    /// Every body came to rest before the time ran out.
    pub settled: bool,
    /// Bodies whose shape could not be made (fewer than three vertices, or all on a line):
    /// left where they were.
    pub skipped: Vec<String>,
}

/// Morrowind's rotation as the viewer builds it (rows), unscaled.
pub fn matrix(rot: [f32; 3]) -> Mat3 {
    let (cx, sx) = ((-rot[0]).cos(), (-rot[0]).sin());
    let (cy, sy) = ((-rot[1]).cos(), (-rot[1]).sin());
    let (cz, sz) = ((-rot[2]).cos(), (-rot[2]).sin());
    // glam's matrices are by columns: these are the viewer's rows, transposed into place.
    Mat3::from_cols(
        Vec3::new(cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz),
        Vec3::new(-cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz),
        Vec3::new(sy, -sx * cy, cx * cy),
    )
}

/// A body's triangles as convex parts (V-HACD), when it has a hollow worth keeping: `None`
/// for a shape that is not triangles, too small to split, or that its hull fills nearly
/// all of anyway (a crate). The grid is 32 voxels along the shape's longest side, which keeps
/// a bowl's inside and a cart's bed; a slender shape gets a finer one ([`grid_for`]), so a
/// tall vase's narrow inside is not filled in.
fn hollow(soup: &[[f32; 3]], scale: f32) -> Option<ColliderBuilder> {
    use rapier3d::parry::transformation::vhacd::VHACDParameters;
    if soup.len() < 36 || !soup.len().is_multiple_of(3) {
        return None;
    }
    // One vertex where several triangles share it, so the grid sees a surface.
    let mut verts: Vec<Vec3> = Vec::new();
    let mut seen = std::collections::HashMap::new();
    let mut idx = Vec::with_capacity(soup.len() / 3);
    for t in soup.as_chunks::<3>().0 {
        let mut tri = [0u32; 3];
        for (k, p) in t.iter().enumerate() {
            let key = [(p[0] * 64.0).round() as i64, (p[1] * 64.0).round() as i64, (p[2] * 64.0).round() as i64];
            tri[k] = *seen.entry(key).or_insert_with(|| {
                verts.push(Vec3::new(p[0], p[1], p[2]) * scale);
                (verts.len() - 1) as u32
            });
        }
        if tri[0] != tri[1] && tri[1] != tri[2] && tri[0] != tri[2] {
            idx.push(tri);
        }
    }
    if idx.len() < 12 {
        return None;
    }
    // Worth it only when the hull is much more than the mesh: the mesh's own volume (closed
    // or nearly so), against the hull's.
    let vol: f32 = idx.iter().map(|t| verts[t[0] as usize].dot(verts[t[1] as usize].cross(verts[t[2] as usize])) / 6.0).sum::<f32>().abs();
    let hull = ColliderBuilder::convex_hull(&verts)?;
    let hull_vol = hull.shape.mass_properties(1.0).mass();
    if hull_vol.is_nan() || hull_vol <= 0.0 || vol > hull_vol * 0.7 {
        return None;
    }
    let (resolution, max_convex_hulls) = grid_for(&verts);
    let params = VHACDParameters { resolution, max_convex_hulls, ..Default::default() };
    std::panic::catch_unwind(|| ColliderBuilder::convex_decomposition_with_params(&verts, &idx, &params)).ok()
}

/// The V-HACD grid for a shape: voxels along its longest side, and the most parts. 32 and 16
/// for a shape about as wide as it is long; for a slender one, enough that its narrowest side
/// is still 16 voxels across (a vase 12 wide and 160 tall had its inside two voxels wide on
/// 32, and filled in), up to 128 and 32 parts. The grid is cut to the shape's box, so a finer
/// grid along a slender shape costs about what 32 does on a cube.
fn grid_for(verts: &[Vec3]) -> (u32, u32) {
    let (lo, hi) = verts.iter().fold((Vec3::splat(f32::MAX), Vec3::splat(f32::MIN)), |(lo, hi), v| (lo.min(*v), hi.max(*v)));
    let size = hi - lo;
    let (longest, narrowest) = (size.max_element(), narrow_side(size));
    if narrowest.is_nan() || narrowest <= 0.0 {
        return (32, 16);
    }
    let resolution = ((16.0 * longest / narrowest).ceil() as u32).clamp(32, 128);
    (resolution, if resolution > 32 { 32 } else { 16 })
}

/// A box's narrowest side for [`grid_for`], ignoring a side under a hundredth of the longest
/// (a flat shape, which has no inside to keep): its middle side then.
fn narrow_side(size: Vec3) -> f32 {
    let mut s = [size.x, size.y, size.z];
    s.sort_by(|a, b| a.total_cmp(b));
    if s[0] < s[2] * 0.01 { s[1] } else { s[0] }
}

/// A rotation from rows (the viewer's 3x3, as its 3x4 matrices hold it).
pub fn glam_mat3_from_rows(r: [[f32; 3]; 3]) -> Mat3 {
    Mat3::from_cols(Vec3::new(r[0][0], r[1][0], r[2][0]), Vec3::new(r[0][1], r[1][1], r[2][1]), Vec3::new(r[0][2], r[1][2], r[2][2]))
}

/// The `rot` a rotation matrix is ([`matrix`]'s inverse).
pub fn angles(m: Mat3) -> [f32; 3] {
    // Rows of the viewer's matrix: m02 = sin(y'), m01 = -cy sz, m00 = cy cz, m12 = -sx cy,
    // m22 = cx cy, with x' = -rot.x and so on.
    let (m00, m01, m02) = (m.x_axis.x, m.y_axis.x, m.z_axis.x);
    let (m12, m22) = (m.z_axis.y, m.z_axis.z);
    let yp = m02.clamp(-1.0, 1.0).asin();
    let (xp, zp) = if m02.abs() < 0.99999 {
        ((-m12).atan2(m22), (-m01).atan2(m00))
    } else {
        // Straight up or down: one angle stands for both.
        let (m10, m11) = (m.x_axis.y, m.y_axis.y);
        (0.0, m10.atan2(m11))
    };
    [-xp, -yp, -zp]
}

/// Drops the bodies onto the statics, until they rest or the time runs out.
pub fn drop(statics: &[Static], bodies: &[Body], s: &Settings) -> Outcome {
    let mut rbs = RigidBodySet::new();
    let mut cols = ColliderSet::new();
    for st in statics {
        if st.tris.is_empty() {
            continue;
        }
        let mut verts = Vec::with_capacity(st.tris.len() * 3);
        let mut idx = Vec::with_capacity(st.tris.len());
        for t in &st.tris {
            let i = verts.len() as u32;
            verts.push(Vec3::new(t[0], t[1], t[2]));
            verts.push(Vec3::new(t[3], t[4], t[5]));
            verts.push(Vec3::new(t[6], t[7], t[8]));
            idx.push([i, i + 1, i + 2]);
        }
        if let Ok(c) = ColliderBuilder::trimesh_with_flags(verts, idx, TriMeshFlags::FIX_INTERNAL_EDGES | TriMeshFlags::MERGE_DUPLICATE_VERTICES) {
            cols.insert(c.friction(s.friction).restitution(s.restitution));
        }
    }
    let mut handles = Vec::new();
    let mut skipped = Vec::new();
    for b in bodies {
        let mut pts: Vec<Vec3> = b.points.iter().map(|p| Vec3::new(p[0], p[1], p[2]) * b.scale).collect();
        // A flat shape (a page, a rug) is given a thin slab, so it has a hull to lie on.
        if pts.len() >= 3 {
            let (lo, hi) = pts.iter().fold((Vec3::splat(f32::MAX), Vec3::splat(f32::MIN)), |(l, h), p| (l.min(*p), h.max(*p)));
            let ext = hi - lo;
            let k = if ext.x <= ext.y && ext.x <= ext.z { 0 } else if ext.y <= ext.z { 1 } else { 2 };
            // Thick enough for the hull to have a volume (and so a mass): a hundredth of
            // its size, half on each side, so it still lies where it was drawn.
            let t = (ext.max_element() * 0.01).max(0.5);
            if ext[k] < t {
                let mut off = Vec3::ZERO;
                off[k] = (t - ext[k]) * 0.5;
                let more: Vec<Vec3> = pts.iter().map(|p| *p + off).collect();
                for p in &mut pts {
                    *p -= off;
                }
                pts.extend(more);
            }
        }
        let shape = if s.hollow { hollow(&b.points, b.scale) } else { None };
        let Some(shape) = shape.or_else(|| (pts.len() >= 4).then(|| ColliderBuilder::convex_hull(&pts)).flatten()) else {
            skipped.push(b.key.clone());
            handles.push(None);
            continue;
        };
        let rot = Quat::from_mat3(&matrix(b.rot)).normalize();
        let mut rb = RigidBodyBuilder::dynamic()
            .pose(Pose::from_parts(Vec3::new(b.pos[0], b.pos[1], b.pos[2]), rot))
            .ccd_enabled(true)
            .linear_damping(0.05)
            .angular_damping(0.2);
        if s.drop_only {
            rb = rb.lock_rotations();
        }
        let rb = rb.linvel(Vector::new(b.vel[0], b.vel[1], b.vel[2]));
        let h = rbs.insert(rb);
        cols.insert_with_parent(shape.friction(s.friction).restitution(s.restitution).density(1.0), h, &mut rbs);
        handles.push(Some(h));
    }
    if let Some(blast) = &s.blast {
        push(&mut rbs, &handles, blast);
    }

    let mut params = IntegrationParameters { length_unit: UNITS_PER_METER, ..Default::default() };
    params.dt = 1.0 / 60.0;
    let gravity = Vector::new(0.0, 0.0, -s.gravity.abs());
    let mut pipeline = PhysicsPipeline::new();
    let mut islands = IslandManager::new();
    let mut broad = BroadPhaseBvh::new();
    let mut narrow = NarrowPhase::new();
    let mut joints = ImpulseJointSet::new();
    let mut multi = MultibodyJointSet::new();
    let mut soft = SoftBodySet::new();
    let mut ccd = CCDSolver::new();

    let pose_of = |rbs: &RigidBodySet| -> Frame {
        bodies
            .iter()
            .zip(&handles)
            .map(|(b, h)| match h {
                Some(h) => {
                    let r = &rbs[*h];
                    let t = r.translation();
                    ([t.x, t.y, t.z], angles(Mat3::from_quat(*r.rotation())))
                }
                None => (b.pos, b.rot),
            })
            .collect()
    };
    let mut frames = vec![pose_of(&rbs)];
    let steps_per_frame = ((1.0 / s.fps.max(1.0)) / params.dt).round().max(1.0) as usize;
    let max_steps = (s.max_seconds.max(0.1) / params.dt).ceil() as usize;
    let mut settled = false;
    let mut step = 0usize;
    while step < max_steps {
        pipeline.step(gravity, &params, &mut islands, &mut broad, &mut narrow, &mut rbs, &mut cols, &mut joints, &mut multi, &mut soft, &mut ccd, &(), &());
        step += 1;
        for h in handles.iter().flatten() {
            let v = rbs[*h].linvel();
            if v.z < -TERMINAL_FALL {
                rbs[*h].set_linvel(Vector::new(v.x, v.y, -TERMINAL_FALL), false);
            }
        }
        if step.is_multiple_of(steps_per_frame) {
            frames.push(pose_of(&rbs));
        }
        // At rest: every body asleep (Rapier puts a still body to sleep).
        if step > 10 && handles.iter().flatten().all(|h| rbs[*h].is_sleeping()) {
            settled = true;
            if !step.is_multiple_of(steps_per_frame) {
                frames.push(pose_of(&rbs));
            }
            break;
        }
    }
    Outcome { frames, seconds: step as f32 * params.dt, settled, skipped }
}

/// The blast's push on every body within its reach (see [`Blast`]).
fn push(rbs: &mut RigidBodySet, handles: &[Option<RigidBodyHandle>], b: &Blast) {
    let at = Vec3::new(b.at[0], b.at[1], b.at[2]);
    let r = b.radius.max(1.0);
    let reached: Vec<(RigidBodyHandle, f32)> = handles
        .iter()
        .flatten()
        .filter_map(|h| {
            let d = (rbs[*h].translation() - at).length();
            (d < r).then_some((*h, d))
        })
        .collect();
    if reached.is_empty() {
        return;
    }
    let mut masses: Vec<f32> = reached.iter().map(|(h, _)| rbs[*h].mass()).collect();
    masses.sort_by(f32::total_cmp);
    let middle = masses[masses.len() / 2].max(1e-6);
    for (h, d) in reached {
        let body = &mut rbs[h];
        let away = body.translation() - at;
        let flat = Vec3::new(away.x, away.y, 0.0);
        let out = if flat.length() > 1e-3 { flat.normalize() } else { Vec3::X };
        let dir = (out * 0.94 + Vec3::Z * 0.34).normalize();
        let falloff = 1.0 - d / r;
        let weight = (middle / body.mass().max(1e-6)).sqrt().clamp(0.5, 2.0);
        let dv = dir * (b.strength * falloff * weight);
        let v = body.linvel() + dv;
        body.set_linvel(v, true);
        // A tumble about the axis across the push: as fast as a 32-unit body would roll at that
        // speed, at most 20 radians a second.
        let spin = out.cross(Vec3::Z) * (dv.length() / 32.0).min(20.0);
        body.set_angvel(body.angvel() - spin, true);
    }
}

/// The land of an exterior square as triangles: its 65 x 65 heights (rows from the south,
/// 128 units apart). Land quads are cut by checkerboard parity, as both Morrowind.exe and the
/// Construction Set build them: a quad whose x and y indices are both even or both odd is cut
/// from (x, y) to (x+1, y+1); any other quad from (x+1, y) to (x, y+1). A square is 64 quads
/// wide, so the pattern is one checkerboard across squares and the local index has the parity.
pub fn land_tris(grid: (i32, i32), heights: &[f32]) -> Vec<[f32; 9]> {
    const N: usize = 65;
    const STEP: f32 = 128.0;
    let (ox, oy) = (grid.0 as f32 * 8192.0, grid.1 as f32 * 8192.0);
    let h = |x: usize, y: usize| heights.get(y * N + x).copied().unwrap_or(-2048.0);
    let p = |x: usize, y: usize| [ox + x as f32 * STEP, oy + y as f32 * STEP, h(x, y)];
    let mut out = Vec::with_capacity((N - 1) * (N - 1) * 2);
    for y in 0..N - 1 {
        for x in 0..N - 1 {
            let (a, b, c, d) = (p(x, y), p(x + 1, y), p(x, y + 1), p(x + 1, y + 1));
            if (x + y) % 2 == 0 {
                out.push([a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2]]);
                out.push([a[0], a[1], a[2], d[0], d[1], d[2], c[0], c[1], c[2]]);
            } else {
                out.push([a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]]);
                out.push([b[0], b[1], b[2], d[0], d[1], d[2], c[0], c[1], c[2]]);
            }
        }
    }
    out
}

/// A square with no land: flat at -2048, as OpenMW has it.
pub fn flat_square(grid: (i32, i32)) -> Vec<[f32; 9]> {
    let (x0, y0) = (grid.0 as f32 * 8192.0, grid.1 as f32 * 8192.0);
    let (x1, y1, z) = (x0 + 8192.0, y0 + 8192.0, -2048.0);
    vec![[x0, y0, z, x1, y0, z, x0, y1, z], [x1, y0, z, x1, y1, z, x0, y1, z]]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cube(half: f32) -> Vec<[f32; 3]> {
        let mut v = Vec::new();
        for x in [-half, half] {
            for y in [-half, half] {
                for z in [-half, half] {
                    v.push([x, y, z]);
                }
            }
        }
        v
    }

    #[test]
    fn angles_undo_the_viewer_s_matrix() {
        for rot in [[0.0, 0.0, 0.0], [0.3, -0.2, 1.1], [-1.2, 0.7, -2.9], [0.0, 0.0, 3.0]] {
            let back = angles(matrix(rot));
            let (a, b) = (matrix(rot), matrix(back));
            assert!((a - b).abs_diff_eq(Mat3::ZERO, 1e-4), "{rot:?} -> {back:?}");
        }
        // The viewer's own numbers: rot z of 90 degrees turns +x to -y (its m10 = cx*sz with z' = -z).
        let m = matrix([0.0, 0.0, std::f32::consts::FRAC_PI_2]);
        let x = m * Vec3::X;
        assert!((x - Vec3::new(0.0, -1.0, 0.0)).length() < 1e-5, "{x:?}");
    }

    #[test]
    fn gravity_is_the_games_627_2() {
        assert!((GRAVITY - 627.2).abs() < 1e-4 && (9.8 * UNITS_PER_METER - GRAVITY).abs() < 1e-3);
        assert_eq!(Settings::default().gravity, GRAVITY);
        // A free fall of 100 units from rest takes sqrt(2 * 100 / 627.2) = 0.565 s: no floor, so it runs to the limit,
        // and the last frame's height gives the distance fallen in the time kept.
        let b = Body { key: "b".into(), points: cube(4.0), pos: [0.0, 0.0, 0.0], rot: [0.0; 3], scale: 1.0, vel: [0.0; 3] };
        let s = Settings { max_seconds: 0.5, hollow: false, ..Settings::default() };
        let out = drop(&[], &[b], &s);
        let (z, t) = (out.frames.last().unwrap()[0].0[2], out.seconds);
        assert!((-z - 0.5 * GRAVITY * t * t).abs() < 0.03 * 0.5 * GRAVITY * t * t + 1.0, "fell {z} in {t} s");
    }

    #[test]
    fn a_long_fall_stops_at_the_terminal_speed() {
        // Free fall for 9 s (past the 6.39 s the game takes to reach 4005.5): the last frames move at the cap.
        let b = Body { key: "b".into(), points: cube(4.0), pos: [0.0, 0.0, 0.0], rot: [0.0; 3], scale: 1.0, vel: [0.0; 3] };
        let s = Settings { max_seconds: 9.0, hollow: false, fps: 30.0, ..Settings::default() };
        let out = drop(&[], &[b], &s);
        let n = out.frames.len();
        let step = out.frames[n - 2][0].0[2] - out.frames[n - 1][0].0[2];
        assert!((step * 30.0 - TERMINAL_FALL).abs() < 40.0, "last frame fell at {} units/s", step * 30.0);
    }

    #[test]
    fn a_crate_falls_onto_the_floor_and_rests() {
        // A floor at z = 0 (two triangles, 2000 across) and a 32-unit crate 300 above it.
        let floor = Static { tris: vec![[-1000.0, -1000.0, 0.0, 1000.0, -1000.0, 0.0, -1000.0, 1000.0, 0.0], [1000.0, -1000.0, 0.0, 1000.0, 1000.0, 0.0, -1000.0, 1000.0, 0.0]] };
        let crate_ = Body { key: "c1".into(), points: cube(16.0), pos: [0.0, 0.0, 300.0], rot: [0.0, 0.0, 0.0], scale: 1.0, vel: [0.0; 3] };
        let out = drop(&[floor], &[crate_], &Settings::default());
        let last = out.frames.last().unwrap()[0];
        assert!(out.settled, "{} s", out.seconds);
        assert!((last.0[2] - 16.0).abs() < 1.5, "rests on the floor: {:?}", last.0);
        assert!(out.frames.len() > 10, "the fall is kept to show: {}", out.frames.len());
    }

    #[test]
    fn a_tilted_crate_tumbles_flat_unless_only_dropped() {
        let floor = Static { tris: land_tris((0, 0), &vec![0.0; 65 * 65]) };
        let b = Body { key: "c1".into(), points: cube(16.0), pos: [4096.0, 4096.0, 200.0], rot: [0.5, 0.3, 0.0], scale: 2.0, vel: [0.0; 3] };
        // Tumbling: it ends lying on a face (one axis straight up or down).
        let out = drop(std::slice::from_ref(&floor), std::slice::from_ref(&b), &Settings::default());
        let (pos, rot) = out.frames.last().unwrap()[0];
        let m = matrix(rot);
        let up = [m * Vec3::X, m * Vec3::Y, m * Vec3::Z].iter().map(|v| v.z.abs()).fold(0.0f32, f32::max);
        assert!(up > 0.99 && (pos[2] - 32.0).abs() < 3.0, "lies flat at its half height (scaled 2x): {pos:?} {rot:?} up {up}");
        // Only dropped: the turn it had is kept.
        let out = drop(&[floor], &[b], &Settings { drop_only: true, ..Default::default() });
        let (_, rot) = out.frames.last().unwrap()[0];
        assert!((rot[0] - 0.5).abs() < 1e-3 && (rot[1] - 0.3).abs() < 1e-3, "{rot:?}");
    }

    #[test]
    fn a_flat_shape_lies_down_and_a_line_is_left_where_it_is() {
        let floor = Static { tris: land_tris((0, 0), &vec![0.0; 65 * 65]) };
        let page = Body { key: "p".into(), points: vec![[0.0, 0.0, 0.0], [20.0, 0.0, 0.0], [0.0, 30.0, 0.0], [20.0, 30.0, 0.0]], pos: [4096.0, 4096.0, 50.0], rot: [0.0; 3], scale: 1.0, vel: [0.0; 3] };
        let out = drop(std::slice::from_ref(&floor), &[page], &Settings::default());
        let z = out.frames.last().unwrap()[0].0[2];
        assert!(out.skipped.is_empty() && z < 2.0 && z > -0.5, "the page lies on the floor: {z}");
        let line = Body { key: "l".into(), points: vec![[0.0, 0.0, 0.0], [1.0, 0.0, 0.0]], pos: [0.0, 0.0, 50.0], rot: [0.0; 3], scale: 1.0, vel: [0.0; 3] };
        let out = drop(&[floor], &[line], &Settings { max_seconds: 0.2, ..Default::default() });
        assert_eq!(out.skipped, vec!["l".to_string()]);
        assert_eq!(out.frames.last().unwrap()[0].0, [0.0, 0.0, 50.0]);
    }

    /// A closed box as triangles, from `lo` to `hi`.
    fn box_tris(lo: [f32; 3], hi: [f32; 3]) -> Vec<[f32; 3]> {
        let c = |i: usize| [if i & 1 == 0 { lo[0] } else { hi[0] }, if i & 2 == 0 { lo[1] } else { hi[1] }, if i & 4 == 0 { lo[2] } else { hi[2] }];
        let faces = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
        faces.iter().flat_map(|f| [c(f[0]), c(f[1]), c(f[2]), c(f[0]), c(f[2]), c(f[3])]).collect()
    }

    #[test]
    fn something_dropped_into_a_tray_rests_inside_it() {
        // A tray 128 across with walls 48 high, 8 thick; a 24-unit crate dropped over its middle.
        let mut tray = box_tris([-64.0, -64.0, 0.0], [64.0, 64.0, 8.0]);
        for (lo, hi) in [([-64.0, -64.0, 0.0], [-56.0, 64.0, 48.0]), ([56.0, -64.0, 0.0], [64.0, 64.0, 48.0]), ([-64.0, -64.0, 0.0], [64.0, -56.0, 48.0]), ([-64.0, 56.0, 0.0], [64.0, 64.0, 48.0])] {
            tray.extend(box_tris(lo, hi));
        }
        let floor = Static { tris: land_tris((0, 0), &vec![0.0; 65 * 65]) };
        let bodies = [
            Body { key: "tray".into(), points: tray, pos: [4096.0, 4096.0, 0.5], rot: [0.0; 3], scale: 1.0, vel: [0.0; 3] },
            Body { key: "c".into(), points: box_tris([-12.0; 3], [12.0; 3]), pos: [4096.0, 4096.0, 150.0], rot: [0.0; 3], scale: 1.0, vel: [0.0; 3] },
        ];
        let t = std::time::Instant::now();
        let out = drop(std::slice::from_ref(&floor), &bodies, &Settings::default());
        let z = out.frames.last().unwrap()[1].0[2];
        eprintln!("hollow: {:?}, crate at {z}", t.elapsed());
        assert!(z < 40.0, "inside the tray, not on a lid over it: {z}");
        // As one hull, it would sit on top.
        let out = drop(&[floor], &bodies, &Settings { hollow: false, ..Default::default() });
        let z = out.frames.last().unwrap()[1].0[2];
        assert!(z > 55.0, "on the hull's lid: {z}");
    }

    #[test]
    fn something_dropped_into_a_tall_narrow_vase_rests_inside_it() {
        // A vase 12 across and 160 tall with walls a quarter unit thick, a 4-unit crate dropped
        // into it. On a 32-voxel grid its inside was two voxels wide and filled in: the crate
        // stood on a lid at 163 (2026-11-18). `grid_for` gives it a finer grid.
        let (w, h, wall) = (6.0, 160.0, 0.25);
        let mut cup = box_tris([-w, -w, 0.0], [w, w, wall]);
        for (lo, hi) in [([-w, -w, 0.0], [-w + wall, w, h]), ([w - wall, -w, 0.0], [w, w, h]), ([-w, -w, 0.0], [w, -w + wall, h]), ([-w, w - wall, 0.0], [w, w, h])] {
            cup.extend(box_tris(lo, hi));
        }
        let floor = Static { tris: land_tris((0, 0), &vec![0.0; 65 * 65]) };
        let bodies = [
            Body { key: "cup".into(), points: cup, pos: [4096.0, 4096.0, 0.5], rot: [0.0; 3], scale: 1.0, vel: [0.0; 3] },
            Body { key: "c".into(), points: box_tris([-2.0; 3], [2.0; 3]), pos: [4096.0, 4096.0, 300.0], rot: [0.0; 3], scale: 1.0, vel: [0.0; 3] },
        ];
        let t = std::time::Instant::now();
        let out = drop(&[floor], &bodies, &Settings::default());
        let z = out.frames.last().unwrap()[1].0[2];
        eprintln!("vase: {:?}, crate at {z}", t.elapsed());
        assert!(z < 100.0, "inside the vase, not on a lid over it: {z}");
    }

    #[test]
    fn a_tall_flat_shape_far_out_falls_too() {
        // A veil (one upright quad, 400 by 1600) far from the middle of the world, over a
        // square with no land: thickened enough to weigh something, it falls to -2048.
        let pts = vec![[0.0, -200.0, 0.0], [0.0, 200.0, 0.0], [0.0, 200.0, 1600.0], [0.0, -200.0, 0.0], [0.0, 200.0, 1600.0], [0.0, -200.0, 1600.0]];
        let b = Body { key: "v".into(), points: pts, pos: [81828.0, 77824.0, 1000.0], rot: [0.0; 3], scale: 1.0, vel: [0.0; 3] };
        let floor = Static { tris: flat_square((9, 9)) };
        let out = drop(&[floor], &[b], &Settings::default());
        let z = out.frames.last().unwrap()[0].0[2];
        assert!(out.skipped.is_empty() && (z + 2048.0).abs() < 20.0, "on the ground: {z}");
    }

    #[test]
    fn the_blacklist_holds_by_mesh_by_type_and_by_size() {
        let b = Blacklist::morrowind();
        assert!(b.holds("meshes\\x\\Ex_hlaalu_b_01.NIF", "STAT", 2000.0).unwrap().contains("x/ex_*"));
        assert!(b.holds("i/in_c_wall_01.nif", "STAT", 300.0).is_some());
        assert!(b.holds("d/door_01.nif", "DOOR", 100.0).unwrap().contains("DOOR"));
        assert!(b.holds("m/misc_crate_01.nif", "STAT", 900.0).unwrap().contains("wide"));
        assert_eq!(b.holds("m/misc_com_bucket_01.nif", "MISC", 30.0), None);
        assert!(glob("a*b?c", "axxbyc") && !glob("a*b?c", "axxbc") && glob("*", "") && !glob("x/ex_*", "i/ex_a"));
    }

    #[test]
    fn a_thrown_body_flies_and_a_blast_scatters_what_it_reaches() {
        let floor = Static { tris: land_tris((0, 0), &vec![0.0; 65 * 65]) };
        let at = |x: f32, y: f32| Body { key: format!("{x},{y}"), points: cube(8.0), pos: [4096.0 + x, 4096.0 + y, 8.5], rot: [0.0; 3], scale: 1.0, vel: [0.0; 3] };
        // Thrown east at 600 units a second: it lands well east of where it started.
        let mut thrown = at(0.0, 0.0);
        thrown.vel = [600.0, 0.0, 300.0];
        let out = drop(std::slice::from_ref(&floor), &[thrown], &Settings::default());
        let x = out.frames.last().unwrap()[0].0[0] - 4096.0;
        assert!(x > 300.0, "thrown 600 a second east: came to rest at +{x}");
        // A blast in the middle of four crates: each goes out its own way; one outside its
        // reach stays put.
        let crates = [at(40.0, 0.0), at(-40.0, 0.0), at(0.0, 40.0), at(0.0, -40.0), at(-700.0, 700.0)];
        let s = Settings { blast: Some(Blast { at: [4096.0, 4096.0, 0.0], radius: 300.0, strength: 900.0 }), ..Default::default() };
        let out = drop(std::slice::from_ref(&floor), &crates, &s);
        let last = out.frames.last().unwrap();
        let moved = |i: usize| {
            let (p, b) = (last[i].0, crates[i].pos);
            [p[0] - b[0], p[1] - b[1]]
        };
        for (i, want) in [(0, [1.0, 0.0]), (1, [-1.0, 0.0]), (2, [0.0, 1.0]), (3, [0.0, -1.0])] {
            let m = moved(i);
            assert!(m[0] * want[0] + m[1] * want[1] > 100.0, "crate {i} pushed away from the blast: {m:?}");
        }
        let far = moved(4);
        assert!(far[0].abs() < 1.0 && far[1].abs() < 1.0, "outside the reach it stays: {far:?}");
        // Without the blast nothing moves.
        let out = drop(&[floor], &crates, &Settings::default());
        assert!((0..5).all(|i| (out.frames.last().unwrap()[i].0[0] - crates[i].pos[0]).abs() < 1.0));
    }

    #[test]
    fn land_quads_are_cut_by_parity() {
        // A square of zeros but for a peak at vertex (1, 0) and one at (0, 1).
        let mut hs = vec![0.0f32; 65 * 65];
        hs[1] = 100.0;
        hs[65] = 300.0;
        let tris = land_tris((0, 0), &hs);
        let has = |t: &[f32; 9], x: f32, y: f32| (0..3).any(|k| t[k * 3] == x && t[k * 3 + 1] == y);
        // Quads are emitted row by row, two triangles each: quad (x, y) is at 2 * (y * 64 + x).
        let cut_through = |x: usize, y: usize, (ax, ay): (f32, f32), (bx, by): (f32, f32)| {
            let k = 2 * (y * 64 + x);
            tris[k..k + 2].iter().all(|t| has(t, ax, ay) && has(t, bx, by))
        };
        // Same parity: from (x, y) to (x+1, y+1). Quads (0, 0) and (1, 1).
        assert!(cut_through(0, 0, (0.0, 0.0), (128.0, 128.0)));
        assert!(cut_through(1, 1, (128.0, 128.0), (256.0, 256.0)));
        // Different parity: from (x+1, y) to (x, y+1). Quads (1, 0) and (0, 1).
        assert!(cut_through(1, 0, (256.0, 0.0), (128.0, 128.0)));
        assert!(cut_through(0, 1, (128.0, 128.0), (0.0, 256.0)));
        // The cut also alternates across the square's edge: quad (63, 0) is odd, (62, 0) even.
        assert!(cut_through(63, 0, (8192.0, 0.0), (8064.0, 128.0)));
        assert!(cut_through(62, 0, (7936.0, 0.0), (8064.0, 128.0)));
    }
}
