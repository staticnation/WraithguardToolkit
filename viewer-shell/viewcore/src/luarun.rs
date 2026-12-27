//! Wraithguard: OpenMW Lua run against the Preview's scene (`ui/src/74_wg_lua.js`).
//!
//! The Lua is the install's own: OpenMW's LuaJIT, loaded at run time from where each
//! platform's build keeps it (never shipped with the viewer) - `lua51.dll` beside
//! `openmw.exe`, `lib/libluajit-5.1.so.2` beside the Linux launcher, `OpenMW.app/Contents/
//! Frameworks/libluajit-5.1.*.dylib` on macOS. Where none is found it is the Lua 5.4 the
//! viewer already embeds (mlua, through luacore's Teal checks).
//!
//! What runs is `luarun.lua`: the OpenMW API over a copy of the scene, driven a frame at a
//! time with JSON in and JSON out. Nothing in it calls back into Rust, so the only C calls
//! made are loading a chunk, calling a global function with a string and reading the
//! string it returns - the same five on LuaJIT and on 5.4, and a script's error never
//! unwinds through a Rust frame.
//!
//! The scripts are OpenMW's built-ins first (`resources/vfs/builtin.omwscripts` and
//! `vfs-mw`'s, the ones that act in a scene) and then the load order's, their text from the
//! data folders over `resources/vfs-mw` over `resources/vfs`, as OpenMW mounts them.

use std::collections::{BTreeMap, HashSet};
use std::ffi::{c_char, c_int, c_void, CString};
use std::path::{Path, PathBuf};

use crate::vfs::Vfs;

/// The OpenMW API in Lua (`luarun.lua`).
/// `luaplay.lua` (what Play mode adds) reads the first one's locals, so the two are one chunk.
pub const PRELUDE: &str = concat!(include_str!("luarun.lua"), "\n", include_str!("luaplay.lua"));
/// OpenMW's Lua API as its definition files give it (`tools/lua_api_surface.py`): the names and
/// documented types the prelude fills in what it does not do itself (`api_fill`).
const OPENMW_API: &str = include_str!("lua_api/openmw.json");
/// MWSE's, the same way (`tools/mwse_api_surface.py`, from MWSE's autocomplete definitions):
/// names, documented types, events and `tes3`'s constants, for MWSE mods (`mwse_env`).
const MWSE_API: &str = include_str!("lua_api/mwse.json");

/// OpenMW's built-in scripts the Preview runs: the ones that act on a scene (AI,
/// activation, use, crimes, music, weather, the world's events, settings storage), the
/// interfaces mods lean on (`I.Combat`, `I.UI`, `I.SkillProgression`,
/// `I.AnimationController`, `I.Settings`), the UI templates mods draw their windows
/// with (`I.MWUI`), and the player's camera, input bindings and console (`I.Camera`,
/// `I.Controls`, `I.GamepadControls`, the input actions; `luarun.lua` keeps what the camera is
/// asked for and the Scripts panel types into the console). OpenMW's menu console
/// (`console/menu.lua`) is left out: the Preview has no main menu.
///
/// OpenMW's own scripts the preview runs. Both spellings of the combat interface: before 0.52
/// one `combat/interface.lua`; from it `interface_local.lua` and `interface_global.lua`, which
/// is where `I.Combat` comes from (Static's 0.52: ten mods and OpenMW's own music and combat
/// scripts stopped at a nil `Combat`). The spellcasting interfaces likewise (`I.SpellCasting`).
pub const BUILTINS: [&str; 39] = [
    "scripts/omw/mwui/init.lua",
    "scripts/omw/settings/global.lua",
    "scripts/omw/settings/player.lua",
    "scripts/omw/activationhandlers.lua",
    "scripts/omw/usehandlers.lua",
    "scripts/omw/worldeventhandlers.lua",
    "scripts/omw/crimes.lua",
    "scripts/omw/ai.lua",
    "scripts/omw/mechanics/animationcontroller.lua",
    "scripts/omw/mechanics/actorcontroller.lua",
    "scripts/omw/mechanics/globalcontroller.lua",
    "scripts/omw/skillhandlers.lua",
    "scripts/omw/playerskillhandlers.lua",
    "scripts/omw/combat/interface.lua",
    "scripts/omw/combat/interface_local.lua",
    "scripts/omw/combat/interface_global.lua",
    "scripts/omw/spellcasting/interface_local.lua",
    "scripts/omw/spellcasting/interface_global.lua",
    "scripts/omw/spellcasting/local.lua",
    "scripts/omw/spellcasting/global.lua",
    // `I.Projectiles` (its TYPES), which OpenMW's spellcasting script reads.
    "scripts/omw/mechanics/projectiles.lua",
    "scripts/omw/combat/local.lua",
    "scripts/omw/combat/global.lua",
    "scripts/omw/ui.lua",
    "scripts/omw/music/actor.lua",
    "scripts/omw/music/music.lua",
    "scripts/omw/weather.lua",
    "scripts/omw/cellhandlers.lua",
    // The player's camera and input: their settings groups (menu scripts, for the defaults),
    // the actions and triggers, `I.Controls`, `I.Camera` and `I.GamepadControls`.
    "scripts/omw/camera/settings.lua",
    "scripts/omw/input/settings.lua",
    "scripts/omw/input/playercontrols.lua",
    "scripts/omw/camera/camera.lua",
    "scripts/omw/input/actionbindings.lua",
    "scripts/omw/input/smoothmovement.lua",
    "scripts/omw/input/gamepadcontrols.lua",
    "scripts/omw/mechanics/playercontroller.lua",
    // The Lua console: the player's and the global context, and the one `luas` adds to an object.
    "scripts/omw/console/player.lua",
    "scripts/omw/console/global.lua",
    "scripts/omw/console/local.lua",
];

/* ---- the scene's collision, for nearby.castRay ------------------------------------------ */

/// One object's collision as the scene places it: its triangles in world units.
pub struct Shape {
    pub tris: Vec<[f32; 9]>,
    lo: [f32; 3],
    hi: [f32; 3],
    pub enabled: bool,
    /// OpenMW's collision type (`nearby.COLLISION_TYPE`): World 1, Door 2, Actor 4.
    pub kind: u32,
}

/// `nearby.COLLISION_TYPE` as OpenMW has it.
pub mod collision_type {
    pub const WORLD: u32 = 1;
    pub const DOOR: u32 = 2;
    pub const ACTOR: u32 = 4;
    pub const HEIGHT_MAP: u32 = 8;
    pub const WATER: u32 = 32;
    /// What a cast hits when it does not say: World, Door, Actor and HeightMap.
    pub const DEFAULT: u32 = 15;
    /// The collision type of an object by its record's tag.
    pub fn of_tag(tag: &str) -> u32 {
        match tag {
            "DOOR" => DOOR,
            "NPC_" | "CREA" => ACTOR,
            _ => WORLD,
        }
    }
}

/// What a ray can hit: the objects' collision shapes (by key) and, outside, the land.
#[derive(Default)]
pub struct Collider {
    pub shapes: std::collections::HashMap<String, Shape>,
    /// The land's heights by grid, the engine's own (`World::lands`): a square with none is
    /// flat at -2048, as OpenMW has it.
    pub world: Option<std::sync::Arc<crate::world::World>>,
    /// Whether the player is outside (the land is there to hit).
    pub exterior: bool,
    /// The water's height where there is water: the sea outside (0); an interior's own,
    /// when it has water.
    pub water: Option<f64>,
    /// The land's heights by grid when there is no `world` (the Lua worker: the program sends
    /// it the squares around the player, `apply`).
    pub lands: std::collections::HashMap<(i32, i32), Vec<f32>>,
    /// Each model's collision triangles in its own units, as sent (`apply`), placed per object.
    pub models: std::collections::HashMap<String, std::sync::Arc<Vec<[f32; 3]>>>,
}

/// The scene's collision (one Lua at a time, as the runner).
pub static COLLIDER: std::sync::Mutex<Option<Collider>> = std::sync::Mutex::new(None);


/// f32s as base64 (little-endian), the collision's numbers on the Lua worker's line.
pub fn f32s_b64(v: &[f32]) -> String {
    const A: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let bytes: Vec<u8> = v.iter().flat_map(|x| x.to_le_bytes()).collect();
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for c in bytes.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        for i in 0..4 {
            if i <= c.len() {
                out.push(A[(n >> (18 - 6 * i) & 63) as usize] as char);
            } else {
                out.push('=');
            }
        }
    }
    out
}

fn b64_f32s(s: &str) -> Option<Vec<f32>> {
    let b = crate::json::base64_decode(s)?;
    Some(b.as_chunks::<4>().0.iter().map(|c| f32::from_le_bytes(*c)).collect())
}

impl Shape {
    /// `tris` in the mesh's own units (three vertices a triangle), placed by `m` (3x4, rows,
    /// the renderer's matrix) and `origin` (the scene's, added to x and y).
    pub fn placed(tris: &[[f32; 3]], m: &[f32; 12], origin: [f32; 2], enabled: bool) -> Shape {
        let mut lo = [f32::MAX; 3];
        let mut hi = [f32::MIN; 3];
        let tr = |v: &[f32; 3]| -> [f32; 3] {
            [
                m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3] + origin[0],
                m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7] + origin[1],
                m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11],
            ]
        };
        let mut out = Vec::with_capacity(tris.len() / 3);
        for t in tris.chunks_exact(3) {
            let (a, b, c) = (tr(&t[0]), tr(&t[1]), tr(&t[2]));
            for p in [a, b, c] {
                for k in 0..3 {
                    lo[k] = lo[k].min(p[k]);
                    hi[k] = hi[k].max(p[k]);
                }
            }
            out.push([a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]]);
        }
        Shape { tris: out, lo, hi, enabled, kind: collision_type::WORLD }
    }
}

/// Where a ray from `a` to `b` first meets: `(point, normal, key)` - the key of the object
/// hit, `None` for the land.
pub type Hit = ([f64; 3], [f64; 3], Option<String>);

impl Collider {
    /// What changed, as the program sends it to the Lua worker (`luaproc`, `{"t":"col"}`), so the
    /// worker casts its rays itself (Static 2026-11-23: one round trip a ray was the cost):
    /// `exterior`, `water` (null: none), `models: {model: base64 f32 triangles}`, `objects: {key:
    /// false | {enabled} | {model, m: [12], origin: [x, y], enabled, kind}}`, `lands: [[gx, gy,
    /// base64 65x65 heights]]`.
    pub fn apply(&mut self, v: &serde_json::Value) {
        if let Some(e) = v.get("exterior").and_then(|x| x.as_bool()) {
            self.exterior = e;
        }
        if let Some(w) = v.get("water") {
            self.water = w.as_f64();
        }
        for (m, t) in v.get("models").and_then(|x| x.as_object()).into_iter().flatten() {
            if let Some(f) = t.as_str().and_then(b64_f32s) {
                self.models.insert(m.clone(), std::sync::Arc::new(f.as_chunks::<3>().0.to_vec()));
            }
        }
        for (k, o) in v.get("objects").and_then(|x| x.as_object()).into_iter().flatten() {
            if o.is_boolean() {
                self.shapes.remove(k);
                continue;
            }
            let enabled = o.get("enabled").and_then(|x| x.as_bool()).unwrap_or(true);
            let model = o.get("model").and_then(|x| x.as_str());
            let m = o.get("m").and_then(|x| x.as_array());
            match (model.and_then(|m| self.models.get(m)).cloned(), m) {
                (Some(tris), Some(m)) => {
                    let mut mm = [0f32; 12];
                    for (i, x) in m.iter().take(12).enumerate() {
                        mm[i] = x.as_f64().unwrap_or(0.0) as f32;
                    }
                    let og = o.get("origin").and_then(|x| x.as_array());
                    let at = |i: usize| og.and_then(|g| g.get(i)).and_then(|x| x.as_f64()).unwrap_or(0.0) as f32;
                    let mut sh = Shape::placed(&tris, &mm, [at(0), at(1)], enabled);
                    sh.kind = o.get("kind").and_then(|x| x.as_u64()).map_or(collision_type::WORLD, |k| k as u32);
                    self.shapes.insert(k.clone(), sh);
                }
                _ if model.is_some() => {
                    self.shapes.remove(k);
                }
                _ => {
                    if let Some(sh) = self.shapes.get_mut(k) {
                        sh.enabled = enabled;
                    }
                }
            }
        }
        for l in v.get("lands").and_then(|x| x.as_array()).into_iter().flatten() {
            let g = |i: usize| l.get(i).and_then(|x| x.as_i64()).unwrap_or(0) as i32;
            if let Some(h) = l.get(2).and_then(|x| x.as_str()).and_then(b64_f32s) {
                self.lands.insert((g(0), g(1)), h);
            }
        }
    }

    /// What the ray meets first, of the collision types in `mask` (`collision_type`).
    pub fn cast(&self, a: [f64; 3], b: [f64; 3], ignore: Option<&str>, mask: u32) -> Option<Hit> {
        let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        let len = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
        if len < 1e-6 {
            return None;
        }
        let mut best: Option<(f64, [f64; 3], Option<String>)> = None;
        for (k, s) in &self.shapes {
            if !s.enabled || s.kind & mask == 0 || Some(k.as_str()) == ignore || !box_hit(a, d, s.lo, s.hi) {
                continue;
            }
            for t in &s.tris {
                if let Some((u, n)) = tri_hit(a, d, t) {
                    if u <= 1.0 && best.as_ref().is_none_or(|b| u < b.0) {
                        best = Some((u, n, Some(k.clone())));
                    }
                }
            }
        }
        if self.exterior && mask & collision_type::HEIGHT_MAP != 0 {
            if let Some((u, n)) = self.land_hit(a, d, best.as_ref().map_or(1.0, |b| b.0)) {
                best = Some((u, n, None));
            }
        }
        // The water's surface, from either side.
        if let Some(w) = self.water.filter(|_| mask & collision_type::WATER != 0) {
            if d[2].abs() > 1e-9 {
                let u = (w - a[2]) / d[2];
                if (0.0..=1.0).contains(&u) && best.as_ref().is_none_or(|b| u < b.0) {
                    best = Some((u, [0.0, 0.0, if d[2] < 0.0 { 1.0 } else { -1.0 }], None));
                }
            }
        }
        best.map(|(u, n, k)| ([a[0] + d[0] * u, a[1] + d[1] * u, a[2] + d[2] * u], n, k))
    }

    /// The land's height at a point, -2048 where a square has no land. Land quads are cut by
    /// checkerboard parity, as both Morrowind.exe and the Construction Set build them: a quad
    /// whose x and y indices are both even or both odd is cut from (x, y) to (x+1, y+1); any
    /// other quad from (x+1, y) to (x, y+1). A square is 64 quads wide, so the pattern is one
    /// checkerboard across squares and the local index has the parity.
    pub fn ground(&self, x: f64, y: f64) -> f64 {
        const CELL: f64 = 8192.0;
        const N: usize = 65;
        let (gx, gy) = ((x / CELL).floor() as i32, (y / CELL).floor() as i32);
        let heights: &[f32] = match self.world.as_ref().and_then(|w| w.lands.get(&(gx, gy))) {
            Some(l) => &l.heights[..],
            None => match self.lands.get(&(gx, gy)) {
                Some(h) if h.len() >= N * N => h,
                _ => return -2048.0,
            },
        };
        let step = CELL / (N - 1) as f64;
        let fx = ((x - gx as f64 * CELL) / step).clamp(0.0, (N - 1) as f64 - 1e-3);
        let fy = ((y - gy as f64 * CELL) / step).clamp(0.0, (N - 1) as f64 - 1e-3);
        let (x0, y0) = (fx.floor() as usize, fy.floor() as usize);
        let (tx, ty) = (fx - x0 as f64, fy - y0 as f64);
        let h = |x: usize, y: usize| heights[y * N + x] as f64;
        if (x0 + y0) % 2 == 0 {
            if tx >= ty {
                h(x0, y0) * (1.0 - tx) + h(x0 + 1, y0) * (tx - ty) + h(x0 + 1, y0 + 1) * ty
            } else {
                h(x0, y0) * (1.0 - ty) + h(x0, y0 + 1) * (ty - tx) + h(x0 + 1, y0 + 1) * tx
            }
        } else if tx + ty <= 1.0 {
            h(x0, y0) * (1.0 - tx - ty) + h(x0 + 1, y0) * tx + h(x0, y0 + 1) * ty
        } else {
            h(x0 + 1, y0 + 1) * (tx + ty - 1.0) + h(x0, y0 + 1) * (1.0 - tx) + h(x0 + 1, y0) * (1.0 - ty)
        }
    }

    /// The land along the ray, up to `limit` of it: stepped at most 32 units at a time, the
    /// crossing then halved down to a hundredth of a unit.
    fn land_hit(&self, a: [f64; 3], d: [f64; 3], limit: f64) -> Option<(f64, [f64; 3])> {
        let len = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
        let at = |u: f64| [a[0] + d[0] * u, a[1] + d[1] * u, a[2] + d[2] * u];
        let above = |u: f64| { let p = at(u); p[2] - self.ground(p[0], p[1]) };
        if above(0.0) < 0.0 {
            return None;
        }
        let n = ((len * limit) / 32.0).ceil().max(1.0) as usize;
        let mut prev = 0.0;
        for i in 1..=n {
            let u = limit * i as f64 / n as f64;
            if above(u) < 0.0 {
                let (mut lo, mut hi) = (prev, u);
                for _ in 0..24 {
                    let mid = (lo + hi) / 2.0;
                    if above(mid) < 0.0 { hi = mid } else { lo = mid }
                }
                let p = at(hi);
                let e = 16.0;
                let (gx0, gx1) = (self.ground(p[0] - e, p[1]), self.ground(p[0] + e, p[1]));
                let (gy0, gy1) = (self.ground(p[0], p[1] - e), self.ground(p[0], p[1] + e));
                let nn = [-(gx1 - gx0) / (2.0 * e), -(gy1 - gy0) / (2.0 * e), 1.0];
                let l = (nn[0] * nn[0] + nn[1] * nn[1] + 1.0).sqrt();
                return Some((hi, [nn[0] / l, nn[1] / l, nn[2] / l]));
            }
            prev = u;
        }
        None
    }
}

fn box_hit(a: [f64; 3], d: [f64; 3], lo: [f32; 3], hi: [f32; 3]) -> bool {
    let (mut t0, mut t1) = (0.0f64, 1.0f64);
    for k in 0..3 {
        let (l, h) = (lo[k] as f64 - 1e-3, hi[k] as f64 + 1e-3);
        if d[k].abs() < 1e-12 {
            if a[k] < l || a[k] > h {
                return false;
            }
            continue;
        }
        let (mut n, mut f) = ((l - a[k]) / d[k], (h - a[k]) / d[k]);
        if n > f {
            std::mem::swap(&mut n, &mut f);
        }
        t0 = t0.max(n);
        t1 = t1.min(f);
        if t0 > t1 {
            return false;
        }
    }
    true
}

/// Möller-Trumbore: where along `d` (0..1 of it) the ray from `a` meets the triangle, and
/// the triangle's normal facing the ray.
fn tri_hit(a: [f64; 3], d: [f64; 3], t: &[f32; 9]) -> Option<(f64, [f64; 3])> {
    let v = |i: usize| [t[i * 3] as f64, t[i * 3 + 1] as f64, t[i * 3 + 2] as f64];
    let (p0, p1, p2) = (v(0), v(1), v(2));
    let sub = |x: [f64; 3], y: [f64; 3]| [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
    let cross = |x: [f64; 3], y: [f64; 3]| [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    let dot = |x: [f64; 3], y: [f64; 3]| x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    let (e1, e2) = (sub(p1, p0), sub(p2, p0));
    let p = cross(d, e2);
    let det = dot(e1, p);
    if det.abs() < 1e-12 {
        return None;
    }
    let inv = 1.0 / det;
    let s = sub(a, p0);
    let u = dot(s, p) * inv;
    if !(0.0..=1.0).contains(&u) {
        return None;
    }
    let q = cross(s, e1);
    let w = dot(d, q) * inv;
    if w < 0.0 || u + w > 1.0 {
        return None;
    }
    let tt = dot(e2, q) * inv;
    if tt < 0.0 {
        return None;
    }
    let mut n = cross(e1, e2);
    let l = dot(n, n).sqrt().max(1e-12);
    if dot(n, d) > 0.0 {
        n = [-n[0], -n[1], -n[2]];
    }
    Some((tt, [n[0] / l, n[1] / l, n[2] / l]))
}

/// The ray the Lua asks for (`__wg_ray`), against the scene's collision: the types in
/// `mask` (`collision_type`).
pub fn ray(a: [f64; 3], b: [f64; 3], ignore: Option<&str>, mask: u32) -> Option<Hit> {
    let g = COLLIDER.lock().ok()?;
    g.as_ref()?.cast(a, b, ignore, mask)
}

/// Wraithguard: who answers `__wg_record(kinds, id)` - a record of the load order by id, as
/// OpenMW's Lua gives it (`luarec`), JSON. In the worker, a question to the program over the
/// pipe (`luaproc::serve`); in a test, whatever the test sets. Nothing: the scripts get nil.
pub type RecordAsk = Box<dyn FnMut(&str, &str) -> Option<String> + Send>;
pub static RECORD_ASK: std::sync::Mutex<Option<RecordAsk>> = std::sync::Mutex::new(None);

/// A record of the load order (`RECORD_ASK`): `kinds` the four-letter tags, comma-separated.
pub fn record(kinds: &str, id: &str) -> Option<String> {
    let mut g = RECORD_ASK.lock().ok()?;
    let f = g.as_mut()?;
    f(kinds, id)
}

type St = *mut c_void;

/// The install's LuaJIT, its five calls (Lua 5.1's C API).
struct Jit {
    _lib: libloading::Library,
    l: St,
    loadbuffer: unsafe extern "C" fn(St, *const c_char, usize, *const c_char) -> c_int,
    pcall: unsafe extern "C" fn(St, c_int, c_int, c_int) -> c_int,
    getfield: unsafe extern "C" fn(St, c_int, *const c_char),
    pushlstring: unsafe extern "C" fn(St, *const c_char, usize),
    tolstring: unsafe extern "C" fn(St, c_int, *mut usize) -> *const c_char,
    settop: unsafe extern "C" fn(St, c_int),
    close: unsafe extern "C" fn(St),
}

const LUA_GLOBALSINDEX: c_int = -10002;

/// The calls `__wg_ray` makes on the LuaJIT it is registered in (set each time one opens).
#[derive(Clone, Copy)]
struct RayFns {
    gettop: unsafe extern "C" fn(St) -> c_int,
    type_: unsafe extern "C" fn(St, c_int) -> c_int,
    tonumber: unsafe extern "C" fn(St, c_int) -> f64,
    tolstring: unsafe extern "C" fn(St, c_int, *mut usize) -> *const c_char,
    pushnumber: unsafe extern "C" fn(St, f64),
    pushlstring: unsafe extern "C" fn(St, *const c_char, usize),
}
static RAY_FNS: std::sync::Mutex<Option<RayFns>> = std::sync::Mutex::new(None);

/// `__wg_ray(x1, y1, z1, x2, y2, z2 [, ignore [, mask]])` on LuaJIT: nothing on a miss, else the
/// point, the normal and the key of what was hit (nothing more for the land). It never
/// raises a Lua error, so nothing unwinds through it.
unsafe extern "C" fn ray_c(l: St) -> c_int {
    let Some(f) = RAY_FNS.lock().ok().and_then(|g| *g) else { return 0 };
    let got = std::panic::catch_unwind(|| {
        // SAFETY: called by Lua with its own state; indexes within the arguments given.
        unsafe {
            let n = (f.gettop)(l);
            let num = |i: c_int| (f.tonumber)(l, i);
            let ignore = if n >= 7 && (f.type_)(l, 7) == 4 {
                let mut len = 0usize;
                let p = (f.tolstring)(l, 7, &mut len);
                (!p.is_null()).then(|| String::from_utf8_lossy(std::slice::from_raw_parts(p as *const u8, len)).into_owned())
            } else {
                None
            };
            let mask = if n >= 8 && (f.type_)(l, 8) == 3 { num(8) as u32 } else { collision_type::DEFAULT };
            ray([num(1), num(2), num(3)], [num(4), num(5), num(6)], ignore.as_deref(), mask)
        }
    });
    let Ok(Some((p, nrm, key))) = got else { return 0 };
    // SAFETY: pushes onto the same state; Lua makes room for a C function's results.
    unsafe {
        for x in p.iter().chain(nrm.iter()) {
            (f.pushnumber)(l, *x);
        }
        match key {
            Some(k) => {
                (f.pushlstring)(l, k.as_ptr() as *const c_char, k.len());
                7
            }
            None => 6,
        }
    }
}

/// `__wg_record(kinds, id)` on LuaJIT: the record's JSON, or nothing.
unsafe extern "C" fn record_c(l: St) -> c_int {
    let Some(f) = RAY_FNS.lock().ok().and_then(|g| *g) else { return 0 };
    let got = std::panic::catch_unwind(|| {
        // SAFETY: called by Lua with its own state; indexes within the arguments given.
        unsafe {
            let s = |i: c_int| -> Option<String> {
                if (f.gettop)(l) < i || (f.type_)(l, i) != 4 {
                    return None;
                }
                let mut len = 0usize;
                let p = (f.tolstring)(l, i, &mut len);
                (!p.is_null()).then(|| String::from_utf8_lossy(std::slice::from_raw_parts(p as *const u8, len)).into_owned())
            };
            record(&s(1)?, &s(2)?)
        }
    });
    let Ok(Some(j)) = got else { return 0 };
    // SAFETY: pushes onto the same state; Lua makes room for a C function's result.
    unsafe { (f.pushlstring)(l, j.as_ptr() as *const c_char, j.len()) };
    1
}

impl Jit {
    fn open(path: &Path) -> Result<Jit, String> {
        // SAFETY: OpenMW's own LuaJIT; the symbols are Lua 5.1's C API, called with its types.
        unsafe {
            let lib = libloading::Library::new(path).map_err(|e| format!("{}: {e}", path.display()))?;
            macro_rules! sym {
                ($n:literal) => {
                    *lib.get($n).map_err(|e| format!("{}: {e}", path.display()))?
                };
            }
            let newstate: unsafe extern "C" fn() -> St = sym!(b"luaL_newstate\0");
            let openlibs: unsafe extern "C" fn(St) = sym!(b"luaL_openlibs\0");
            let pushcclosure: unsafe extern "C" fn(St, unsafe extern "C" fn(St) -> c_int, c_int) = sym!(b"lua_pushcclosure\0");
            let setfield: unsafe extern "C" fn(St, c_int, *const c_char) = sym!(b"lua_setfield\0");
            let fns = RayFns {
                gettop: sym!(b"lua_gettop\0"),
                type_: sym!(b"lua_type\0"),
                tonumber: sym!(b"lua_tonumber\0"),
                tolstring: sym!(b"lua_tolstring\0"),
                pushnumber: sym!(b"lua_pushnumber\0"),
                pushlstring: sym!(b"lua_pushlstring\0"),
            };
            let jit = Jit {
                loadbuffer: sym!(b"luaL_loadbuffer\0"),
                pcall: sym!(b"lua_pcall\0"),
                getfield: sym!(b"lua_getfield\0"),
                pushlstring: sym!(b"lua_pushlstring\0"),
                tolstring: sym!(b"lua_tolstring\0"),
                settop: sym!(b"lua_settop\0"),
                close: sym!(b"lua_close\0"),
                l: newstate(),
                _lib: lib,
            };
            if jit.l.is_null() {
                return Err("LuaJIT could not make a state".into());
            }
            openlibs(jit.l);
            if let Ok(mut g) = RAY_FNS.lock() {
                *g = Some(fns);
            }
            pushcclosure(jit.l, ray_c, 0);
            setfield(jit.l, LUA_GLOBALSINDEX, c"__wg_ray".as_ptr());
            pushcclosure(jit.l, record_c, 0);
            setfield(jit.l, LUA_GLOBALSINDEX, c"__wg_record".as_ptr());
            Ok(jit)
        }
    }

    /// The string at the top of the stack (popped).
    unsafe fn take_string(&self) -> String {
        let mut n = 0usize;
        let p = unsafe { (self.tolstring)(self.l, -1, &mut n) };
        let s = if p.is_null() { String::new() } else { String::from_utf8_lossy(unsafe { std::slice::from_raw_parts(p as *const u8, n) }).into_owned() };
        unsafe { (self.settop)(self.l, -2) };
        s
    }

    fn exec(&mut self, code: &str, name: &str) -> Result<(), String> {
        let name = CString::new(format!("={name}")).unwrap_or_default();
        // SAFETY: a live state; the chunk is pushed, then called with no arguments.
        unsafe {
            if (self.loadbuffer)(self.l, code.as_ptr() as *const c_char, code.len(), name.as_ptr()) != 0 {
                return Err(self.take_string());
            }
            if (self.pcall)(self.l, 0, 0, 0) != 0 {
                return Err(self.take_string());
            }
        }
        Ok(())
    }

    fn call(&mut self, func: &str, arg: &str) -> Result<String, String> {
        let f = CString::new(func).map_err(|e| e.to_string())?;
        // SAFETY: a live state; one string argument, one result, both left balanced.
        unsafe {
            (self.getfield)(self.l, LUA_GLOBALSINDEX, f.as_ptr());
            (self.pushlstring)(self.l, arg.as_ptr() as *const c_char, arg.len());
            if (self.pcall)(self.l, 1, 1, 0) != 0 {
                return Err(self.take_string());
            }
            Ok(self.take_string())
        }
    }
}

impl Drop for Jit {
    fn drop(&mut self) {
        // SAFETY: the state is this struct's own and closed once, before the library unloads.
        unsafe { (self.close)(self.l) }
    }
}

enum Vm {
    Jit(Jit),
    Lua54(mlua::Lua),
}

/// A running Lua: the scripts started, a frame at a time after.
pub struct Runner {
    vm: Vm,
    /// What runs the scripts, for the panel: `LuaJIT (path)` or `Lua 5.4 (built in)`.
    pub backend: String,
}

// SAFETY: the state is only ever used behind the caller's lock, one thread at a time.
unsafe impl Send for Runner {}

impl Runner {
    /// A Lua with the prelude loaded: the install's LuaJIT when `jit` is found and opens,
    /// else Lua 5.4. `force_54` skips the LuaJIT (tests of the fallback).
    pub fn new(jit: Option<&Path>, force_54: bool) -> Result<Runner, String> {
        let mut why = String::new();
        if let (Some(p), false) = (jit, force_54) {
            match Jit::open(p) {
                Ok(mut j) => {
                    j.exec(PRELUDE, "wg_luarun")?;
                    let mut r = Runner { vm: Vm::Jit(j), backend: format!("LuaJIT ({})", p.display()) };
                    r.call("__wg_api", OPENMW_API)?;
                    r.call("__wg_mwse_api", MWSE_API)?;
                    return Ok(r);
                }
                Err(e) => why = format!(" - the install's LuaJIT did not open: {e}"),
            }
        }
        // The prelude's count hook (limits on mod scripts) is `debug.sethook`, so this state has the
        // debug library; the scripts' sandbox is made of an allow-list that leaves it out.
        // SAFETY: `debug` is the standard library mlua keeps out of `Lua::new` only because it can be
        // misused; nothing here calls into it except the prelude's `sethook`.
        let lua = unsafe { mlua::Lua::unsafe_new_with(mlua::StdLib::ALL, mlua::LuaOptions::default()) };
        let rayf = lua
            .create_function(|lua, (x1, y1, z1, x2, y2, z2, ig, mask): (f64, f64, f64, f64, f64, f64, Option<String>, Option<f64>)| {
                let mut out = mlua::MultiValue::new();
                let mask = mask.map_or(collision_type::DEFAULT, |m| m as u32);
                if let Some((p, n, k)) = ray([x1, y1, z1], [x2, y2, z2], ig.as_deref(), mask) {
                    for x in p.iter().chain(n.iter()) {
                        out.push_back(mlua::Value::Number(*x));
                    }
                    if let Some(k) = k {
                        out.push_back(mlua::Value::String(lua.create_string(&k)?));
                    }
                }
                Ok(out)
            })
            .map_err(|e| e.to_string())?;
        lua.globals().set("__wg_ray", rayf).map_err(|e| e.to_string())?;
        let recf = lua.create_function(|_, (kinds, id): (String, String)| Ok(record(&kinds, &id))).map_err(|e| e.to_string())?;
        lua.globals().set("__wg_record", recf).map_err(|e| e.to_string())?;
        lua.load(PRELUDE).set_name("=wg_luarun").exec().map_err(|e| e.to_string())?;
        let mut r = Runner { vm: Vm::Lua54(lua), backend: format!("Lua 5.4 (built in){why}") };
        r.call("__wg_api", OPENMW_API)?;
        r.call("__wg_mwse_api", MWSE_API)?;
        Ok(r)
    }

    /// One of the prelude's entry points (`__wg_start`, `__wg_step`): JSON in, JSON out.
    pub fn call(&mut self, func: &str, arg: &str) -> Result<String, String> {
        match &mut self.vm {
            Vm::Jit(j) => j.call(func, arg),
            Vm::Lua54(lua) => {
                let f: mlua::Function = lua.globals().get(func).map_err(|e| e.to_string())?;
                f.call::<String>(arg).map_err(|e| e.to_string())
            }
        }
    }
}

/// Where the install keeps its LuaJIT, from its `resources` folder: Windows, Linux and
/// macOS builds of OpenMW each have it in a place of their own.
pub fn find_luajit(resources: &Path) -> Option<PathBuf> {
    let install = resources.parent()?;
    let mut tries = vec![
        install.join("lua51.dll"),
        install.join("lib").join("libluajit-5.1.so.2"),
        install.join("libluajit-5.1.so.2"),
    ];
    // macOS: OpenMW.app/Contents/Resources/resources -> Contents/Frameworks.
    for up in [install.parent(), Some(install)].into_iter().flatten() {
        if let Ok(dir) = std::fs::read_dir(up.join("Frameworks")) {
            let mut found: Vec<PathBuf> = dir
                .flatten()
                .map(|e| e.path())
                .filter(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with("libluajit") && n.ends_with(".dylib")))
                .collect();
            found.sort();
            tries.extend(found);
        }
    }
    tries.into_iter().find(|p| p.is_file())
}

/// A file's text from the data folders, else `resources/vfs-mw`, else `resources/vfs` (the
/// order OpenMW mounts them in: the data folders win).
pub fn read_script(vfs: &Vfs, resources: Option<&Path>, path: &str) -> Option<String> {
    let p = path.replace('\\', "/");
    if let Some(t) = crate::luascan::source(vfs, &p) {
        return Some(t);
    }
    let r = resources?;
    for sub in ["vfs-mw", "vfs"] {
        if let Some(t) = read_ci(&r.join(sub), &p) {
            return Some(t);
        }
    }
    None
}

/// A file under `root` by a path whose case may not match the disk's.
fn read_ci(root: &Path, rel: &str) -> Option<String> {
    let mut at = root.to_path_buf();
    for part in rel.split('/').filter(|s| !s.is_empty()) {
        let exact = at.join(part);
        at = if exact.exists() {
            exact
        } else {
            std::fs::read_dir(&at).ok()?.flatten().find(|e| e.file_name().to_string_lossy().eq_ignore_ascii_case(part))?.path()
        };
    }
    std::fs::read(&at).ok().map(|b| luacore::scan::text_of(&b))
}

/// The modules a script reads by a constant name (`require('a.b')`, `require "a.b"`): their
/// paths, `a/b.lua` and `a/b/init.lua`. openmw.* packages are the prelude's own.
pub fn required(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut rest = text;
    while let Some(i) = rest.find("require") {
        let after = &rest[i + 7..];
        let before_ok = i == 0 || !rest.as_bytes()[i - 1].is_ascii_alphanumeric() && rest.as_bytes()[i - 1] != b'_';
        rest = after;
        if !before_ok {
            continue;
        }
        let t = after.trim_start().trim_start_matches('(').trim_start();
        let Some(q) = t.chars().next().filter(|c| *c == '"' || *c == '\'') else { continue };
        let Some(end) = t[1..].find(q) else { continue };
        let name = &t[1..1 + end];
        if name == "openmw" || name.starts_with("openmw.") || name.is_empty() {
            continue;
        }
        let base = name.replace('.', "/");
        out.push(format!("{base}.lua"));
        out.push(format!("{base}/init.lua"));
    }
    out
}

/// The start message with a mod the page made added (Tools → HTN AI's run on FluadHTN, Static
/// 2026-11-23): its files as sources and every module they require from the data folders (FluadHTN
/// itself, from the copy installed), its scripts registered, and `tableExt` (Rubic0n's table
/// functions, for an engine without them) when asked.
pub fn start_with_extra(start: &str, vfs: &Vfs, files: &[(String, String)], scripts: &[(String, Vec<String>)], table_ext: bool) -> String {
    let Ok(mut v) = serde_json::from_str::<serde_json::Value>(start) else { return start.to_string() };
    let mut want: Vec<String> = Vec::new();
    {
        let Some(src) = v.get_mut("sources").and_then(|s| s.as_object_mut()) else { return start.to_string() };
        for (p, t) in files {
            let k = p.replace('\\', "/").to_ascii_lowercase();
            want.extend(required(t));
            src.insert(k, serde_json::Value::String(t.clone()));
        }
        let mut seen = 0;
        while let Some(w) = want.pop() {
            seen += 1;
            if seen > 5000 {
                break;
            }
            let k = w.to_ascii_lowercase();
            if src.contains_key(&k) {
                continue;
            }
            if let Some(t) = read_script(vfs, None, &k) {
                want.extend(required(&t));
                src.insert(k, serde_json::Value::String(t));
            }
        }
    }
    if let Some(list) = v.get_mut("scripts").and_then(|s| s.as_array_mut()) {
        for (p, f) in scripts {
            list.retain(|s| !s["path"].as_str().is_some_and(|q| q.eq_ignore_ascii_case(p)));
            list.push(serde_json::json!({"path": p, "flags": f}));
        }
    }
    if table_ext {
        v["tableExt"] = serde_json::Value::Bool(true);
    }
    v.to_string()
}

/// What `__wg_start` takes: the built-ins and the load order's scripts (built-ins first),
/// every script's and module's text, the music files (for OpenMW's playlists) and the
/// weather names. `registered` is the load order's (`luascan::registered`).
/// The `core.API_REVISION` the scripts are given: the install's, by the version in its
/// `resources/version` (OpenMW writes the release there; the revision is the release's,
/// `luacore::api`), else the newest release's. Scripts compare it to refuse an old OpenMW
/// (`NGarde`: "API_REVISION 100 is less than minimum 129"), so a guess too low stops them.
pub fn api_revision(resources: Option<&Path>) -> i64 {
    let version = resources
        .and_then(|r| std::fs::read_to_string(r.join("version")).ok())
        .and_then(|t| t.lines().next().map(|l| l.trim().to_string()))
        .filter(|v| !v.is_empty());
    let r = luacore::api::for_version(version.as_deref()).revision;
    if r > 0 { r } else { luacore::api::for_version(None).revision }
}

/// The entry of `start_json`'s `off` that turns every OpenMW built-in off at once.
pub const OFF_BUILTINS: &str = "@builtins";
/// The main.lua's MWSE starts, of `files` (lowercase, `/`, sorted): one in each mod's folder,
/// none inside the folder of another.
/// The game's difficulty as OpenMW's `settings.cfg` sets it (`[Game] difficulty`, -100 to 100;
/// 0 where it is not set), for `core.getGameDifficulty`. `None` off an OpenMW setup.
pub fn game_difficulty(order_file: &Path) -> Option<i64> {
    if !crate::luascan::is_openmw_cfg(order_file) {
        return None;
    }
    let text = crate::models::settings_cfg_path(order_file).and_then(|p| gardenfell_bytes::codepage::read_text(&p).ok()).unwrap_or_default();
    Some(difficulty_of(&text))
}

/// `[Game] difficulty` of a `settings.cfg`'s text, clamped as OpenMW clamps it.
pub fn difficulty_of(settings: &str) -> i64 {
    let sec = gardenfell_bytes::ini::section(settings, "Game");
    gardenfell_bytes::ini::lookup(&sec, "difficulty").and_then(|v| v.trim().parse::<f64>().ok()).map_or(0, |v| (v as i64).clamp(-500, 500))
}

/// The start message with the difficulty in it (`core.getGameDifficulty`).
pub fn with_difficulty(start: &str, difficulty: Option<i64>) -> String {
    match difficulty {
        Some(d) if start.starts_with('{') && start.len() > 2 => format!("{{\"difficulty\":{d},{}", &start[1..]),
        _ => start.to_string(),
    }
}

/// The start message with a Play session's state in it (`state`: the page's first frame, with
/// `play` and what the scripts saved) and OpenMW's magic effect ids by the game's index, which
/// the page's effects are sent by (`luaplay.lua`).
pub fn with_state(start: &str, state: Option<&serde_json::Value>) -> String {
    match state.and_then(|s| s.as_object()) {
        Some(s) if start.starts_with('{') && start.len() > 2 => {
            let mut s = s.clone();
            s.insert("effectIds".into(), serde_json::json!(crate::luarec::EFFECTS.as_slice()));
            format!("{{\"state\":{},{}", serde_json::Value::Object(s), &start[1..])
        }
        _ => start.to_string(),
    }
}

pub fn mwse_mains(files: &[String]) -> Vec<String> {
    let dirs: Vec<&str> = files.iter().filter_map(|k| k.strip_suffix("main.lua").filter(|d| d.ends_with('/'))).collect();
    dirs.iter().filter(|d| !dirs.iter().any(|o| o.len() < d.len() && d.starts_with(*o))).map(|d| format!("{d}main.lua")).collect()
}

/// The Scripts panel's "turn off every MWSE mod".
pub const OFF_MWSE: &str = "@mwse";

/// Whether `path` is one the person turned off: `off` holds script paths (any case, either
/// slash) and [`OFF_BUILTINS`].
pub fn is_off(off: &[String], path: &str) -> bool {
    let k = path.replace('\\', "/").to_ascii_lowercase();
    off.iter().any(|o| o.replace('\\', "/").eq_ignore_ascii_case(&k))
}

/// What `__wg_start` is given. `content` is the load order's `content=` names, in order
/// (`core.contentFiles`). `off`: the scripts the person turned off in the Scripts panel
/// (Static: "selective running"), which are not started; their text is still read, so a
/// script that `require`s one as a module still finds it.
/// `gmst`: the load order's numeric game settings (lower-case names), for `core.getGMST`;
/// `gmst_text` its text ones (`sFatigue`).
#[allow(clippy::too_many_arguments)]
pub fn start_json(vfs: &Vfs, resources: Option<&Path>, registered: &[(String, Vec<String>)], weathers: &[String], content: &[String], off: &[String], gmst: &[(String, f32)], gmst_text: &[(String, String)]) -> String {
    let mut scripts: Vec<(String, Vec<String>)> = Vec::new();
    let builtins_off = off.iter().any(|o| o == OFF_BUILTINS);
    if let Some(r) = resources.filter(|_| !builtins_off) {
        for sub in ["vfs", "vfs-mw"] {
            let Ok(text) = std::fs::read(r.join(sub).join("builtin.omwscripts")) else { continue };
            let parsed = luacore::omwscripts::parse_omwscripts(&luacore::scan::text_of(&text), "builtin.omwscripts");
            for e in parsed.entries {
                let p = e.path.replace('\\', "/").to_ascii_lowercase();
                if BUILTINS.contains(&p.as_str()) && !is_off(off, &p) && !scripts.iter().any(|(q, _)| q.eq_ignore_ascii_case(&p)) {
                    scripts.push((e.path, e.flags));
                }
            }
        }
    }
    /* The loader's scripts have no scene to run in. The menu's are kept (run once at the start,
       for the settings groups they register: their defaults are what the other scripts read). */
    for (p, f) in registered {
        let f: Vec<String> = f.iter().filter(|x| *x != "LOAD").cloned().collect();
        if !f.is_empty() && !is_off(off, p) {
            scripts.push((p.clone(), f));
        }
    }
    // Every script, and what each requires, read (a module once).
    let mut sources: BTreeMap<String, String> = BTreeMap::new();
    let mut want: Vec<String> = scripts.iter().map(|(p, _)| p.clone()).collect();
    for aux in ["openmw_aux/util.lua", "openmw_aux/time.lua", "openmw_aux/calendar.lua", "openmw_aux/calendarconfig.lua", "openmw_aux/ui.lua"] {
        want.push(aux.into());
    }
    // A mod's other modules too, by its folder: a `require` built from a string at run time
    // (`require(base .. '.utils.defs')`) is not seen in the text.
    let mut tops: Vec<String> = Vec::new();
    for (p, _) in registered {
        let p = p.replace('\\', "/").to_ascii_lowercase();
        let mut parts = p.split('/');
        if let (Some("scripts"), Some(top), Some(_)) = (parts.next(), parts.next(), parts.next()) {
            let t = format!("scripts/{top}/");
            if !tops.contains(&t) {
                tops.push(t);
            }
        }
    }
    for t in &tops {
        want.extend(vfs.list(t, &[".lua"]).into_iter().take(400));
    }
    let mut seen: HashSet<String> = HashSet::new();
    while let Some(p) = want.pop() {
        let k = p.replace('\\', "/").to_ascii_lowercase();
        if !seen.insert(k.clone()) {
            continue;
        }
        if let Some(t) = read_script(vfs, resources, &k) {
            want.extend(required(&t));
            sources.insert(k, t);
        }
    }
    // MWSE mods (Static 2026-11-23): every Lua file under MWSE/mods and the older MWSE/lua,
    // and the main.lua's MWSE starts - one in each mod's folder, not one inside another's, in
    // name order as MWSE finds them. Turned off in the Scripts panel as one (`@mwse`) or each.
    let mut mwse: Vec<String> = Vec::new();
    if !off.iter().any(|o| o == OFF_MWSE) {
        let mut files: Vec<String> = Vec::new();
        for root in ["mwse/mods/", "mwse/lua/"] {
            files.extend(vfs.list(root, &[".lua"]).into_iter().take(3000).map(|p| p.replace('\\', "/").to_ascii_lowercase()));
        }
        files.sort();
        files.dedup();
        for k in &files {
            if let Some(t) = read_script(vfs, None, k) {
                sources.insert(k.clone(), t);
            }
        }
        mwse = mwse_mains(&files).into_iter().filter(|k| !is_off(off, k)).collect();
        // MWSE/lib: the libraries mods `require` (MWSE puts it on the package path; FluadHTN's
        // MWSE build lives there) - sources only, never started on their own.
        for k in vfs.list("mwse/lib/", &[".lua"]).into_iter().take(3000).map(|p| p.replace('\\', "/").to_ascii_lowercase()) {
            if let std::collections::btree_map::Entry::Vacant(e) = sources.entry(k) {
                if let Some(t) = read_script(vfs, None, e.key()) {
                    e.insert(t);
                }
            }
        }
    }
    let files: Vec<String> = vfs.list("music/", &[".mp3", ".wav", ".ogg", ".flac"]);
    use crate::json::{escape_into, string_array, J};
    let list: Vec<String> = scripts.iter().map(|(p, f)| J::obj().str("path", p).raw("flags", &string_array(f)).done()).collect();
    let mut src = String::from("{");
    for (i, (k, t)) in sources.iter().enumerate() {
        if i > 0 {
            src.push(',');
        }
        src.push('"');
        escape_into(k, &mut src);
        src.push_str("\":\"");
        escape_into(t, &mut src);
        src.push('"');
    }
    src.push('}');
    J::obj()
        .raw("scripts", &format!("[{}]", list.join(",")))
        .raw("sources", &src)
        .raw("files", &string_array(&files))
        .raw("mwse", &string_array(&mwse))
        .raw("weathers", &string_array(weathers))
        .raw("content", &string_array(content))
        .int("apiRevision", api_revision(resources).max(0) as u64)
        .raw("gmst", &{
            let mut g = String::from("{");
            for (i, (k, v)) in gmst.iter().filter(|(_, v)| v.is_finite()).enumerate() {
                if i > 0 {
                    g.push(',');
                }
                g.push('"');
                escape_into(k, &mut g);
                g.push_str("\":");
                g.push_str(&format!("{v}"));
            }
            g.push('}');
            g
        })
        .raw("gmstText", &{
            let mut g = String::from("{");
            for (i, (k, v)) in gmst_text.iter().enumerate() {
                if i > 0 {
                    g.push(',');
                }
                g.push('"');
                escape_into(k, &mut g);
                g.push_str("\":\"");
                escape_into(v, &mut g);
                g.push('"');
            }
            g.push('}');
            g
        })
        .done()
}

#[cfg(test)]
mod tests {
    /// The runner the tests use: the LuaJIT at `WG_LUAJIT` when it is set (a build's
    /// `libluajit-5.1.so`, `lua51.dll`), so the whole suite runs on the engine OpenMW ships as
    /// well as on the built-in Lua 5.4; Lua 5.4 otherwise.
    fn runner() -> Runner {
        match std::env::var("WG_LUAJIT") {
            Ok(p) if !p.is_empty() => {
                // The limits' own tests: every hook fires with the compiler off (in the program it
                // is on, and the worker's deadline is what stops a compiled loop: luaproc's test).
                let mut r = Runner::new(Some(std::path::Path::new(&p)), false).unwrap();
                r.call("__wg_set_jit", "off").unwrap();
                r
            }
            _ => Runner::new(None, true).unwrap(),
        }
    }

    use super::*;


    /// The prelude on whichever Lua is given: a global script turning a light off by its
    /// cell and setting a global; OpenMW's rule that openmw.world is not for local scripts.
    fn runs_a_scene(r: &mut Runner) {
        let lamps = "local world = require('openmw.world') local types = require('openmw.types') local done = false\n\
            return { engineHandlers = { onUpdate = function(dt) if done then return end done = true\n\
            for _, o in ipairs(world.getCellByName('Balmora'):getAll(types.Light)) do o.enabled = false end\n\
            world.mwscript.getGlobalVariables().TownLit = 3 print('lamps out', #world.activeActors) end } }";
        let sneaky = "local world = require('openmw.world') return {}";
        let q = |s: &str| { let mut o = String::from("\""); crate::json::escape_into(s, &mut o); o.push('"'); o };
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/lamps.lua","flags":["GLOBAL"]}},{{"path":"scripts/t/sneaky.lua","flags":["NPC"]}}],
            "sources":{{"scripts/t/lamps.lua":{},"scripts/t/sneaky.lua":{}}},"files":["music/explore/a.mp3"],"weathers":["Clear","Rain"]}}"#, q(lamps), q(sneaky));
        let a = r.call("__wg_start", &start).unwrap();
        assert!(a.contains(r#""global":1"#), "{a}");
        let got = r.call("__wg_step", r#"{"dt":0.05,
            "objects":{"l1":{"id":"light_a","tag":"LIGH","pos":[0,0,100],"cell":{"name":"Balmora","ext":false}},
                       "n1":{"id":"guard","tag":"NPC_","pos":[0,0,0],"cell":{"name":"Balmora","ext":false}}},
            "globals":{"townlit":{"name":"TownLit","kind":"s","v":0}}}"#).unwrap();
        assert!(got.contains(r#"{"k":"enable","key":"l1","on":false}"#) || got.contains(r#""on":false"#) && got.contains(r#""key":"l1""#), "{got}");
        assert!(got.contains(r#""name":"townlit""#) && got.contains(r#""v":3"#), "{got}");
        assert!(got.contains("openmw.world is only for global scripts"), "{got}");
        assert!(got.contains(r#""text":"lamps out 2""#), "{got}");
    }

    #[test]
    fn lua_54_runs_a_scene() {
        let mut r = Runner::new(None, true).unwrap();
        assert!(r.backend.starts_with("Lua 5.4"));
        runs_a_scene(&mut r);
    }

    /// The same on an OpenMW build's LuaJIT, when one is given (`WG_LUAJIT=.../libluajit-5.1.so.2`).
    #[test]
    #[ignore]
    fn luajit_runs_a_scene() {
        let p = std::env::var("WG_LUAJIT").expect("WG_LUAJIT");
        let mut r = Runner::new(Some(Path::new(&p)), false).unwrap();
        assert!(r.backend.starts_with("LuaJIT"), "{}", r.backend);
        runs_a_scene(&mut r);
    }

    /// A step's time on a busy scene (Static 2026-11-24, "cut the OpenMW Lua round-trip
    /// latency"): 300 actors each with a local script, 20 global scripts, the actors' changes
    /// sent each frame as the page sends them. Prints the split; `--ignored --nocapture`.
    #[test]
    #[ignore]
    fn step_time_on_a_busy_scene() {
        let mut r = match std::env::var("WG_LUAJIT") {
            Ok(p) => Runner::new(Some(Path::new(&p)), false).unwrap(),
            _ => Runner::new(None, true).unwrap(),
        };
        let q = |s: &str| { let mut o = String::from("\""); crate::json::escape_into(s, &mut o); o.push('"'); o };
        let local = "local self = require('openmw.self') local n = 0\nreturn { engineHandlers = { onUpdate = function(dt) n = n + dt if n > 1 then n = 0 local p = self.position end end } }";
        let global = "local world = require('openmw.world') local t = 0\nreturn { engineHandlers = { onUpdate = function(dt) t = t + dt if t > 0.5 then t = 0 local c = #world.activeActors end end } }";
        let mut scripts = vec![r#"{"path":"scripts/b/actor.lua","flags":["NPC"]}"#.to_string()];
        let mut sources = vec![format!(r#""scripts/b/actor.lua":{}"#, q(local))];
        for i in 0..20 {
            scripts.push(format!(r#"{{"path":"scripts/b/g{i}.lua","flags":["GLOBAL"]}}"#));
            sources.push(format!(r#""scripts/b/g{i}.lua":{}"#, q(global)));
        }
        let start = format!(r#"{{"scripts":[{}],"sources":{{{}}},"files":[],"weathers":["Clear"]}}"#, scripts.join(","), sources.join(","));
        r.call("__wg_start", &start).unwrap();
        let objs: Vec<String> = (0..300).map(|i| format!(r#""n{i}":{{"id":"npc{i}","tag":"NPC_","pos":[{i},0,0],"cell":{{"name":"Balmora","ext":false}}}}"#)).collect();
        r.call("__wg_step", &format!(r#"{{"dt":0.016,"player":{{"pos":[0,0,0],"cell":{{"name":"Balmora","ext":false}}}},"objects":{{{}}}}}"#, objs.join(","))).unwrap();
        let mut times = Vec::new();
        for f in 0..60 {
            // The actors' changes, as the page sends them: health, AI, items.
            let actors: Vec<String> = (0..300).map(|i| format!(r#""n{i}":{{"hp":{},"mp":50,"fp":80,"max":[100,100,100],"dead":false,"items":{{"gold_001":{}}},"ai":{{"kind":"wander","done":false,"target":null,"dest":null}},"combat":null}}"#, 100 - (f % 7), f)).collect();
            let frame = format!(r#"{{"dt":0.016,"hour":12,"actors":{{{}}},"sounds":[]}}"#, actors.join(","));
            let t = std::time::Instant::now();
            let a = r.call("__wg_step", &frame).unwrap();
            let total = t.elapsed().as_secs_f64() * 1000.0;
            let v: serde_json::Value = serde_json::from_str(&a).unwrap();
            let dec = v["status"]["t"]["dec"].as_f64().unwrap_or(0.0);
            let run = v["status"]["t"]["run"].as_f64().unwrap_or(0.0);
            times.push((total, dec, run, frame.len()));
        }
        times.sort_by(|a, b| a.0.total_cmp(&b.0));
        let (total, dec, run, len) = times[times.len() / 2];
        println!("{}: median step {total:.2} ms = read the frame {dec:.2} + scripts {run:.2} + the rest {:.2} (frame {len} bytes); worst {:.2}", r.backend, total - dec - run, times[times.len() - 1].0);
    }

    /// The prelude's JSON reader alone in a plain Lua 5.4, against the same frame in the runner.
    #[test]
    #[ignore]
    fn json_alone() {
        let src = PRELUDE;
        let i = src.find("local json = {}").unwrap();
        let j = i + src[i + 40..].find("------").unwrap() + 40;
        let lua = mlua::Lua::new();
        lua.load(format!("floor = math.floor huge = math.huge\n{}", src[i..j].replace("local json = {}", "json = {}"))).exec().unwrap();
        let actors: Vec<String> = (0..300).map(|i| format!(r#""n{i}":{{"hp":90,"mp":50,"fp":80,"max":[100,100,100],"dead":false,"items":{{"gold_001":3}},"ai":{{"kind":"wander","done":false,"target":null,"dest":null}},"combat":null}}"#)).collect();
        let frame = format!(r#"{{"dt":0.016,"hour":12,"actors":{{{}}},"sounds":[]}}"#, actors.join(","));
        let f: mlua::Function = lua.load("return function(s) local c = os.clock() json.decode(s) return (os.clock() - c) * 1000 end").eval().unwrap();
        let ms: f64 = f.call(frame.as_str()).unwrap();
        println!("plain mlua decode {ms:.2} ms");
    }

    /// The prelude's JSON reader is strict (code audit 2026-12-27): what is not JSON is refused, a
    /// surrogate pair is one character, and a null in an array still keeps its place.
    #[test]
    fn json_reader_is_strict() {
        let src = PRELUDE;
        let i = src.find("local json = {}").unwrap();
        let j = i + src[i..].find("------------------------------------------------------------------------- the scene").unwrap();
        let lua = mlua::Lua::new();
        let setup = "floor = math.floor huge = math.huge RAW_FIND, RAW_SUB, RAW_BYTE = string.find, string.sub, string.byte\n";
        lua.load(format!("{setup}{}", src[i..j].replace("local json = {}", "json = {}"))).exec().unwrap();
        let ok: mlua::Function = lua.load("return function(s) return (pcall(json.decode, s)) end").eval().unwrap();
        for good in [r#" [ 1 , -0.5e+3 , true, false ] "#, "{}", "[]", r#""\/\"\\\b\f\n\r\t""#, "0", "-0", "12.5E-2", r#"{"a" : {"b":[[]]}}"#] {
            assert!(ok.call::<bool>(good).unwrap(), "refused: {good}");
        }
        for bad in [r#"{"a" 1}"#, r#"{"a":1 "b":2}"#, "[1 2]", "[1,]", r#"{"a":1,}"#, "1 2", r#""\ud800""#, r#""\udc00x""#, r#""\ud800\u0041""#, r#""\x""#,
            r#""\u12g4""#, "01", "1.", "1e", "-", "{1:2}", "", "[1]x", "[1", r#"{"a":1"#, "tru", "nul", r#""abc"#] {
            assert!(!ok.call::<bool>(bad).unwrap(), "taken: {bad}");
        }
        let check: mlua::Function = lua.load(r#"return function()
            local t = json.decode('{"a":[1,null,3],"b":"x\\u00e9\\ud83d\\ude00"}')
            return #t.a == 3 and t.a[2] ~= nil and t.a[3] == 3 and t.b == 'x\195\169\240\159\152\128'
        end"#).eval().unwrap();
        assert!(check.call::<bool>(()).unwrap(), "a pair of surrogates is one character, and the null keeps its place");
    }

    /// A Play session's Lua (`luaplay.lua`): `scripts` (path, flag, text) with a player in it, and
    /// what `extra` adds to the state.
    fn playing(scripts: &[(&str, &str, &str)], extra: serde_json::Value) -> (Runner, serde_json::Value) {
        let mut r = runner();
        let mut state = crate::luacheck::scene();
        state["actors"]["player"]["items"] = serde_json::json!({"wg_dagger": 2, "gold_001": 30});
        state["play"]["equipped"] = serde_json::json!([[16, "wg_dagger"]]);
        state["play"]["fx"] = serde_json::json!([[40, -1, 25, "wg_veil", 9, 10, 25, 25, 0]]);
        for (k, v) in extra.as_object().into_iter().flatten() {
            state[k] = v.clone();
        }
        let list: Vec<serde_json::Value> = scripts.iter().map(|(p, f, _)| serde_json::json!({"path": p, "flags": [f]})).collect();
        let src: serde_json::Map<String, serde_json::Value> = scripts.iter().map(|(p, _, t)| (p.to_string(), serde_json::json!(t))).collect();
        let start = serde_json::json!({"scripts": list, "sources": src, "weathers": ["Clear"], "gmstText": {"sfoo": "Foo"}});
        let a = r.call("__wg_start", &with_state(&start.to_string(), Some(&state))).unwrap();
        (r, serde_json::from_str(&a).unwrap())
    }
    fn step(r: &mut Runner, frame: serde_json::Value) -> serde_json::Value {
        serde_json::from_str(&r.call("__wg_step", &frame.to_string()).unwrap()).unwrap()
    }
    fn texts(a: &serde_json::Value) -> Vec<String> {
        a["log"].as_array().unwrap().iter().map(|l| l["text"].as_str().unwrap_or("").to_string()).collect()
    }
    fn of_kind(a: &serde_json::Value, k: &str) -> Vec<serde_json::Value> {
        a["effects"].as_array().unwrap().iter().filter(|e| e["k"] == k).cloned().collect()
    }

    /// A PLAYER script reads Play's player and changes it: the change reads back at once and goes to
    /// the page. The same script without Play gets the Preview's stand-ins and changes nothing.
    #[test]
    fn play_gives_the_scripts_its_player() {
        let text = "local self = require('openmw.self') local T = require('openmw.types') local n = 0\n\
            return { engineHandlers = { onFrame = function() n = n + 1 if n > 1 then return end\n\
            local s = T.Actor.stats.attributes.strength(self) print('str', s.base, s.modified) s.base = 61 s.modifier = 4 print('now', s.base, s.modified)\n\
            local l = T.Actor.stats.level(self) print('level', l.current) l.progress = l.progress + 2 print('progress', l.progress)\n\
            local inv = T.Actor.inventory(self) print('items', #inv:getAll(), inv:countOf('WG_Dagger'))\n\
            local e = T.Actor.getEquipment(self, T.Actor.EQUIPMENT_SLOT.CarriedRight) print('held', e and e.recordId, e and e.parentContainer == self.object)\n\
            print('hidden', T.Actor.activeEffects(self):getEffect('chameleon').magnitude) T.Actor.setStance(self, 1) print('stance', T.Actor.getStance(self)) end } }";
        let (mut r, _) = playing(&[("scripts/t/p.lua", "PLAYER", text)], serde_json::json!({}));
        let a = step(&mut r, serde_json::json!({"dt": 0.05}));
        assert_eq!(texts(&a), ["str 50 50", "now 61 65", "level 1", "progress 2", "items 2 2", "held wg_dagger true", "hidden 25", "stance 1"], "{a}");
        assert_eq!(of_kind(&a, "plStat").len(), 2, "{a}");
        assert_eq!((of_kind(&a, "plLevel")[0]["v"].clone(), of_kind(&a, "plStance")[0]["v"].clone()), (serde_json::json!(2), serde_json::json!(1)));

        let mut r = runner();
        let start = serde_json::json!({"scripts": [{"path": "scripts/t/p.lua", "flags": ["PLAYER"]}], "sources": {"scripts/t/p.lua": text}, "weathers": ["Clear"]});
        r.call("__wg_start", &start.to_string()).unwrap();
        let a = step(&mut r, serde_json::json!({"dt": 0.05}));
        assert_eq!(texts(&a)[..2], ["str 50 50", "now 61 50"], "the Preview's stand-in, as before: {a}");
        assert!(a["effects"].as_array().unwrap().iter().all(|e| !e["k"].as_str().unwrap_or("").starts_with("pl")), "nothing for Play: {a}");
    }

    /// Items moved, split, dropped and removed by a global script.
    #[test]
    fn play_moves_what_is_carried() {
        let text = "local world = require('openmw.world') local T = require('openmw.types') local util = require('openmw.util')\n\
            return { engineHandlers = { onPlayerAdded = function(p) local inv = T.Actor.inventory(p)\n\
            local coins = inv:find('gold_001'):split(10) print('split', coins.count, inv:countOf('gold_001'))\n\
            local chest = world.getObjectByFormId('k1') coins:moveInto(T.Container.content(chest)) print('chest', T.Container.content(chest):countOf('gold_001'))\n\
            inv:find('wg_dagger'):teleport(p.cell, util.vector3(1, 2, 3)) print('left', inv:countOf('wg_dagger'), inv:find('wg_dagger'))\n\
            inv:find('gold_001'):remove(5) print('gold', inv:countOf('gold_001'))\n\
            local npc = world.getObjectByFormId('k2') T.NPC.setBarterGold(npc, 60) print('barter', T.NPC.getBarterGold(npc)) end } }";
        let (_, a) = playing(&[("scripts/t/g.lua", "GLOBAL", text)], serde_json::json!({}));
        assert_eq!(texts(&a), ["split 10 20", "chest 10", "left 0 nil", "gold 15", "barter 60"], "{a}");
        let n: Vec<(String, i64)> = of_kind(&a, "inv").iter().map(|e| (e["key"].as_str().unwrap().to_string() + "/" + e["id"].as_str().unwrap(), e["n"].as_i64().unwrap())).collect();
        assert_eq!(n, [("player/gold_001".to_string(), -10), ("k1/gold_001".into(), 10), ("player/wg_dagger".into(), -2), ("player/gold_001".into(), -5)]);
        assert_eq!(of_kind(&a, "create")[0]["id"], "wg_dagger");
    }

    /// The player's copies that differ (`play.copies`) are an object each: their own count, condition and charge, the worn
    /// one equipped, a change to one going to the page with its row, and a moved one going as one change.
    #[test]
    fn play_gives_each_copy_its_object() {
        let text = "local self = require('openmw.self') local T = require('openmw.types') local n = 0\n\
            return { engineHandlers = { onFrame = function() n = n + 1 if n > 1 then return end local inv = T.Actor.inventory(self)\n\
            local all = inv:findAll('wg_dagger') print('copies', #all, #inv:getAll(), inv:countOf('wg_dagger'))\n\
            for _, o in ipairs(all) do print('copy', o.count, T.Item.itemData(o).condition, T.Actor.hasEquipped(self, o)) end\n\
            local e = T.Actor.getEquipment(self, T.Actor.EQUIPMENT_SLOT.CarriedRight) print('held', T.Item.itemData(e).condition)\n\
            T.Item.itemData(all[2]).condition = 120 print('now', T.Item.itemData(all[2]).condition, T.Item.itemData(all[1]).condition) end } }";
        let rows = serde_json::json!({"wg_dagger": [["w", 1, 300, null, 1], ["f", 1, null, null, 0]]});
        let (mut r, _) = playing(&[("scripts/t/p.lua", "PLAYER", text)], serde_json::json!({}));
        let a = step(&mut r, serde_json::json!({"dt": 0.05, "play": {"copies": rows}}));
        assert_eq!(texts(&a), ["copies 2 3 2", "copy 1 300 true", "copy 1 nil false", "held 300", "now 120 300"], "{a}");
        let c = &of_kind(&a, "plCond")[0];
        assert_eq!((c["id"].clone(), c["v"].clone(), c["at"].clone()), (serde_json::json!("wg_dagger"), serde_json::json!(120), serde_json::json!("f")), "{a}");

        let text = "local world = require('openmw.world') local T = require('openmw.types') local done = false\n\
            return { engineHandlers = { onUpdate = function() local p = world.players[1] if not p then return end local inv = T.Actor.inventory(p) local all = inv:findAll('wg_dagger')\n\
            if #all < 2 or done then return end done = true\n\
            local chest = world.getObjectByFormId('k1') all[2]:moveInto(T.Container.content(chest)) print('moved', inv:countOf('wg_dagger'), T.Container.content(chest):countOf('wg_dagger'))\n\
            all[1]:remove(1) print('left', inv:countOf('wg_dagger')) end } }";
        let (mut r, _) = playing(&[("scripts/t/g.lua", "GLOBAL", text)], serde_json::json!({}));
        let a = step(&mut r, serde_json::json!({"dt": 0.05, "play": {"copies": rows}}));
        assert_eq!(texts(&a), ["moved 1 1", "left 0"], "{a}");
        let m = &of_kind(&a, "plMove")[0];
        assert_eq!((m["from"].clone(), m["to"].clone(), m["n"].clone(), m["at"].clone()), (serde_json::json!("player"), serde_json::json!("k1"), serde_json::json!(1), serde_json::json!("f")), "{a}");
        assert_eq!(of_kind(&a, "inv")[0]["at"], "w", "{a}");
    }

    /// A raise from a trainer, a book or a day in prison reaches `_onSkillLevelUp` with its source; the window ids of a
    /// mode are OpenMW's, and character creation has none.
    #[test]
    fn play_raises_with_their_source_and_names_openmw_s_windows() {
        let text = "local ui = require('openmw.ui') local done = false\n\
            return { engineHandlers = { _onSkillLevelUp = function(id, src) print('raise', id, src) end,\n\
            onFrame = function() if done then return end done = true print('rest', table.concat(ui._getAllowedWindows('Rest'), ','), 'barter', table.concat(ui._getAllowedWindows('Barter'), ','),\n\
            'race', #ui._getAllowedWindows('ChargenRace'), 'loading', #ui._getAllowedWindows('Loading')) end } }";
        let (mut r, _) = playing(&[("scripts/t/p.lua", "PLAYER", text)], serde_json::json!({}));
        let a = step(&mut r, serde_json::json!({"dt": 0.05, "play": {"events": [{"e": "raise", "i": 8, "source": "trainer"}, {"e": "raise", "i": 18, "source": "jail"}]}}));
        assert_eq!(texts(&a), ["raise athletics trainer", "raise security jail", "rest WaitDialog barter Trade,Inventory race 0 loading 0"], "{a}");
        // Without OpenMW's playerskillhandlers.lua a raise would land nowhere: Play keeps its own.
        assert_eq!(a["status"]["play"]["raise"], false, "{a}");
    }

    /// A key, a mouse button, the wheel, Play's actions and a quest reach a player script; `controls`
    /// it writes move the player.
    #[test]
    fn play_tells_keys_actions_and_quests() {
        let text = "local self = require('openmw.self') local input = require('openmw.input') local ui = require('openmw.ui')\n\
            return { engineHandlers = { onKeyPress = function(k) if k.symbol == 'x' then ui.showMessage('#{sFoo}!') end end,\n\
            onInputAction = function(a) print('action', a, input.isActionPressed(a)) end, onMouseButtonPress = function(b) print('button', b, input.isMouseButtonPressed(b)) end,\n\
            onMouseWheel = function(v) print('wheel', v) end, onQuestUpdate = function(q, s) print('quest', q, s) end, onTeleported = function() print('moved') end,\n\
            onFrame = function(dt) print('dt', dt == 0, self.controls.movement) self.controls.movement = -1 end } }";
        let (mut r, _) = playing(&[("scripts/t/p.lua", "PLAYER", text)], serde_json::json!({"journal": {"old": 5}}));
        let a = step(&mut r, serde_json::json!({"dt": 0.05, "journal": {"old": 5, "new": 10}, "keys": [{"code": 27, "down": true, "symbol": "x"}],
            "play": {"actions": [7], "held": [7], "mouse": [[1, true]], "buttons": [1], "wheel": [1, 0], "events": [{"e": "teleported"}]}}));
        assert_eq!(texts(&a), ["quest new 10", "button 1 true", "wheel 1", "action 7 true", "moved", "dt false 1"], "{a}");
        assert_eq!(of_kind(&a, "msg")[0]["text"], "Foo!");
        assert_eq!(of_kind(&a, "plControls")[0]["c"]["m"], -1, "{a}");
        // A menu up: no time passes for the scripts, and the frame is still theirs.
        let a = step(&mut r, serde_json::json!({"dt": 0.05, "play": {"standing": true, "held": []}}));
        assert_eq!(texts(&a), ["dt true 0"], "{a}");
    }

    /// `onSave`'s data, a stored section and a named timer come back after a load, which calls
    /// `onLoad` in place of `onInit`; without a save, `onInit`.
    #[test]
    fn play_saves_and_loads_the_scripts() {
        let text = "local self = require('openmw.self') local async = require('openmw.async') local st = require('openmw.storage').playerSection('T') local n = 0\n\
            local ring = async:registerTimerCallback('ring', function(x) print('rang', x) end)\n\
            return { engineHandlers = { onInit = function() print('new') st:set('kept', 7) async:newSimulationTimer(5, ring, 'late') end,\n\
            onSave = function() return { n = n + 1, who = self.object, at = self.position, deep = { [3] = { 'c' } } } end,\n\
            onLoad = function(d) n = d.n print('back', d.n, d.who == self.object, d.at.x, d.deep[3][1], st:get('kept')) end } }";
        let scripts = [("scripts/t/p.lua", "PLAYER", text)];
        let (mut r, a) = playing(&scripts, serde_json::json!({}));
        assert_eq!(texts(&a), ["new"]);
        step(&mut r, serde_json::json!({"dt": 2}));
        let a = step(&mut r, serde_json::json!({"dt": 0, "play": {"save": true}}));
        let saved = of_kind(&a, "plSaved")[0]["data"].clone();
        let (mut r, a) = playing(&scripts, serde_json::json!({"saved": saved}));
        assert_eq!(texts(&a), ["back 1 true 100 c 7"], "{a}");
        assert!(texts(&step(&mut r, serde_json::json!({"dt": 2}))).is_empty());
        assert_eq!(texts(&step(&mut r, serde_json::json!({"dt": 2}))), ["rang late"]);
        // Saved a second time without a change: the stored value stays.
        let a = step(&mut r, serde_json::json!({"dt": 0, "play": {"save": true}}));
        let (_, a) = playing(&scripts, serde_json::json!({"saved": of_kind(&a, "plSaved")[0]["data"].clone()}));
        assert_eq!(texts(&a), ["back 2 true 100 c 7"], "{a}");
    }

    /// With OpenMW's own scripts (`WG_RESOURCES`): a UI mode opened and told, a skill's use and a hit
    /// through its interfaces and a mod's handlers, an activation stopped by one.
    #[test]
    #[ignore = "needs an OpenMW resources folder (WG_RESOURCES)"]
    fn play_on_openmw_s_own_scripts() {
        let res = std::env::var("WG_RESOURCES").expect("WG_RESOURCES");
        let res = std::path::Path::new(&res);
        let mut state = crate::luacheck::scene();
        state["play"]["gains"] = serde_json::json!(vec![[2, 1, 1, 1]; 27]);
        let player = "local I = require('openmw.interfaces')\n\
            I.SkillProgression.addSkillUsedHandler(function(id, o) print('used', id, o.skillGain) return false end)\n\
            I.Combat.addOnHitHandler(function(a) print('hit', a.damage.health) a.damage.health = 1 end)\n\
            I.SkillProgression.addSkillLevelUpHandler(function(id, src, o) print('raised', id, src, o.skillIncreaseValue) return false end)\n\
            return { engineHandlers = { onKeyPress = function() I.UI.addMode('Interface', { windows = { 'Map' } }) end }, eventHandlers = { UiModeChanged = function(d) print('mode', d.oldMode, d.newMode) end } }";
        let global = "local I = require('openmw.interfaces') local T = require('openmw.types') I.Activation.addHandlerForType(T.Container, function(o) print('touched', o.recordId) return false end) return {}";
        let extra = [("scripts/t/p.lua".to_string(), player.to_string()), ("scripts/t/g.lua".to_string(), global.to_string())];
        let vfs = Vfs::default();
        let start = start_json(&vfs, Some(res), &[], &["Clear".into()], &[], &[], &[("fmiscskillbonus".into(), 1.25)], &[]);
        let start = start_with_extra(&start, &vfs, &extra, &[("scripts/t/p.lua".into(), vec!["PLAYER".into()]), ("scripts/t/g.lua".into(), vec!["GLOBAL".into()])], false);
        let mut r = runner();
        let a: serde_json::Value = serde_json::from_str(&r.call("__wg_start", &with_state(&start, Some(&state))).unwrap()).unwrap();
        assert!(a["log"].as_array().unwrap().iter().all(|l| l["kind"] != "error"), "{}", a["log"]);
        assert_eq!((a["status"]["play"]["skill"].clone(), a["status"]["play"]["raise"].clone(), a["status"]["play"]["hit"].clone()), (serde_json::json!(true), serde_json::json!(true), serde_json::json!(["player"])));
        let a = step(&mut r, serde_json::json!({"dt": 0.05, "keys": [{"code": 16, "down": true, "symbol": "m"}],
            "play": {"events": [{"e": "skill", "i": 20, "use": 0}, {"e": "hit", "id": 1, "key": "player", "by": "k2", "hp": 9},
                {"e": "raise", "i": 18, "source": "jail"}, {"e": "raise", "i": 0, "source": "jail"}, {"e": "raise", "i": 5, "source": "book"}]}}));
        let t = texts(&a);
        for want in ["used acrobatics 2", "mode nil Interface", "hit 9", "raised security jail 1", "raised block jail -1", "raised longblade book 1"] {
            assert!(t.iter().any(|x| x == want), "{want}: {t:?}");
        }
        assert_eq!(of_kind(&a, "plModes")[0]["modes"], serde_json::json!(["Interface"]));
        assert_eq!(of_kind(&a, "plHit")[0]["hp"], 1);
        // The menu shut again; then the container is touched, and the mod keeps it shut.
        step(&mut r, serde_json::json!({"dt": 0.05, "play": {"modes": []}}));
        step(&mut r, serde_json::json!({"dt": 0.05}));
        let a = step(&mut r, serde_json::json!({"dt": 0.05, "activations": [{"key": "k1", "by": "player"}]}));
        assert_eq!(texts(&a), ["touched wg_check_box"], "{a}");
        assert!(of_kind(&a, "activate").is_empty(), "the mod stopped it: {a}");
    }

    #[test]
    fn requires_found_by_name() {
        assert_eq!(required("local a = require('scripts.x.y')\nlocal b=require \"m\" local c = require('openmw.core') local d = myrequire('z')"),
            ["scripts/x/y.lua", "scripts/x/y/init.lua", "m.lua", "m/init.lua"]);
    }

    #[test]
    fn luajit_found_where_each_platform_keeps_it() {
        let root = std::env::temp_dir().join(format!("wg_luajit_{}", std::process::id()));
        let mac = root.join("OpenMW.app/Contents");
        std::fs::create_dir_all(mac.join("Resources/resources")).unwrap();
        std::fs::create_dir_all(mac.join("Frameworks")).unwrap();
        std::fs::write(mac.join("Frameworks/libluajit-5.1.2.1.1767980792.dylib"), b"").unwrap();
        let lin = root.join("openmw-0.51.0-Linux-64Bit");
        std::fs::create_dir_all(lin.join("resources")).unwrap();
        std::fs::create_dir_all(lin.join("lib")).unwrap();
        std::fs::write(lin.join("lib/libluajit-5.1.so.2"), b"").unwrap();
        let win = root.join("OpenMW");
        std::fs::create_dir_all(win.join("resources")).unwrap();
        std::fs::write(win.join("lua51.dll"), b"").unwrap();
        let mac_got = find_luajit(&mac.join("Resources/resources"));
        let lin_got = find_luajit(&lin.join("resources"));
        let win_got = find_luajit(&win.join("resources"));
        std::fs::remove_dir_all(&root).ok();
        assert!(mac_got.is_some_and(|p| p.ends_with("Frameworks/libluajit-5.1.2.1.1767980792.dylib")));
        assert!(lin_got.is_some_and(|p| p.ends_with("lib/libluajit-5.1.so.2")));
        assert!(win_got.is_some_and(|p| p.ends_with("lua51.dll")));
    }

    /// OpenMW's own built-ins on the prelude: an install's `resources` (`WG_RESOURCES`) and,
    /// when given, its LuaJIT (`WG_LUAJIT`). A few seconds of a scene with an NPC sent on an
    /// AI package through OpenMW's ai.lua, activation through activationhandlers.lua, and
    /// music through its playlists: no script fails.
    #[test]
    #[ignore]
    fn openmw_builtins_run() {
        let res = PathBuf::from(std::env::var("WG_RESOURCES").expect("WG_RESOURCES"));
        let jit = std::env::var("WG_LUAJIT").ok();
        let mut r = Runner::new(jit.as_deref().map(Path::new), jit.is_none()).unwrap();
        let mod_ai = "local self = require('openmw.self') local I = require('openmw.interfaces') local util = require('openmw.util') local started = false\n\
            return { engineHandlers = { onUpdate = function() if started then return end started = true\n\
            I.AI.startPackage({ type = 'Travel', destPosition = util.vector3(600, 0, 0) }) print('package', I.AI.getActivePackage().type)\n\
            print('interfaces', I.Combat ~= nil, I.AnimationController ~= nil) end } }";
        let vfs = Vfs::with_roots(&[]);
        let mut start = start_json(&vfs, Some(&res), &[], &["Clear".into(), "Rain".into()], &[], &[], &[], &[]);
        // The mod's script, as the load order would register it.
        let q = |s: &str| { let mut o = String::from("\""); crate::json::escape_into(s, &mut o); o.push('"'); o };
        start = start.replacen("\"scripts\":[", "\"scripts\":[{\"path\":\"scripts/t/ai.lua\",\"flags\":[\"NPC\"]},", 1)
            .replacen("\"sources\":{", &format!("\"sources\":{{\"scripts/t/ai.lua\":{},", q(mod_ai)), 1)
            .replacen("\"files\":[", "\"files\":[\"music/explore/a.mp3\",\"music/explore/b.mp3\"", 1);
        let a = r.call("__wg_start", &start).unwrap();
        assert!(!a.contains("\"kind\":\"error\""), "{}: {a}", r.backend);
        let mut all = a.clone();
        let objs = r#"{"dt":0.05,"player":{"pos":[0,0,0],"cell":{"name":"","ext":true,"gx":0,"gy":0}},
            "objects":{"n1":{"id":"guard","tag":"NPC_","pos":[0,0,0],"cell":{"name":"","ext":true,"gx":0,"gy":0}},
                       "d1":{"id":"door","tag":"DOOR","pos":[100,0,0],"cell":{"name":"","ext":true,"gx":0,"gy":0}}},
            "activations":[{"key":"d1","by":"player"}]}"#;
        all.push_str(&r.call("__wg_step", objs).unwrap());
        for _ in 0..60 {
            all.push_str(&r.call("__wg_step", r#"{"dt":0.05}"#).unwrap());
        }
        assert!(!all.contains("\"kind\":\"error\""), "{}: {all}", r.backend);
        assert!(all.contains(r#""text":"package Travel""#), "{all}");
        assert!(all.contains(r#""text":"interfaces true true""#), "the interfaces mods use: {all}");
        assert!(all.contains(r#""k":"ai""#) && all.contains(r#""kind":"travel""#), "ai.lua's _startAiTravel: {all}");
        assert!(all.contains(r#""k":"activate","key":"d1""#) || all.contains(r#""key":"d1","by":"player""#) || all.contains(r#""k":"activate""#), "activationhandlers' standard action: {all}");
        assert!(all.contains(r#""k":"music""#), "OpenMW's music playlists: {all}");
    }

    /// nearby.castRay against the collider: a wall's shape hit (with its key and normal),
    /// `ignore` passing through it, and nothing past its end. On Lua 5.4 and, when given
    /// (`WG_LUAJIT`), the install's LuaJIT.
    #[test]
    fn rays_hit_the_scene_s_collision() {
        // A wall across y = 500, 1000 wide and 400 high, placed by a matrix moved 100 up.
        let quad = [[-500.0, 0.0, 0.0], [500.0, 0.0, 0.0], [500.0, 0.0, 400.0], [-500.0, 0.0, 0.0], [500.0, 0.0, 400.0], [-500.0, 0.0, 400.0]];
        let m = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 500.0, 0.0, 0.0, 1.0, 100.0];
        let mut c = Collider::default();
        c.shapes.insert("w1".into(), Shape::placed(&quad, &m, [0.0, 0.0], true));
        // A door further on, by its type.
        let mut door = Shape::placed(&quad, &[1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 800.0, 0.0, 0.0, 1.0, 100.0], [0.0, 0.0], true);
        door.kind = collision_type::DOOR;
        c.shapes.insert("d1".into(), door);
        *COLLIDER.lock().unwrap_or_else(|p| p.into_inner()) = Some(c);
        let script = "local nearby = require('openmw.nearby') local util = require('openmw.util') local done = false\n\
            return { engineHandlers = { onUpdate = function() if done then return end done = true\n\
            local a = nearby.castRay(util.vector3(0, 0, 200), util.vector3(0, 1000, 200))\n\
            print('hit', a.hit, a.hitObject and a.hitObject.recordId, math.floor(a.hitPos.y + 0.5), a.hitNormal.y)\n\
            local b = nearby.castRay(util.vector3(0, 0, 200), util.vector3(0, 1000, 200), { ignore = a.hitObject })\n\
            local c = nearby.castRay(util.vector3(0, 0, 200), util.vector3(0, 400, 200))\n\
            local d = nearby.castRay(util.vector3(0, 0, 600), util.vector3(0, 1000, 600))\n\
            local e = nearby.castRay(util.vector3(0, 0, 200), util.vector3(0, 1000, 200), { collisionType = nearby.COLLISION_TYPE.Door })\n\
            print('then', b.hit, c.hit, d.hit, b.hitObject and b.hitObject.recordId, e.hitObject and e.hitObject.recordId) end } }";
        let mut esc = String::from("\"");
        crate::json::escape_into(script, &mut esc);
        esc.push('"');
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/ray.lua","flags":["NPC"]}}],"sources":{{"scripts/t/ray.lua":{esc}}},"files":[],"weathers":["Clear"]}}"#);
        let mut runners = vec![runner()];
        if let Ok(p) = std::env::var("WG_LUAJIT") {
            runners.push(Runner::new(Some(Path::new(&p)), false).unwrap());
        }
        for r in &mut runners {
            r.call("__wg_start", &start).unwrap();
            let got = r.call("__wg_step", r#"{"dt":0.05,"objects":{"n1":{"id":"guard","tag":"NPC_","pos":[0,0,0],"cell":{"name":"x","ext":false}},
                "w1":{"id":"ex_wall","tag":"STAT","pos":[0,500,100],"cell":{"name":"x","ext":false}},
                "d1":{"id":"door_a","tag":"DOOR","pos":[0,800,100],"cell":{"name":"x","ext":false}}}}"#).unwrap();
            assert!(got.contains(r#""text":"hit true ex_wall 500 -1"#), "{}: {got}", r.backend);
            assert!(got.contains(r#""text":"then true false false door_a door_a""#), "{}: {got}", r.backend);
        }
        *COLLIDER.lock().unwrap_or_else(|p| p.into_inner()) = None;
    }

    #[test]
    fn the_land_is_hit_where_it_is() {
        let c = Collider { exterior: true, ..Default::default() };
        // No world: every square flat at -2048.
        let h = c.cast([100.0, 100.0, 0.0], [100.0, 100.0, -5000.0], None, collision_type::DEFAULT).unwrap();
        assert!((h.0[2] + 2048.0).abs() < 0.01 && h.2.is_none() && (h.1[2] - 1.0).abs() < 1e-6, "{h:?}");
        assert!(c.cast([100.0, 100.0, 0.0], [100.0, 100.0, -1000.0], None, collision_type::DEFAULT).is_none());
        // Not asked for: the land is not hit; the water is, when asked.
        assert!(c.cast([100.0, 100.0, 0.0], [100.0, 100.0, -5000.0], None, collision_type::WORLD).is_none());
        let c = Collider { exterior: true, water: Some(0.0), ..Default::default() };
        let w = c.cast([100.0, 100.0, 500.0], [100.0, 100.0, -5000.0], None, collision_type::WATER | collision_type::HEIGHT_MAP).unwrap();
        assert!(w.0[2].abs() < 1e-6 && w.1[2] == 1.0, "the sea's surface: {w:?}");
        assert!((c.cast([100.0, 100.0, 500.0], [100.0, 100.0, -5000.0], None, collision_type::DEFAULT).unwrap().0[2] + 2048.0).abs() < 0.01, "under it by default");
    }

    /// ui.create: a window from a template (its content into the template's slot), a
    /// child found by name, a click sent back to the button's own callback, update and
    /// destroy.
    #[test]
    fn ui_elements_are_sent_and_answer_clicks() {
        let script = "local ui = require('openmw.ui') local util = require('openmw.util') local async = require('openmw.async')\n\
            local box = { type = ui.TYPE.Image, props = { resource = ui.texture { path = 'white' }, color = util.color.rgb(0, 0, 0) },\n\
              content = ui.content { { name = 'slot', external = { slot = true }, props = { position = util.vector2(4, 4) } } } }\n\
            local el\n\
            el = ui.create({ layer = 'Windows', template = box, props = { relativePosition = util.vector2(0.5, 0.5), anchor = util.vector2(0.5, 0.5) },\n\
              content = ui.content { { name = 'title', type = ui.TYPE.Text, props = { text = 'Hello', textSize = 18 } },\n\
                { name = 'ok', type = ui.TYPE.Text, props = { text = 'OK' }, events = { mouseClick = async:callback(function() print('clicked') el.layout.content.title.props.text = 'Bye' el:update() end) } } } })\n\
            return { engineHandlers = { onUpdate = function() end } }";
        let mut esc = String::from("\"");
        crate::json::escape_into(script, &mut esc);
        esc.push('"');
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/ui.lua","flags":["PLAYER"]}}],"sources":{{"scripts/t/ui.lua":{esc}}},"files":[],"weathers":["Clear"]}}"#);
        let mut r = runner();
        let a = r.call("__wg_start", &start).unwrap();
        assert!(a.contains(r#""k":"ui""#) && a.contains(r#""layer":"Windows""#), "{a}");
        // The template's image first, the node's content inside its slot.
        assert!(a.contains(r#""path":"white""#) && a.contains(r#""text":"Hello""#), "{a}");
        // The node's own content is put in the template's slot (paths `r.s1`...), the slot
        // itself is the template's (`r.t1`).
        assert!(a.contains(r#""name":"slot""#) && a.contains(r#""path":"r.t1""#) && a.contains(r#""path":"r.s1""#), "the content inside the slot: {a}");
        // The button's path, then a click on it.
        // The button is the slot's second (`r.s2`), the one with a click.
        let path = "r.s2";
        assert!(a.contains(r#""events":["mouseClick"]"#) && a.contains(r#""path":"r.s2""#), "{a}");
        let got = r.call("__wg_step", &format!(r#"{{"dt":0.05,"ui":[{{"id":"e1","path":"{path}","event":"mouseClick","x":3,"y":4}}]}}"#)).unwrap();
        assert!(got.contains(r#""text":"clicked""#) && got.contains(r#""text":"Bye""#), "{got}");
    }

    /// `openmw.animation` (Static: "Work on LUA stuff"): a group played is sent to the page
    /// with its bone groups, `isPlaying` and `getActiveGroup` answer it at once, a queued one
    /// waits behind it, and the page's word on what each bone group plays (`anims`) is what
    /// they answer after - the idle's '' once the group ended there.
    #[test]
    fn animation_groups_are_played_and_end_where_the_page_says() {
        let script = "local anim = require('openmw.animation') local self = require('openmw.self') local n = 0\n\
            local B = anim.BONE_GROUP\n\
            return { engineHandlers = { onUpdate = function() n = n + 1\n\
              if n == 1 then anim.playBlended(self, 'idle3', { loops = 2, speed = 1.5 })\n\
                anim.playBlended(self, 'attack1', { blendMask = anim.BLEND_MASK.UpperBody })\n\
                anim.playQueued(self, 'idle2', { blendMask = anim.BLEND_MASK.LowerBody }) end\n\
              print('frame', n, anim.isPlaying(self, 'Idle3'), anim.getActiveGroup(self, B.LowerBody), anim.getActiveGroup(self, B.RightArm), anim.isPlaying(self, 'Hit1'))\n\
              if n == 3 then anim.cancel(self, 'idle3') anim.clearAnimationQueue(self, false) end end } }";
        let mut esc = String::from("\"");
        crate::json::escape_into(script, &mut esc);
        esc.push('"');
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/a.lua","flags":["NPC"]}}],"sources":{{"scripts/t/a.lua":{esc}}},"files":[],"weathers":["Clear"]}}"#);
        let mut r = runner();
        r.call("__wg_start", &start).unwrap();
        let obj = r#""objects":{"n1":{"id":"guard","tag":"NPC_","pos":[0,0,0],"rot":[0,0,0],"scale":1,"enabled":true,"cell":{"name":"","ext":true,"gx":0,"gy":0}}}"#;
        let a = r.call("__wg_step", &format!(r#"{{"dt":0.05,{obj}}}"#)).unwrap();
        assert!(a.contains(r#""k":"anim""#) && a.contains(r#""group":"idle3""#) && a.contains(r#""loops":2"#) && a.contains(r#""speed":1.5"#) && a.contains(r#""mask":15"#), "{a}");
        assert!(a.contains(r#""group":"attack1""#) && a.contains(r#""mask":14"#), "the upper body's: {a}");
        assert!(a.contains(r#""group":"idle2""#) && a.contains(r#""queued":true"#), "queued: {a}");
        // The legs keep idle3 (idle2 waits for them); the arms took attack1.
        assert!(a.contains(r#""text":"frame 1 true idle3 attack1 false""#), "{a}");
        // The page says what plays, then that it ended.
        let b = r.call("__wg_step", r#"{"dt":0.05,"anims":{"n1":["Idle3","Attack1","Attack1","Attack1"]}}"#).unwrap();
        assert!(b.contains(r#""text":"frame 2 true Idle3 Attack1 false""#), "{b}");
        let c = r.call("__wg_step", r#"{"dt":0.05,"anims":{"n1":["Idle3","Attack1","Attack1","Attack1"]}}"#).unwrap();
        assert!(c.contains(r#""k":"animStop""#) && c.contains(r#""k":"animClear""#), "cancel and the queue cleared tell the page: {c}");
        let d = r.call("__wg_step", r#"{"dt":0.05,"anims":{}}"#).unwrap();
        assert!(d.contains(r#""text":"frame 4 false   false""#), "{d}");
    }

    /// `openmw.animation`'s options as OpenMW reads them (animationbindings.cpp): playQueued
    /// loops for ever by default; `startKey`, `stopKey` and `startPoint` go to the page (the
    /// defaults are not sent); a negative speed is refused. addVfx sends the model, its id and
    /// whether it loops; a looping one with the same id on the same bone is not added twice;
    /// removeVfx and removeAllVfx tell the page; world.vfx.spawn sends a place.
    #[test]
    fn animation_options_and_vfx_reach_the_page() {
        let script = "local anim = require('openmw.animation') local self = require('openmw.self') local n = 0\n\
            return { engineHandlers = { onUpdate = function() n = n + 1 if n > 1 then return end\n\
              anim.playQueued(self, 'idle2')\n\
              anim.playBlended(self, 'weapononehand', { startKey = 'Chop Start', stopKey = 'chop min hit', startPoint = 0.25, priority = anim.PRIORITY.Weapon })\n\
              print('speed', pcall(anim.playBlended, self, 'idle3', { speed = -1 }))\n\
              anim.addVfx(self, 'meshes/e/magic_hit.nif', { loop = true, vfxId = 'glow' })\n\
              anim.addVfx(self, 'meshes/e/magic_hit.nif', { loop = true, vfxId = 'glow' })\n\
              anim.addVfx(self, 'meshes/e/magic_cast.nif')\n\
              anim.removeVfx(self, 'glow') anim.addVfx(self, 'meshes/e/magic_hit.nif', { loop = true, vfxId = 'glow' })\n\
              anim.removeAllVfx(self) end } }";
        let global = "local world = require('openmw.world') local util = require('openmw.util') local done = false\n\
            return { engineHandlers = { onUpdate = function() if done then return end done = true\n\
              world.vfx.spawn('meshes/e/magic_area.nif', util.vector3(1, 2, 3), { scale = 2, vfxId = 'a' }) world.vfx.remove('a') end } }";
        let q = |s: &str| { let mut o = String::from("\""); crate::json::escape_into(s, &mut o); o.push('"'); o };
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/a.lua","flags":["NPC"]}},{{"path":"scripts/t/g.lua","flags":["GLOBAL"]}}],"sources":{{"scripts/t/a.lua":{},"scripts/t/g.lua":{}}},"files":[],"weathers":["Clear"]}}"#, q(script), q(global));
        let mut r = runner();
        r.call("__wg_start", &start).unwrap();
        let obj = r#""objects":{"n1":{"id":"guard","tag":"NPC_","pos":[0,0,0],"rot":[0,0,0],"scale":1,"enabled":true,"cell":{"name":"","ext":true,"gx":0,"gy":0}}}"#;
        let a = r.call("__wg_step", &format!(r#"{{"dt":0.05,{obj}}}"#)).unwrap();
        let an = effects_of(&a, "anim");
        assert!(an.len() == 2 && an[0]["loops"] == -1 && an[0]["queued"] == true && an[0].get("startKey").is_none(), "{a}");
        assert!(an[1]["startKey"] == "chop start" && an[1]["stopKey"] == "chop min hit" && an[1]["startPoint"].as_f64() == Some(0.25), "{a}");
        assert!(a.contains(r#""text":"speed false"#), "{a}");
        // The global script's first (global scripts run before local ones).
        let (w, v): (Vec<_>, Vec<_>) = effects_of(&a, "vfx").into_iter().partition(|e| e.get("pos").is_some());
        assert_eq!(v.len(), 3, "the second looping glow is not added: {a}");
        assert!(v[0]["key"] == "n1" && v[0]["model"] == "meshes/e/magic_hit.nif" && v[0]["id"] == "glow" && v[0]["loop"] == true, "{a}");
        assert!(v[1]["loop"] == false && v[1]["id"] == "" && v[2]["id"] == "glow", "added again once removed: {a}");
        assert!(w.len() == 1 && w[0]["pos"].as_array().map(|p| p.iter().filter_map(|x| x.as_f64()).collect::<Vec<_>>()) == Some(vec![1.0, 2.0, 3.0]) && w[0]["scale"].as_f64() == Some(2.0) && w[0]["id"] == "a", "{a}");
        let st = effects_of(&a, "vfxStop");
        assert!(st.len() == 3 && st[0]["world"] == true && st[1]["id"] == "glow" && st[2].get("id").is_none(), "{a}");
    }

    /// AiWander's idle chances from Lua (`idle = { idle2 = 60, ... }`) go to the page as eight
    /// numbers, Idle2 first, for the wanderer's waits (77_wg_ai.js `pickIdle`).
    #[test]
    fn a_wanderer_s_idle_chances_reach_the_page() {
        let script = "local self = require('openmw.self') local n = 0\n\
            return { engineHandlers = { onUpdate = function() n = n + 1 if n == 1 then self:_startAiWander(500, 0, { idle2 = 60, idle4 = 20 }) end end } }";
        let mut esc = String::from("\"");
        crate::json::escape_into(script, &mut esc);
        esc.push('"');
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/w.lua","flags":["NPC"]}}],"sources":{{"scripts/t/w.lua":{esc}}},"files":[],"weathers":["Clear"]}}"#);
        let mut r = runner();
        r.call("__wg_start", &start).unwrap();
        let obj = r#""objects":{"n1":{"id":"guard","tag":"NPC_","pos":[0,0,0],"rot":[0,0,0],"scale":1,"enabled":true,"cell":{"name":"","ext":true,"gx":0,"gy":0}}}"#;
        let a = r.call("__wg_step", &format!(r#"{{"dt":0.05,{obj}}}"#)).unwrap();
        assert!(a.contains(r#""k":"ai""#) && a.contains(r#""kind":"wander""#) && a.contains(r#""idle":[60,0,20,0,0,0,0,0]"#), "{a}");
    }

    /// A window made as Horizontal Compass and BetterBars make theirs: a root on the HUD, its
    /// parts `ui.create`d with no layer and added to its content after it was created, then each
    /// updated on its own. Each is drawn as part of the root (the root sent, with the part in
    /// it), never as a window of its own laid out against the screen; parts added after
    /// `ui.create` are in the root's first drawing; and many updates in a frame send it once.
    #[test]
    fn a_part_updated_alone_is_drawn_in_its_window() {
        let script = "local ui = require('openmw.ui') local util = require('openmw.util')\n\
            local root = ui.create { layer = 'HUD', type = ui.TYPE.Widget, props = { relativeSize = util.vector2(1, 1) }, content = ui.content {} }\n\
            local bar = ui.create { type = ui.TYPE.Image, props = { relativeSize = util.vector2(0, 1), size = util.vector2(120, -4) } }\n\
            local strip = ui.create { type = ui.TYPE.Widget, props = { size = util.vector2(6144, 28) }, content = ui.content {} }\n\
            root.layout.content:add(bar) root.layout.content:add(strip)\n\
            local n = 0\n\
            return { engineHandlers = { onFrame = function() n = n + 1\n\
              if n == 2 then bar.layout.props.size = util.vector2(60, -4) bar:update() strip.layout.props.position = util.vector2(-30, 0) strip:update() bar:update() end\n\
            end } }";
        let mut esc = String::from("\"");
        crate::json::escape_into(script, &mut esc);
        esc.push('"');
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/hud.lua","flags":["PLAYER"]}}],"sources":{{"scripts/t/hud.lua":{esc}}},"files":[],"weathers":["Clear"],"gmst":{{}}}}"#);
        let mut r = runner();
        let a = r.call("__wg_start", &start).unwrap();
        let step = r#"{"dt":0.05,"objects":{},"actors":{}}"#;
        let b = r.call("__wg_step", step).unwrap();
        let c = r.call("__wg_step", step).unwrap();
        for (when, out) in [("start", &a), ("first frame", &b), ("second frame", &c)] {
            // Every window sent is the HUD root: never a part alone (which would have no layer: `Windows`).
            assert!(!out.contains(r#""layer":"Windows""#), "{when}: a part was drawn as a window: {out}");
        }
        // The first drawing holds both parts, added after the root was created.
        let first = format!("{a}{b}");
        assert!(first.contains(r#""layer":"HUD""#) && first.contains(r#""x":120"#) && first.contains(r#""x":6144"#), "{first}");
        // The second frame's three updates: the root, once, with both changes.
        assert_eq!(c.matches(r#""k":"ui""#).count(), 1, "{c}");
        assert!(c.contains(r#""x":60"#) && c.contains(r#""x":-30"#) && c.contains(r#""x":6144"#), "{c}");
    }

    /// The second 2026-11-19 log's failures, each as the mod did it: a global group's settings
    /// read from an actor (FollowerDetectionUtil, Sneak), `table.unpack` (fresh-loot), the
    /// player's interfaces absent from a global script (TakeCover), `I.Projectiles.TYPES`,
    /// skills and attributes by id (skill-evolution, MRF), GMSTs in any case and text ones
    /// (InventoryExtender, NCG), records by id and `record(nil)` (FriendlierFire, ngarde),
    /// reading a script through `vfs.open` (MSS), and a menu script's ambient, triggers and
    /// layers (Sneak's renderers, BetterBars).
    #[test]
    fn the_second_log_s_mods_go_on() {
        let global = "local s = require('openmw.storage') local I = require('openmw.interfaces') local core = require('openmw.core')\n\
            s.globalSection('SettingsX'):set('every', 0.2)\n\
            print('g', s.playerSection == nil, I.Controls == nil, I.Projectiles.TYPES.Magic, table.unpack({ 7, 8 }), table.pack(1, 2).n,\n\
              core.stats.Skill.records.unarmored.attribute, core.stats.Attribute.records.personality.name, #core.stats.Skill.records,\n\
              core.getGMST('fontcolor_color_normal'), core.getGMST('sFatigue'), core.getGMST('SFATIGUE'))\n\
            return {}";
        let npc = "local s = require('openmw.storage') local types = require('openmw.types') local self = require('openmw.self') local vfs = require('openmw.vfs')\n\
            local n = 0\n\
            return { engineHandlers = { onUpdate = function() n = n + 1 if n > 1 then return end\n\
              local f = vfs.open('scripts/t/g.lua')\n\
              print('a', s.globalSection('SettingsX'):get('every'), s.playerSection == nil, types.NPC.records[self.recordId] ~= nil,\n\
                types.NPC.records[3] == nil, types.Weapon.record(nil) == nil, f:read('*l'), select(2, vfs.open('x.txt')) ~= nil)\n\
            end } }";
        let menu = "local ambient = require('openmw.ambient') local input = require('openmw.input') local ui = require('openmw.ui')\n\
            if not input.triggers['MenuMouseWheelUp'] then input.registerTrigger({ key = 'MenuMouseWheelUp', l10n = 'none', name = 'x', description = '' }) end\n\
            print('m', ambient ~= nil, input.triggers['MenuMouseWheelUp'] ~= nil, ui.layers.indexOf('Modal') ~= nil, ui.layers[1].size.x)\n\
            return {}";
        let src = |t: &str| {
            let mut e = String::from("\"");
            crate::json::escape_into(t, &mut e);
            e.push('"');
            e
        };
        let start = format!(
            r#"{{"scripts":[{{"path":"scripts/t/g.lua","flags":["GLOBAL"]}},{{"path":"scripts/t/n.lua","flags":["NPC"]}},{{"path":"scripts/t/m.lua","flags":["MENU"]}}],"sources":{{"scripts/t/g.lua":{},"scripts/t/n.lua":{},"scripts/t/m.lua":{}}},"files":[],"weathers":["Clear"],"gmst":{{}},"gmstText":{{"sfatigue":"Fatigue"}}}}"#,
            src(global),
            src(npc),
            src(menu)
        );
        let mut r = runner();
        let a = r.call("__wg_start", &start).unwrap();
        let step = r#"{"dt":0.05,"objects":{"n1":{"id":"guard","tag":"NPC_","pos":[0,0,0],"rot":[0,0,0],"scale":1,"enabled":true,"cell":{"name":"","ext":true,"gx":0,"gy":0}}},"actors":{"n1":{"hp":50}}}"#;
        let b = r.call("__wg_step", step).unwrap();
        let all = format!("{a}{b}");
        assert!(all.contains(r#""text":"g true true Magic 7 2 speed Personality 27 202,165,96 Fatigue Fatigue""#), "{all}");
        assert!(all.contains(r#""text":"a 0.2 true true true true local s = require('openmw.storage') local I = require('openmw.interfaces') local core = require('openmw.core') true""#), "{all}");
        assert!(all.contains(r#""text":"m true true true 1920""#), "{all}");
        assert!(!all.contains("error"), "{all}");
    }

    /// What Static's load order called that the preview did not answer (2026-11-19's log): each
    /// answered, so the mods go on - skills and attributes, the AI ratings, races, the older
    /// field names, colours with methods, every font colour and the load order's GMSTs, the
    /// async ray, the input switches; the player's `I.Controls` is not an NPC's (OpenMW's either).
    #[test]
    fn what_a_big_load_order_calls_is_answered() {
        let script = "local types = require('openmw.types') local self = require('openmw.self') local core = require('openmw.core')\n\
            local util = require('openmw.util') local nearby = require('openmw.nearby') local input = require('openmw.input') local I = require('openmw.interfaces')\n\
            local n = 0\n\
            return { engineHandlers = { onUpdate = function() n = n + 1 if n > 1 then return end\n\
              local got\n\
              nearby.asyncCastRenderingRay(function(r) got = r end, util.vector3(0, 0, 0), util.vector3(0, 0, 10))\n\
              print('ok', types.NPC.stats.skills.marksman(self).base, types.Actor.stats.attributes.speed(self).modified,\n\
                types.Actor.stats.ai.flee(self).base, types.NPC.races.records['dark elf'].id, util.color.rgb(1, 0, 0):asHex(),\n\
                core.getGMST('FontColor_color_count'), core.getGMST('FontColor_color_anything'), core.getGMST('fCombatDistance'),\n\
                got ~= nil, input.CONTROL_SWITCH.Controls, types.Actor.stance(self), types.NPC.isSwimming(self), types.Actor.getWalkSpeed(self),\n\
                next(types.Player.spells(self)) == nil, types.Player.activeSpells ~= nil, self.owner.recordId == nil, types.NPC.record(self).model, I.Controls == nil)\n\
            end } }";
        let mut esc = String::from("\"");
        crate::json::escape_into(script, &mut esc);
        esc.push('"');
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/c.lua","flags":["NPC"]}}],"sources":{{"scripts/t/c.lua":{esc}}},"files":[],"weathers":["Clear"],"gmst":{{"fcombatdistance":128}}}}"#);
        let mut r = runner();
        r.call("__wg_start", &start).unwrap();
        let step = r#"{"dt":0.05,"objects":{"n1":{"id":"guard","tag":"NPC_","model":"guard.nif","pos":[0,0,0],"rot":[0,0,0],"scale":1,"enabled":true,"cell":{"name":"","ext":true,"gx":0,"gy":0}}},"actors":{"n1":{"hp":50,"rates":[30,70,40,0],"walk":170,"run":330}}}"#;
        let got = r.call("__wg_step", step).unwrap();
        assert!(got.contains(r#""text":"ok 30 50 40 dark elf ff0000 223,201,159 202,165,96 128 true playercontrols 0 false 170 true true true guard.nif true""#), "{got}");
    }

    /// Static's 2026-11-19 log, the rest: a mod's settings registered in its MENU script have
    /// their defaults for its player and global scripts (FollowerDetectionUtil, ImpactEffects;
    /// a timer's period from a setting, signpost-fast-travel's nil compare); and tables keyed by
    /// OpenMW's enums ("table index is nil" in the equipment and loot mods).
    #[test]
    fn a_mod_s_menu_settings_and_enums_are_there() {
        let q = |s: &str| { let mut o = String::from("\""); crate::json::escape_into(s, &mut o); o.push('"'); o };
        let menu = "local I = require('openmw.interfaces')\n\
            I.Settings.registerPage { key = 'Fdu', l10n = 'Fdu', name = 'Fdu' }\n\
            I.Settings.registerGroup { key = 'SettingsFdu', page = 'Fdu', l10n = 'Fdu', name = 'n', permanentStorage = true,\n\
              settings = { { key = 'checkFollowersEvery', renderer = 'number', name = 'n', default = 2 }, { key = 'enabled', renderer = 'checkbox', name = 'n', default = true } } }";
        let player = "local storage = require('openmw.storage') local types = require('openmw.types') local core = require('openmw.core')\n\
            local s = storage.playerSection('SettingsFdu')\n\
            local bySlot = { [types.Actor.EQUIPMENT_SLOT.CarriedRight] = 'right', [types.Weapon.TYPE.MarksmanBow] = 'bow' }\n\
            local byEffect = { [core.magic.EFFECT_TYPE.FireDamage] = 'fire', [core.magic.RANGE.Target] = 'far' }\n\
            print('player', s:get('checkFollowersEvery') * 2, s:get('enabled'), bySlot[16], bySlot[9], byEffect.firedamage, byEffect[2], core.magic.SPELL_TYPE.Power)\n\
            return {}";
        let global = "local storage = require('openmw.storage') local time = require('openmw_aux.time')\n\
            local every = storage.globalSection('SettingsFdu'):get('checkFollowersEvery')\n\
            time.runRepeatedly(function() end, every * time.second)\n\
            print('global', every)\n\
            return {}";
        // OpenMW's openmw_aux/time.lua's check, as it stands at line 90 (the period compared with 0).
        let aux_time = "local time = { second = 1 } function time.runRepeatedly(fn, period) if period <= 0 then error('Period must be positive') end end return time";
        let start = format!(r#"{{"scripts":[{{"path":"scripts/fdu/settings.lua","flags":["MENU"]}},{{"path":"scripts/fdu/player.lua","flags":["PLAYER"]}},{{"path":"scripts/fdu/global.lua","flags":["GLOBAL"]}}],
            "sources":{{"scripts/fdu/settings.lua":{},"scripts/fdu/player.lua":{},"scripts/fdu/global.lua":{},"openmw_aux/time.lua":{}}},"files":[],"weathers":["Clear"]}}"#,
            q(menu), q(player), q(global), q(aux_time));
        let mut r = runner();
        let a = r.call("__wg_start", &start).unwrap();
        assert!(a.contains(r#""text":"player 4 true right bow fire far 5""#), "{a}");
        assert!(a.contains(r#""text":"global 2""#), "{a}");
        assert!(!a.contains("error"), "nothing failed: {a}");
    }

    /// OpenMW's Lua controls: `self:enableAI(false)` and `self.controls` are sent to the page,
    /// which moves the actor by them (actors.cpp's `mDisableAI`; MaxYari's mods drive NPCs so).
    #[test]
    fn lua_controls_reach_the_page() {
        let script = "local self = require('openmw.self') local n = 0\n\
            return { engineHandlers = { onUpdate = function() n = n + 1\n\
              if n == 1 then self:enableAI(false) self.controls.movement = 1 self.controls.run = true end\n\
              if n == 3 then self.controls.movement = 0 self.controls.run = false self:enableAI(true) end end } }";
        let mut esc = String::from("\"");
        crate::json::escape_into(script, &mut esc);
        esc.push('"');
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/m.lua","flags":["NPC"]}}],"sources":{{"scripts/t/m.lua":{esc}}},"files":[],"weathers":["Clear"]}}"#);
        let mut r = runner();
        r.call("__wg_start", &start).unwrap();
        let obj = r#""objects":{"n1":{"id":"guard","tag":"NPC_","pos":[0,0,0],"rot":[0,0,0],"scale":1,"enabled":true,"cell":{"name":"","ext":true,"gx":0,"gy":0}}}"#;
        let a = r.call("__wg_step", &format!(r#"{{"dt":0.05,{obj}}}"#)).unwrap();
        assert!(a.contains(r#""k":"aiEnable""#) && a.contains(r#""on":false"#), "{a}");
        assert!(a.contains(r#""k":"controls""#) && a.contains(r#""m":1"#) && a.contains(r#""run":true"#), "{a}");
        let b = r.call("__wg_step", r#"{"dt":0.05}"#).unwrap();
        assert!(!b.contains(r#""k":"controls""#), "said again only when it changes: {b}");
        let c = r.call("__wg_step", r#"{"dt":0.05}"#).unwrap();
        assert!(c.contains(r#""m":0"#) && c.contains(r#""on":true"#), "{c}");
    }

    #[test]
    fn scripts_turned_off_are_named_by_path_in_any_case() {
        let off = vec!["scripts/mod/a.lua".to_string(), OFF_BUILTINS.to_string()];
        assert!(is_off(&off, "Scripts\\Mod\\A.lua"));
        assert!(!is_off(&off, "scripts/mod/b.lua"));
    }

    /// What mods on a real install called that the preview lacked (Static, 2026-11-03):
    /// `core.getRealFrameDuration`, `camera.getThirdPersonDistance`, `types.Player.quests`,
    /// `world.mwscript.getGlobalScript`; and a handler failing every frame is named once.
    #[test]
    fn what_mods_call_answers_and_errors_are_named_once() {
        let player = "local core = require('openmw.core') local camera = require('openmw.camera') local types = require('openmw.types') local self = require('openmw.self')\n\
            local done = false\n\
            return { engineHandlers = { onUpdate = function(dt) if done then return end done = true\n\
              local q = types.Player.quests(self)\n\
              print('frame', core.getRealFrameDuration(), 'tpd', camera.getThirdPersonDistance(), 'stage', q['MS_Lookout'].stage, q.ms_lookout.started)\n\
              q.ms_other:addJournalEntry(20) end } }";
        let global = "local world = require('openmw.world') local said = false\n\
            return { engineHandlers = { onUpdate = function() local s = world.mwscript.getGlobalScript('BountyScript')\n\
              if not said then said = true print('bounty', s.variables.cancel, world.mwscript.getGlobalScript('NotRunning')) end\n\
              error('every frame') end } }";
        let q = |s: &str| { let mut o = String::from("\""); crate::json::escape_into(s, &mut o); o.push('"'); o };
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/p.lua","flags":["PLAYER"]}},{{"path":"scripts/t/g.lua","flags":["GLOBAL"]}}],
            "sources":{{"scripts/t/p.lua":{},"scripts/t/g.lua":{}}},"files":[],"weathers":["Clear"]}}"#, q(player), q(global));
        let mut r = runner();
        r.call("__wg_start", &start).unwrap();
        let step = r#"{"dt":0.05,"journal":{"ms_lookout":10},"mwlocals":{"global:bountyscript":{"script":"BountyScript","vars":{"cancel":1}}}}"#;
        let got = r.call("__wg_step", step).unwrap();
        assert!(got.contains(r#""text":"frame 0.05 tpd 192 stage 10 true""#), "{got}");
        assert!(got.contains(r#""k":"journal""#) && got.contains(r#""id":"ms_other""#) && got.contains(r#""v":20"#), "{got}");
        assert!(got.contains(r#""text":"bounty 1 nil""#), "{got}");
        assert!(got.contains("every frame"), "{got}");
        let again = r.call("__wg_step", r#"{"dt":0.05}"#).unwrap();
        assert!(!again.contains("every frame"), "the same error is not named again: {again}");
    }

    /// What mods check before they start (Static, 2026-11-03): `core.API_REVISION` is the
    /// install's (NGarde refused 100, wanting 129), and `core.contentFiles` is the load order
    /// (Go Home! refused to start when `has` said every plugin was loaded).
    #[test]
    fn the_install_revision_and_the_load_orders_content() {
        let global = "local core = require('openmw.core') local said = false\n\
            return { engineHandlers = { onUpdate = function() if said then return end said = true\n\
              local cf = core.contentFiles\n\
              print('rev', core.API_REVISION, cf.has('morrowind.ESM'), cf.has('NPC Schedule.esp'), cf.indexOf('Mod.omwaddon'), cf.indexOf('nope.esp'), #cf.list) end } }";
        let q = |s: &str| { let mut o = String::from("\""); crate::json::escape_into(s, &mut o); o.push('"'); o };
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/g.lua","flags":["GLOBAL"]}}],
            "sources":{{"scripts/t/g.lua":{}}},"files":[],"weathers":["Clear"],"content":["Morrowind.esm","Mod.omwaddon"],"apiRevision":166}}"#, q(global));
        let mut r = runner();
        r.call("__wg_start", &start).unwrap();
        let got = r.call("__wg_step", r#"{"dt":0.05}"#).unwrap();
        assert!(got.contains(r#""text":"rev 166 true false 2 nil 2""#), "{got}");
    }

    /// An install's revision by its `resources/version`; a version newer than any known, or
    /// none, gets the newest release's.
    #[test]
    fn api_revision_from_the_install() {
        let d = std::env::temp_dir().join(format!("wg_apirev_{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("version"), "0.51.0\r\nabc\r\n").unwrap();
        assert_eq!(api_revision(Some(&d)), 129);
        std::fs::write(d.join("version"), "0.52.0\r\n4ff261bf\r\n").unwrap();
        assert_eq!(api_revision(Some(&d)), 166);
        assert_eq!(api_revision(None), 166);
        let _ = std::fs::remove_dir_all(&d);
    }

    /// Keys over the Preview reach a player script's onKeyPress and input.isKeyPressed; an
    /// exterior square entered for the first time calls the global scripts' onNewExterior,
    /// once a square.
    #[test]
    fn keys_and_new_exteriors_reach_the_scripts() {
        let player = "local input = require('openmw.input')\n\
            return { engineHandlers = { onKeyPress = function(k) print('key', k.code == input.KEY.E, k.symbol, input.isKeyPressed(input.KEY.E)) end,\n\
              onKeyRelease = function(k) print('up', input.isKeyPressed(k.code)) end } }";
        let global = "return { engineHandlers = { onNewExterior = function(c) print('new', c.gridX, c.gridY) end } }";
        let q = |s: &str| { let mut o = String::from("\""); crate::json::escape_into(s, &mut o); o.push('"'); o };
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/p.lua","flags":["PLAYER"]}},{{"path":"scripts/t/g.lua","flags":["GLOBAL"]}}],
            "sources":{{"scripts/t/p.lua":{},"scripts/t/g.lua":{}}},"files":[],"weathers":["Clear"]}}"#, q(player), q(global));
        let mut r = runner();
        r.call("__wg_start", &start).unwrap();
        let a = r.call("__wg_step", r#"{"dt":0.05,"player":{"pos":[100,100,0],"cell":{"name":"","ext":true,"gx":-2,"gy":-9}},"keys":[{"code":8,"down":true,"symbol":"e"}]}"#).unwrap();
        assert!(a.contains(r#""text":"key true e true""#) && a.contains(r#""text":"new -2 -9""#), "{a}");
        let b = r.call("__wg_step", r#"{"dt":0.05,"keys":[{"code":8,"down":false}]}"#).unwrap();
        assert!(b.contains(r#""text":"up false""#) && !b.contains("new -2"), "once a square: {b}");
        let c = r.call("__wg_step", r#"{"dt":0.05,"player":{"pos":[9000,100,0],"cell":{"name":"","ext":true,"gx":-1,"gy":-9}}}"#).unwrap();
        assert!(c.contains(r#""text":"new -1 -9""#), "{c}");
    }

    /// The effects of an answer (`__wg_step`, `__wg_start`) of kind `k`.
    fn effects_of(a: &str, k: &str) -> Vec<serde_json::Value> {
        let v: serde_json::Value = serde_json::from_str(a).unwrap();
        v["effects"].as_array().into_iter().flatten().filter(|e| e["k"] == k).cloned().collect()
    }

    /// OpenMW's input actions and triggers (inputactions.cpp): a binding computed from the
    /// action it depends on, after it, each frame; a handler called when the value changes; a
    /// cycle and a second registration refused; a value read as the wrong type refused; a key
    /// OpenMW binds an action to by default pressing it (`isActionPressed`, onInputAction);
    /// a trigger's handlers called by activateTrigger; getKeyName as SDL names the key.
    #[test]
    fn input_actions_bind_and_trigger_as_openmw_does() {
        let player = "local input = require('openmw.input') local async = require('openmw.async')\n\
            input.registerAction { key = 'Fwd', l10n = 'T', name = '', description = '', type = input.ACTION_TYPE.Range, defaultValue = 0 }\n\
            input.registerAction { key = 'Half', l10n = 'T', name = '', description = '', type = input.ACTION_TYPE.Number, defaultValue = 0 }\n\
            input.bindAction('Half', async:callback(function(dt, v, fwd) return fwd / 2 end), { 'Fwd' })\n\
            input.bindAction('Fwd', async:callback(function() return input.isActionPressed(input.ACTION.MoveForward) and 1 or 0 end), {})\n\
            input.registerActionHandler('Fwd', async:callback(function(v) print('fwd changed', v) end))\n\
            input.registerTrigger { key = 'Go', l10n = 'T', name = '', description = '' }\n\
            input.registerTriggerHandler('Go', async:callback(function() print('go') end))\n\
            local ok, e = pcall(input.bindAction, 'Fwd', async:callback(function(_, v) return v end), { 'Half' }) print('cycle', ok, tostring(e):match('Cyclic') ~= nil)\n\
            ok, e = pcall(input.registerAction, { key = 'Fwd', l10n = 'T', type = 2, defaultValue = 0 }) print('again', ok, tostring(e):match('already in use') ~= nil)\n\
            ok = pcall(input.getBooleanActionValue, 'Fwd') print('type', ok, input.getKeyName(input.KEY.W), input.getKeyName(input.KEY.Space))\n\
            return { engineHandlers = {\n\
              onFrame = function() print('half', string.format('%g %g', input.getNumberActionValue('Half'), input.getRangeActionValue('Fwd')), input.isIdle()) end,\n\
              onInputAction = function(id) print('action', id) if id == input.ACTION.Jump then input.activateTrigger('Go') end end } }";
        let q = |s: &str| { let mut o = String::from("\""); crate::json::escape_into(s, &mut o); o.push('"'); o };
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/p.lua","flags":["PLAYER"]}}],"sources":{{"scripts/t/p.lua":{}}},"files":[],"weathers":["Clear"]}}"#, q(player));
        let mut r = runner();
        let s = r.call("__wg_start", &start).unwrap();
        assert!(s.contains(r#""text":"cycle false true""#) && s.contains(r#""text":"again false true""#) && s.contains(r#""text":"type false W Space""#), "{s}");
        // W, OpenMW's default for MoveForward (7).
        let a = r.call("__wg_step", r#"{"dt":0.05,"keys":[{"code":26,"down":true,"symbol":"w"}]}"#).unwrap();
        assert!(a.contains(r#""text":"action 7""#) && a.contains(r#""text":"fwd changed 1""#) && a.contains(r#""text":"half 0.5 1 false""#), "{a}");
        // Still held: no change, no handler.
        let b = r.call("__wg_step", r#"{"dt":0.05}"#).unwrap();
        assert!(b.contains(r#""text":"half 0.5 1 false""#) && !b.contains("fwd changed"), "{b}");
        // E, Jump (11): the script's trigger.
        let c = r.call("__wg_step", r#"{"dt":0.05,"keys":[{"code":26,"down":false},{"code":8,"down":true,"symbol":"e"}]}"#).unwrap();
        assert!(c.contains(r#""text":"action 11""#) && c.contains(r#""text":"go""#) && c.contains(r#""text":"fwd changed 0""#) && c.contains(r#""text":"half 0 0 false""#), "{c}");
        let d = r.call("__wg_step", r#"{"dt":0.05,"keys":[{"code":8,"down":false}]}"#).unwrap();
        let e = r.call("__wg_step", r#"{"dt":0.05}"#).unwrap();
        assert!(d.contains(r#""text":"half 0 0 false""#) && e.contains(r#""text":"half 0 0 true""#), "idle once nothing is pressed: {d} {e}");
    }

    /// The camera keeps what a script sets and reads the page's view (its pitch); the console
    /// takes what is typed into the Scripts panel (onConsoleCommand, with the mode a script
    /// set) and sends back what is printed to it, with OpenMW's colors; the HUD's visibility is
    /// sent to the page.
    #[test]
    fn camera_console_and_hud_reach_the_page() {
        let player = "local camera = require('openmw.camera') local ui = require('openmw.ui') local done = false\n\
            return { engineHandlers = {\n\
              onConsoleCommand = function(mode, cmd, sel) ui.printToConsole(mode .. '|' .. cmd .. '|' .. tostring(sel ~= nil), ui.CONSOLE_COLOR.Success) ui.setConsoleMode('Lua[Test]') end,\n\
              onFrame = function() if done then return end done = true\n\
                camera.setMode(camera.MODE.ThirdPerson) camera.setExtraPitch(0.25) camera.setFieldOfView(1)\n\
                print('cam', camera.getMode() == camera.MODE.ThirdPerson, camera.MODE.FirstPerson, camera.getExtraPitch(), camera.getFieldOfView(), string.format('%.2f', camera.getPitch()), camera.getQueuedMode())\n\
                ui._setHudVisibility(false) print('hud', ui._isHudVisible()) end } }";
        let q = |s: &str| { let mut o = String::from("\""); crate::json::escape_into(s, &mut o); o.push('"'); o };
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/p.lua","flags":["PLAYER"]}}],"sources":{{"scripts/t/p.lua":{}}},"files":[],"weathers":["Clear"]}}"#, q(player));
        let mut r = runner();
        r.call("__wg_start", &start).unwrap();
        let a = r.call("__wg_step", r#"{"dt":0.05,"player":{"pos":[0,0,0],"yaw":0,"pitch":0.3,"cell":{"name":"","ext":true,"gx":0,"gy":0}}}"#).unwrap();
        assert!(a.contains(r#""text":"cam true 1 0.25 1 0.30 nil""#) && a.contains(r#""text":"hud false""#), "{a}");
        assert!(a.contains("camera.setMode: kept for the scripts"), "said once: {a}");
        assert_eq!(effects_of(&a, "hud")[0]["on"], false, "{a}");
        let b = r.call("__wg_step", r#"{"dt":0.05,"console":["luap"]}"#).unwrap();
        let c = effects_of(&b, "console");
        assert!(c.len() == 1 && c[0]["text"] == "|luap|false" && c[0]["color"] == "ff00ff", "{b}");
        assert_eq!(effects_of(&b, "consoleMode")[0]["mode"], "Lua[Test]", "{b}");
        let d = r.call("__wg_step", r#"{"dt":0.05,"console":["1+2"]}"#).unwrap();
        assert_eq!(effects_of(&d, "console")[0]["text"], "Lua[Test]|1+2|false", "{d}");
    }

    /// OpenMW's own camera, input and console built-ins (`WG_RESOURCES`), on Lua 5.4 and,
    /// when given (`WG_LUAJIT`), the install's LuaJIT: none fails; W held is MoveForward through
    /// actionbindings.lua; Tab tapped switches camera.lua's view to third person (I.Camera);
    /// `luap` then `1+2` in the console prints 3 and `luag` then `2*3` prints 6 (through the
    /// global console); I.UI.setHudVisibility reaches the page.
    #[test]
    #[ignore]
    fn openmw_camera_input_and_console_built_ins_run() {
        let res = PathBuf::from(std::env::var("WG_RESOURCES").expect("WG_RESOURCES"));
        let jit = std::env::var("WG_LUAJIT").ok();
        let mut r = Runner::new(jit.as_deref().map(Path::new), jit.is_none()).unwrap();
        let script = "local input = require('openmw.input') local camera = require('openmw.camera') local I = require('openmw.interfaces') local n = 0\n\
            return { engineHandlers = { onFrame = function() n = n + 1\n\
              print('frame', n, input.getRangeActionValue('MoveForward'), camera.getMode(), I.Camera.getPrimaryMode(), I.Controls.version ~= nil)\n\
              if n == 1 then I.UI.setHudVisibility(false) end end } }";
        let vfs = Vfs::with_roots(&[]);
        let q = |s: &str| { let mut o = String::from("\""); crate::json::escape_into(s, &mut o); o.push('"'); o };
        let start = start_json(&vfs, Some(&res), &[], &["Clear".into()], &[], &[], &[("fvanitydelay".into(), 30.0)], &[])
            .replacen("\"scripts\":[", "\"scripts\":[{\"path\":\"scripts/t/c.lua\",\"flags\":[\"PLAYER\"]},", 1)
            .replacen("\"sources\":{", &format!("\"sources\":{{\"scripts/t/c.lua\":{},", q(script)), 1);
        let mut all = r.call("__wg_start", &start).unwrap();
        let steps = [
            r#"{"dt":0.05,"player":{"pos":[0,0,0],"yaw":0,"pitch":0,"cell":{"name":"","ext":true,"gx":0,"gy":0}},"keys":[{"code":26,"down":true,"symbol":"w"}]}"#,
            r#"{"dt":0.05,"keys":[{"code":26,"down":false},{"code":43,"down":true}]}"#,
            r#"{"dt":0.05,"keys":[{"code":43,"down":false}]}"#,
            r#"{"dt":0.05,"console":["luap"]}"#,
            r#"{"dt":0.05,"console":["1+2"]}"#,
            r#"{"dt":0.05,"console":["exit()"]}"#,
            r#"{"dt":0.05,"console":["luag"]}"#,
            r#"{"dt":0.05,"console":["2*3"]}"#,
            r#"{"dt":0.05}"#,
        ];
        let mut texts = Vec::new();
        for s in steps {
            let a = r.call("__wg_step", s).unwrap();
            texts.extend(effects_of(&a, "console").into_iter().map(|e| e["text"].as_str().unwrap_or("").to_string()));
            all.push_str(&a);
        }
        assert!(!all.contains("\"kind\":\"error\""), "{}: {all}", r.backend);
        assert!(all.contains(r#""text":"frame 1 1 1 1 true""#), "MoveForward through the bindings: {all}");
        // The mod's onFrame runs before camera.lua's (it is first in the list): the switch made on the
        // third frame, when Tab came up, is read on the fourth.
        assert!(all.contains(r#""text":"frame 4 0 2 2 true""#), "Tab tapped: third person: {all}");
        assert!(all.contains(r#""k":"hud""#), "{all}");
        assert!(texts.iter().any(|t| t == "3") && texts.iter().any(|t| t == "6"), "{texts:?}");
    }

    /// OpenMW's own `mwui` templates (`WG_RESOURCES`): a player script's window from
    /// `I.MWUI.templates.boxSolid` and `textHeader` is drawn, with the border images.
    #[test]
    #[ignore]
    fn openmw_mwui_templates_draw() {
        let res = PathBuf::from(std::env::var("WG_RESOURCES").expect("WG_RESOURCES"));
        let mut r = runner();
        let script = "local ui = require('openmw.ui') local I = require('openmw.interfaces') local done = false\n\
            return { engineHandlers = { onUpdate = function() if done then return end done = true\n\
            ui.create({ layer = 'Windows', template = I.MWUI.templates.boxSolid, content = ui.content { { template = I.MWUI.templates.textHeader, props = { text = 'Mod window' } } } }) end } }";
        let vfs = Vfs::with_roots(&[]);
        let q = |s: &str| { let mut o = String::from("\""); crate::json::escape_into(s, &mut o); o.push('"'); o };
        let start = start_json(&vfs, Some(&res), &[], &["Clear".into()], &[], &[], &[], &[])
            .replacen("\"scripts\":[", "\"scripts\":[{\"path\":\"scripts/t/w.lua\",\"flags\":[\"PLAYER\"]},", 1)
            .replacen("\"sources\":{", &format!("\"sources\":{{\"scripts/t/w.lua\":{},", q(script)), 1);
        let a = r.call("__wg_start", &start).unwrap();
        assert!(!a.contains("\"kind\":\"error\""), "{a}");
        let got = r.call("__wg_step", r#"{"dt":0.05}"#).unwrap();
        assert!(!got.contains("\"kind\":\"error\""), "{got}");
        assert!(got.contains(r#""text":"Mod window""#) && got.contains("menu_thin_border"), "{got}");
    }

    /// Global scripts `(path, text)` started on Lua 5.4 under a small budget; the runner and the
    /// start's answer, and how long the start took.
    fn started(sources: &[(&str, &str)], seconds: f64, kb: u64) -> (Runner, String, std::time::Duration) {
        let (mut list, mut src) = (String::new(), String::new());
        for (i, (path, text)) in sources.iter().enumerate() {
            if i > 0 {
                list.push(',');
                src.push(',');
            }
            list.push_str(&format!(r#"{{"path":"{path}","flags":["GLOBAL"]}}"#));
            let mut esc = String::from("\"");
            crate::json::escape_into(text, &mut esc);
            esc.push('"');
            src.push_str(&format!(r#""{path}":{esc}"#));
        }
        let start = format!(r#"{{"scripts":[{list}],"sources":{{{src}}},"files":[],"weathers":["Clear"]}}"#);
        let mut r = runner();
        r.call("__wg_set_limits", &format!("{seconds},{kb}")).unwrap();
        let t = std::time::Instant::now();
        let a = r.call("__wg_start", &start).unwrap();
        (r, a, t.elapsed())
    }

    /// Security audit F2: what a mod's script can reach. No file, process, debug, loader or FFI
    /// access, and no way to the host's string table through `getmetatable`.
    #[test]
    fn a_mod_script_has_no_way_out_of_the_sandbox() {
        let script = "print(type(io), type(os.execute), type(os.remove), type(debug), type(load), type(loadstring), type(dofile), type(loadfile), type(package), type(ffi), type(getfenv), type(setfenv), type(collectgarbage))";
        let (_r, a, _) = started(&[("scripts/t/s.lua", script)], 0.5, 262_144);
        assert!(a.contains(r#""text":"nil nil nil nil nil nil nil nil nil nil nil nil nil""#), "{a}");
    }

    /// Lua source only, as OpenMW compiles it: `util.loadCode` refuses a precompiled chunk
    /// (LuaJIT runs bytecode unverified; the audit of 2026-11-23, finding 1), and so does the
    /// loader for a script file. Source still loads, in the table given or an empty one -
    /// never the host's globals.
    #[test]
    fn precompiled_chunks_are_refused() {
        let script = "local util = require('openmw.util')\n\
            local f, e = util.loadCode('\\27LJ\\2\\0bytecode', {})\n\
            local g, e2 = util.loadCode(string.char(27) .. 'Lua')\n\
            local ok = util.loadCode('return 1 + x', { x = 41 })\n\
            local bare = util.loadCode('return print == nil, require == nil')\n\
            print(f == nil, tostring(e):find('precompiled') ~= nil, g == nil, ok(), bare())";
        let (_r, a, _) = started(&[("scripts/t/b.lua", script), ("scripts/t/bin.lua", "\u{1b}LJ\u{2}x")], 0.5, 262_144);
        assert!(a.contains(r#""text":"true true true 42 true true""#), "{a}");
        assert!(a.contains("precompiled chunks are refused"), "the binary script file is refused: {a}");
    }

    /// The port of Lua's matcher (the audit of 2026-11-23, finding 4) answers as the native one
    /// does: the same script run with every repeating pattern through the port and with none,
    /// and its output compared - find (with init, plain, captures, position captures), match,
    /// gmatch (empty matches too), gsub (string, table and function replacements, `%0`-`%9`,
    /// a count), anchors, `%b`, `%f`, back-references, sets and classes.
    #[test]
    fn the_interruptible_matcher_answers_as_lua_s() {
        let script = r#"
local S = 'key = value; other=  thing ; [x] (a(b)c) "q\"uoted" 123 4.5e6 THE end\n  trailing   '
local cases = {
  { '(%w+)%s*=%s*(%w+)' }, { '^%s*(.-)%s*$' }, { '%b()' }, { '%f[%a]%a+' }, { '(["\'])(.-)%1' },
  { '%d+%.?%d*e?%d*' }, { '[%a_][%w_]*' }, { '()%s+()' }, { 'x*' }, { '[^;]+' }, { '%u+' }, { '.-;' },
  { 'a?b' }, { '[a-c]+' }, { '%[(.-)%]' }, { 'end$' }, { '%s' }, { '' },
}
local out = {}
local function put(...) local t = { ... } for i = 1, select('#', ...) do t[i] = tostring(t[i]) end out[#out + 1] = table.concat(t, '|') end
for _, c in ipairs(cases) do
  local p = c[1]
  put('find', S:find(p)) put('find7', S:find(p, 7)) put('findneg', S:find(p, -12)) put('match', S:match(p))
  local n = 0 for a, b in S:gmatch(p) do n = n + 1 if n > 50 then break end put('g', a, b) end
  put('gsubs', S:gsub(p, '<%0>')) put('gsubf', S:gsub(p, function(a) return type(a) == 'string' and a:upper() or nil end, 3))
  put('gsubt', S:gsub(p, { key = 'K', value = 'V' }))
end
put('plain', S:find('(a(b)c)', 1, true))
print(#table.concat(out, '\n'), table.concat(out, '\n'))
"#;
        let run = |small: &str| {
            let mut r = runner();
            // The Lua matcher on every pattern is slow in a debug build on a slow runner (GitHub's
            // took over the half second a call gets): this test is about answers, not time.
            r.call("__wg_set_limits", "10,262144").unwrap();
            r.call("__wg_set_pattern_small", small).unwrap();
            let mut esc = String::from("\"");
            crate::json::escape_into(script, &mut esc);
            esc.push('"');
            let start = format!(r#"{{"scripts":[{{"path":"scripts/t/p.lua","flags":["GLOBAL"]}}],"sources":{{"scripts/t/p.lua":{esc}}},"files":[],"weathers":["Clear"]}}"#);
            r.call("__wg_start", &start).unwrap()
        };
        // What the script printed (the answer's other fields come in any order on LuaJIT).
        let printed = |a: &str| -> String {
            let at = a.find(r#""text":""#).map(|i| i + 8).unwrap_or(0);
            let mut out = String::new();
            let mut esc = false;
            for c in a[at..].chars() {
                if esc { out.push(c); esc = false; continue; }
                if c == '\\' { out.push(c); esc = true; continue; }
                if c == '"' { break; }
                out.push(c);
            }
            out
        };
        let native = run("1000000000");
        let ported = run("0");
        assert!(!native.contains(r#""kind":"error""#) && native.len() > 2000, "{native}");
        let (n, p) = (printed(&native), printed(&ported));
        for (i, (a, b)) in n.split("\\n").zip(p.split("\\n")).enumerate() {
            assert_eq!(a, b, "line {i}");
        }
        assert_eq!(n, p);
    }

    /// The audit's hang: `("a"):rep(1e6):find("(.-)(.-)(.-)b")` spun in the native matcher, out of
    /// the time limit's reach. Through the port it is stopped in time and the script named.
    #[test]
    fn a_catastrophic_pattern_is_stopped() {
        let script = "local s = ('a'):rep(1000000) print(s:find('(.-)(.-)(.-)b'))";
        let (_r, a, took) = started(&[("scripts/t/hang.lua", script), ("scripts/t/after.lua", "print('after')")], 0.3, 262_144);
        assert!(a.contains("ran too long") && a.contains(r#""text":"after""#), "{a}");
        assert!(took < std::time::Duration::from_secs(10), "{took:?}");
    }

    /// Every call OpenMW documents is there (`lua_api/openmw.json`, `api_fill`): in each package a
    /// script of that kind can require, each documented function is a function; one the
    /// preview does not do answers a value of its documented type and says so once.
    #[test]
    fn every_documented_openmw_call_is_defined() {
        let api: serde_json::Value = serde_json::from_str(OPENMW_API).unwrap();
        let mut checks = String::new();
        for (pkg, ty) in api["packages"].as_object().unwrap() {
            let ty = ty.as_str().unwrap();
            // Not the ones a global script does not have (`storage.playerSection`: player and menu).
            let here = |k: &str| api["only"].get(format!("{ty}.{k}")).and_then(|o| o.as_array()).is_none_or(|o| o.iter().any(|c| c == "global"));
            // Not a metamethod (`interfaces.__index`): that is how the table answers, not a call.
            let fns: Vec<String> = api["types"][ty]["fns"].as_object().unwrap().keys().filter(|k| here(k) && !k.starts_with("__")).map(|k| format!("'{k}'")).collect();
            checks.push_str(&format!(
                "do local ok, p = pcall(require, '{pkg}') if ok and type(p) == 'table' then for _, f in ipairs({{{}}}) do if type(p[f]) ~= 'function' then missing[#missing + 1] = '{pkg}.' .. f end end checked = checked + 1 end end\n",
                fns.join(",")
            ));
        }
        // The type tables (`types.Actor`, `types.NPC`...), with what each inherits; not the ESM4 ones
        // a Morrowind load order has none of.
        let fns_of = |ty: &str| {
            let mut out: Vec<String> = Vec::new();
            let mut t = Some(ty.to_string());
            while let Some(name) = t.take() {
                let d = &api["types"][&name];
                if let Some(f) = d["fns"].as_object() {
                    out.extend(f.keys().filter(|k| !k.starts_with("__")).map(|k| format!("'{k}'")));
                }
                t = d["extends"].as_str().map(str::to_string);
            }
            out.sort();
            out.dedup();
            out
        };
        for (name, ty) in api["types"]["types"]["fields"].as_object().unwrap() {
            if name.starts_with("ESM4") {
                continue;
            }
            checks.push_str(&format!(
                "do local p = require('openmw.types').{name} if type(p) == 'table' then for _, f in ipairs({{{}}}) do if type(p[f]) ~= 'function' then missing[#missing + 1] = 'types.{name}.' .. f end end checked = checked + 1 end end\n",
                fns_of(ty.as_str().unwrap()).join(",")
            ));
        }
        let script = format!("local missing, checked = {{}}, 0\n{checks}print('checked', checked, 'missing', #missing, table.concat(missing, ' '))");
        let (mut r, a, _) = started(&[("scripts/t/api.lua", &script)], 5.0, 262_144);
        assert!(a.contains("missing 0"), "{a}");
        // The player's own packages (`openmw.self`, `nearby`, `camera`, `input`, `ui`, `ambient`), from a
        // player script.
        let mut pchecks = String::new();
        for pkg in ["openmw.self", "openmw.nearby", "openmw.camera", "openmw.input", "openmw.ui", "openmw.ambient"] {
            let ty = api["packages"][pkg].as_str().unwrap();
            pchecks.push_str(&format!(
                "do local p = require('{pkg}') for _, f in ipairs({{{}}}) do if type(p[f]) ~= 'function' then missing[#missing + 1] = '{pkg}.' .. f end end end\n",
                fns_of(ty).join(",")
            ));
        }
        let pscript = format!("local missing = {{}}\n{pchecks}print('player missing', #missing, table.concat(missing, ' '))");
        let mut esc = String::from("\"");
        crate::json::escape_into(&pscript, &mut esc);
        esc.push('"');
        let pa = r.call("__wg_start", &format!(r#"{{"scripts":[{{"path":"scripts/t/p.lua","flags":["PLAYER"]}}],"sources":{{"scripts/t/p.lua":{esc}}},"files":[],"weathers":["Clear"]}}"#)).unwrap();
        assert!(pa.contains("player missing 0"), "{pa}");
        // What is only answered by type, for the record (`WG_API_REPORT=1`).
        if std::env::var_os("WG_API_REPORT").is_some() {
            eprintln!("{}", r.call("__wg_api_stubbed", "").unwrap());
        }
        // A type a Morrowind load order has none of (ESM4's): its calls still answer, typed.
        let s2 = "local pp = require('openmw.postprocessing')\nlocal core = require('openmw.core')\n\
                  print(type(pp.load), type(core.getFormId), type(require('openmw.types').Actor.STANCE), type(require('openmw.types').ESM4Book.record('x')))";
        let (_r, b, _) = started(&[("scripts/t/b.lua", s2)], 1.0, 262_144);
        assert!(b.contains(r#""text":"function function table"#), "{b}");
    }

    /// The module calls that were only answered by type (TODO's Lua API), as OpenMW does them: bit
    /// operations, boxes, the difficulty, objects by record and by range, records a script makes,
    /// every global section, the debug toggles, vfs handles, shaders, the menu's state, and the
    /// clock: its scale, a pause, real-time timers and advanceTime bringing game timers nearer.
    #[test]
    fn the_module_calls_do_what_openmw_does() {
        let g = r#"
            local world, core, util, async = require('openmw.world'), require('openmw.core'), require('openmw.util'), require('openmw.async')
            local types, storage, dbg, vfs = require('openmw.types'), require('openmw.storage'), require('openmw.debug'), require('openmw.vfs')
            local pp, menu = require('openmw.postprocessing'), require('openmw.menu')
            local function p(...) local t = {} for i = 1, select('#', ...) do local v = select(i, ...) t[i] = type(v) == 'number' and string.format('%.10g', v) or tostring(v) end print(table.concat(t, ' ')) end
            p('bits', util.bitAnd(12, 10, 8), util.bitOr(1, 2, 4), util.bitXor(5, 3), util.bitNot(0), util.bitAnd(-1, 255))
            local b = util.box(util.vector3(1, 2, 3), util.vector3(2, 2, 2))
            p('box', b.center.x, b.halfSize.z, #b.vertices, b.vertices[7].x, b.vertices[1].z, pcall(function() b.center = 1 end))
            p('diff', core.getGameDifficulty())
            p('range', #world.getObjectsInRange(util.vector3(0, 0, 0), 100), #world.getObjectsByRecordId('wg_box'), #world.getObjectsByRecordId('wg_box', 'balmora'))
            local rec = world.createRecord(types.Miscellaneous.createRecordDraft({ name = 'Wg Thing', value = 5 }))
            local made = world.createObject(rec.id)
            p('rec', rec.id, types.Miscellaneous.records[rec.id].name, types.Miscellaneous.record(made).value, types.Miscellaneous.objectIsInstance(made), tostring(types.Weapon.records[rec.id]))
            storage.globalSection('WgA'):set('k', 1)
            p('sections', storage.allGlobalSections().WgA:get('k'))
            p('debug', tostring(dbg.isMWScriptEnabled()), dbg.RENDER_MODE.Wireframe)
            dbg.toggleMWScript() dbg.toggleRenderMode(dbg.RENDER_MODE.Wireframe)
            p('debug2', tostring(dbg.isMWScriptEnabled()))
            local f = vfs.open('scripts/t/g.lua')
            local open = vfs.type(f) f:close()
            p('vfs', open, vfs.type(f), tostring(vfs.type({})))
            local sh = pp.load('wg')
            sh:enable() sh:setFloat('strength', 0.5)
            p('shader', sh.author, sh.version, sh:isEnabled(), #pp.getChain(), pcall(pp.load, 'none'))
            p('menu', menu.getState() == menu.STATE.Running)
            world.setSimulationTimeScale(2)
            async:newUnsavableSimulationTimer(1, function()
                p('sim timer', core.getSimulationTime(), core.getRealTime())
                world.advanceTime(1)
            end)
            async:newUnsavableRealTimeTimer(0.5, function() world.unpause('menu') p('real timer', core.getRealTime(), core.getSimulationTime()) end)
            async:newUnsavableGameTimer(3600, function() print('game timer') end)
            world.pause('menu')
            p('paused', world.isWorldPaused(), world.getPausedTags().menu)
            local ups = 0
            return { engineHandlers = { onUpdate = function() ups = ups + 1 end }, eventHandlers = { Ups = function() print('ups', ups) end } }
        "#;
        let q = |t: &str| {
            let mut e = String::from("\"");
            crate::json::escape_into(t, &mut e);
            e.push('"');
            e
        };
        let start = format!(
            r#"{{"scripts":[{{"path":"scripts/t/g.lua","flags":["GLOBAL"]}}],"sources":{{"scripts/t/g.lua":{},"shaders/wg.omwfx":{}}},"files":[],"weathers":["Clear"],"difficulty":25,
               "state":{{"player":{{"pos":[10,10,0]}},"objects":{{"k1":{{"id":"wg_box","tag":"CONT","pos":[0,0,0],"cell":{{"name":"","ext":true,"gx":0,"gy":0}}}},"k2":{{"id":"wg_box","tag":"CONT","pos":[500,0,0],"cell":{{"name":"Balmora","ext":false}}}}}}}}}}"#,
            q(g),
            q("technique {\n  description = \"A test\";\n  version = \"1.0\";\n  author = \"Wg\";\n  passes = main;\n}\n")
        );
        let mut r = runner();
        let a = r.call("__wg_start", &start).unwrap();
        for want in [
            "bits 8 7 6 4294967295 255",
            "box 1 2 8 3 1 false",
            "diff 25",
            "range 2 2 1",
            "rec generated:0x1 Wg Thing 5 true nil",
            "sections 1",
            "debug true 1",
            "debug2 false",
            "vfs file closed file nil",
            "shader Wg 1.0 true 1 false",
            "menu true",
            "paused true menu",
        ] {
            assert!(a.contains(want), "{want}: {a}");
        }
        assert!(a.contains(r#""what":"mwscript""#) && a.contains(r#""what":"render:Wireframe""#), "{a}");
        assert!(!a.contains("is not run in the preview"), "{a}");
        // Paused: real time runs, simulation time does not; the real-time timer unpauses at 0.6 s.
        let b = r.call("__wg_step", r#"{"dt":0.3}"#).unwrap();
        assert!(!b.contains("real timer") && !b.contains("sim timer"), "{b}");
        let c = r.call("__wg_step", r#"{"dt":0.3}"#).unwrap();
        assert!(c.contains("real timer 0.6 0"), "{c}");
        // At twice the speed: the simulation timer's second is 0.6 s of real time on.
        r.call("__wg_step", r#"{"dt":0.3}"#).unwrap();
        let d = r.call("__wg_step", r#"{"dt":0.3}"#).unwrap();
        assert!(d.contains("sim timer 1.2 1.2"), "{d}");
        assert!(d.contains(r#""k":"hour""#) && d.contains(r#""v":13"#), "{d}");
        // advanceTime(1): the game timer's hour has passed.
        let e = r.call("__wg_step", r#"{"dt":0.01}"#).unwrap();
        assert!(e.contains("game timer"), "{e}");
    }

    /// The type tables' calls (TODO's Lua API): locks shared with MWScript, a teleport door's
    /// destination and state, a container's capacity and load, items' data and souls, an NPC's
    /// factions and disposition, the player's crime, birthsign, topics and journal.
    #[test]
    fn the_type_tables_keep_what_scripts_change() {
        let g = r#"
            local world, types, util = require('openmw.world'), require('openmw.types'), require('openmw.util')
            local function p(...) local t = {} for i = 1, select('#', ...) do local v = select(i, ...) t[i] = type(v) == 'number' and string.format('%.10g', v) or tostring(v) end print(table.concat(t, ' ')) end
            local door, chest, npc = world.getObjectsByRecordId('wg_door')[1], world.getObjectsByRecordId('wg_chest')[1], world.getObjectsByRecordId('wg_npc')[1]
            p('lock', types.Lockable.getLockLevel(chest), types.Container.isLocked(chest), types.Lockable.objectIsInstance(door), types.Lockable.objectIsInstance(npc))
            types.Lockable.lock(chest, 40) types.Lockable.setKeyRecord(chest, 'wg_key')
            p('locked', types.Container.getLockLevel(chest), types.Lockable.getKeyRecord(chest).id)
            types.Lockable.unlock(chest) types.Lockable.lock(chest)
            p('again', types.Lockable.getLockLevel(chest))
            local dp, dc = types.Door.destPosition(door), types.Door.destCell(door)
            p('door', types.Door.isTeleport(door), dp.x, dc.name, dc.isExterior, types.Door.isOpen(door), types.Door.STATE.Opening)
            types.Door.activateDoor(door)
            p('opened', types.Door.isOpen(door), types.Door.isClosed(door))
            local box = world.createObject(world.createRecord(types.Container.createRecordDraft({ name = 'Box', weight = 150 })).id)
            local rock = world.createRecord(types.Miscellaneous.createRecordDraft({ name = 'Rock', weight = 2.5 }))
            world.createObject(rock.id, 4):moveInto(types.Container.inventory(box))
            p('box', types.Container.getCapacity(box), types.Container.getEncumbrance(box))
            local gem = world.createObject(rock.id)
            types.Miscellaneous.setSoul(gem, 'Mudcrab') types.Item.itemData(gem).condition = 7
            p('gem', types.Miscellaneous.getSoul(gem), types.Miscellaneous.itemData(gem).condition, types.Item.isCarriable(gem))
            p('npc', table.concat(types.NPC.getFactions(npc), ','), types.NPC.getFactionRank(npc, 'fighters guild'))
            types.NPC.joinFaction(npc, 'mages guild') types.NPC.setFactionRank(npc, 'Mages Guild', 3) types.NPC.modifyFactionReputation(npc, 'mages guild', 5)
            types.NPC.expel(npc, 'fighters guild') types.NPC.modifyBaseDisposition(npc, world.players[1], 70)
            p('npc2', table.concat(types.NPC.getFactions(npc), ','), types.NPC.getFactionRank(npc, 'mages guild'), types.NPC.getFactionReputation(npc, 'mages guild'),
              types.NPC.isExpelled(npc, 'fighters guild'), types.NPC.getDisposition(npc, world.players[1]))
            local pl = world.players[1]
            types.Player.setCrimeLevel(pl, 120) types.Player.setBirthSign(pl, 'The Lady') types.Player.addTopic(pl, 'Latest Rumors')
            types.Player.quests(pl)['A1_1_FindSpymaster']:addJournalEntry(10)
            local j = types.Player.journal(pl)
            p('player', types.Player.getCrimeLevel(pl), types.Player.getBirthSign(pl), j.topics['latest rumors'] ~= nil, j.journalTextEntries[1].questId, j.journalTextEntries[1].stage)
        "#;
        let mut e = String::from("\"");
        crate::json::escape_into(g, &mut e);
        e.push('"');
        let start = format!(
            r#"{{"scripts":[{{"path":"scripts/t/g.lua","flags":["GLOBAL"]}}],"sources":{{"scripts/t/g.lua":{e}}},"files":[],"weathers":["Clear"],
               "state":{{"objects":{{"d":{{"id":"wg_door","tag":"DOOR","pos":[0,0,0],"cell":{{"name":"","ext":true,"gx":0,"gy":0}},"door":{{"pos":[100,200,300],"rot":[0,0,1],"cell":"Balmora, Guild of Mages"}}}},
               "c":{{"id":"wg_chest","tag":"CONT","pos":[0,0,0],"cell":{{"name":"","ext":true,"gx":0,"gy":0}}}},"n":{{"id":"wg_npc","tag":"NPC_","pos":[0,0,0],"cell":{{"name":"","ext":true,"gx":0,"gy":0}}}}}},
               "actors":{{"n":{{"hp":100,"mp":100,"fp":100,"max":[100,100,100],"items":{{}},"factions":{{"fighters guild":{{"rank":2,"rep":0}}}},"disp":40}}}}}}}}"#
        );
        let mut r = runner();
        let a = r.call("__wg_start", &start).unwrap();
        for want in [
            "lock 0 false true false",
            "locked 40 wg_key",
            "again 40",
            "door true 100 Balmora, Guild of Mages false false 1",
            "opened true false",
            "box 150 10",
            "gem mudcrab 7 true",
            "npc fighters guild 2",
            "npc2 fighters guild,mages guild 3 5 true 100",
            "player 120 the lady true a1_1_findspymaster 10",
        ] {
            assert!(a.contains(want), "{want}: {a}");
        }
        assert!(a.contains(r#""k":"lock""#) && a.contains(r#""k":"door""#), "{a}");
        assert!(!a.contains("is not run in the preview"), "{a}");
    }

    #[test]
    fn the_difficulty_is_settings_cfg_s() {
        assert_eq!(difficulty_of("[Game]\ndifficulty = 40\n"), 40);
        assert_eq!(difficulty_of("[General]\nx = 1\n"), 0);
        assert_eq!(with_difficulty(r#"{"a":1}"#, Some(-10)), r#"{"difficulty":-10,"a":1}"#);
        assert_eq!(with_difficulty(r#"{"a":1}"#, None), r#"{"a":1}"#);
    }

    /// An MWSE mod's main.lua (Static 2026-11-23): its events, timers, config, its own
    /// modules, the core tes3 calls on the scene, and the rest of MWSE answered as not run.
    #[test]
    fn an_mwse_mod_runs_on_the_preview_s_scene() {
        let main = r#"
            local cfg = require('wg.test.config')
            local conf = mwse.loadConfig('wgtest', { greet = cfg.greeting, n = 1 })
            mwse.log('[wgtest] %s %d', conf.greet, conf.n)
            event.register('initialized', function() mwse.log('initialized') end)
            event.register('loaded', function(e) mwse.log('loaded %s', tostring(e.newGame)) end)
            event.register('cellChanged', function(e) mwse.log('cell %s', e.cell.id) end)
            local frames = 0
            event.register('simulate', function(e) frames = frames + 1 end)
            event.register('activate', function(e)
                tes3.messageBox('You may not touch %s', e.target.object.id)
                return false
            end, { filter = tes3.getReference('wg_box') })
            timer.start({ duration = 0.5, callback = function() mwse.log('timer after %d frames', frames) end })
            local p = tes3.player.position
            mwse.log('player at %d,%d', p.x, p.y)
            tes3ui.showInventorySelectMenu({})
            mwse.saveConfig('wgtest', { greet = 'saved', n = 2 })
            mwse.log('saved %s', mwse.loadConfig('wgtest', {}).greet)
        "#;
        let esc = |t: &str| {
            let mut e = String::from("\"");
            crate::json::escape_into(t, &mut e);
            e.push('"');
            e
        };
        let start = format!(
            r#"{{"scripts":[],"sources":{{"mwse/mods/wg/test/main.lua":{},"mwse/mods/wg/test/config.lua":{}}},"mwse":["mwse/mods/wg/test/main.lua"],"files":[],"weathers":["Clear"],"state":{}}}"#,
            esc(main),
            esc("return { greeting = 'hello' }"),
            r#"{"player":{"pos":[100,200,0],"cell":{"name":"Balmora","ext":false}},"objects":{"k1":{"id":"wg_box","tag":"CONT","pos":[0,0,0]}}}"#
        );
        let mut r = runner();
        let a = r.call("__wg_start", &start).unwrap();
        for want in ["[wgtest] hello 1", "initialized", "loaded false", "cell Balmora", "player at 100,200", "saved saved", "tes3ui.showInventorySelectMenu is not run in the preview"] {
            assert!(a.contains(want), "{want}: {a}");
        }
        assert!(a.contains(r#""mwse":1"#), "{a}");
        // The activation an MWSE mod blocks is not done; its message is.
        let b = r.call("__wg_step", r#"{"dt":0.3,"activations":[{"key":"k1","by":"player"}]}"#).unwrap();
        assert!(b.contains("You may not touch wg_box") && !b.contains(r#""k":"activate""#), "{b}");
        let c = r.call("__wg_step", r#"{"dt":0.3}"#).unwrap();
        assert!(c.contains("timer after 2 frames"), "{c}");
        // Into another cell.
        let d = r.call("__wg_step", r#"{"dt":0.1,"player":{"cell":{"name":"","ext":true,"gx":-3,"gy":-2}}}"#).unwrap();
        assert!(d.contains("cell Wilderness"), "{d}");
    }

    /// Every call MWSE documents is there for an MWSE mod (`lua_api/mwse.json`): in each of its
    /// libraries, each function; the game's constants are the game's; a reference has its calls.
    #[test]
    fn every_documented_mwse_call_is_defined() {
        let api: serde_json::Value = serde_json::from_str(MWSE_API).unwrap();
        let mut checks = String::new();
        for lib in ["tes3", "mwse", "tes3ui", "event", "timer", "json", "mge", "lfs", "mwse.mcm"] {
            let fns: Vec<String> = api["types"][lib]["fns"].as_object().unwrap().keys().map(|k| format!("'{k}'")).collect();
            let get = if lib == "mwse.mcm" { "require('mwse.mcm')".to_string() } else { lib.to_string() };
            checks.push_str(&format!("do local p = {get} for _, f in ipairs({{{}}}) do if type(p[f]) ~= 'function' then missing[#missing + 1] = '{lib}.' .. f end end end\n", fns.join(",")));
        }
        let main = format!(
            "local missing = {{}}\n{checks}mwse.log('missing %d %s', #missing, table.concat(missing, ' '))\n\
             mwse.log('npc %d menu %s angle %s', tes3.objectType.npc, type(tes3ui.findMenu('MenuMulti')), type(tes3.player.getAngleTo))\n\
             tes3.player.data.seen = 1 mwse.log('data %d', tes3.player.data.seen)"
        );
        let mut e = String::from("\"");
        crate::json::escape_into(&main, &mut e);
        e.push('"');
        let start = format!(r#"{{"scripts":[],"sources":{{"mwse/mods/wg/api/main.lua":{e}}},"mwse":["mwse/mods/wg/api/main.lua"],"files":[],"weathers":["Clear"]}}"#);
        let mut r = runner();
        r.call("__wg_set_limits", "5,262144").unwrap();
        let a = r.call("__wg_start", &start).unwrap();
        assert!(a.contains(r#""text":"missing 0 ""#), "{a}");
        assert!(a.contains(r#""text":"npc 1598246990 menu table angle function""#), "{a}");
        assert!(a.contains(r#""text":"data 1""#), "{a}");
    }

    /// MWSE's tes3 on the scene (TODO's Lua API): getObject for every kind of record with MWSE's
    /// names and links, inventories (addItem, removeItem, getItemCount), mobiles' statistics
    /// (setStatistic, modStatistic), createReference, getCell and iterateReferences, and the
    /// events the Preview makes: keyDown, uiActivated (the HUD's MenuMulti) and combatStarted.
    #[test]
    fn mwse_s_tes3_works_on_the_scene() {
        let recs: std::collections::HashMap<&str, &str> = [
            ("mwt_sword", r#"{"id":"mwt_sword","name":"Sword","value":50,"weight":10,"model":"meshes/w/sword.nif","enchant":"mwt_ench","recordType":"WEAP"}"#),
            ("mwt_ench", r#"{"id":"mwt_ench","charge":100,"recordType":"ENCH"}"#),
            ("mwt_guard", r#"{"id":"mwt_guard","name":"Guard","race":"mwt_race","primaryFaction":"mwt_fact","primaryFactionRank":2,"baseDisposition":40,"level":12,"isMale":false,"recordType":"NPC_"}"#),
            ("mwt_race", r#"{"id":"mwt_race","name":"Dark Elf","recordType":"RACE"}"#),
            ("mwt_fact", r#"{"id":"mwt_fact","name":"Guard","recordType":"FACT"}"#),
            ("mwt_levc", r#"{"id":"mwt_levc","chanceNone":0.25,"creatures":[{"id":"mwt_rat","level":3}],"recordType":"LEVC"}"#),
            ("mwt_rat", r#"{"id":"mwt_rat","name":"Rat","level":1,"model":"meshes/r/rat.nif","recordType":"CREA"}"#),
            ("mwt_chest", r#"{"id":"mwt_chest","name":"Chest","weight":100,"recordType":"CONT"}"#),
            ("mwt_snd", r#"{"id":"mwt_snd","fileName":"sound/fx/x.wav","volume":1,"recordType":"SOUN"}"#),
        ]
        .into_iter()
        .collect();
        *RECORD_ASK.lock().unwrap() = Some(Box::new(move |_kinds: &str, id: &str| recs.get(id.to_ascii_lowercase().as_str()).map(|s| s.to_string())));
        let main = r#"
            local sword = tes3.getObject('mwt_sword')
            mwse.log('sword %s %d %s %s %s', sword.name, sword.value, sword.mesh, tostring(sword.objectType == tes3.objectType.weapon), sword.enchantment.id)
            local g = tes3.getObject('mwt_guard')
            mwse.log('guard %s %s %d %s', g.race.name, g.faction.id, g.level, tostring(g.female))
            local l = tes3.getObject('mwt_levc')
            mwse.log('lev %d %s %d', l.chanceForNothing, l.list[1].object.name, l.list[1].levelRequired)
            mwse.log('sound %s %d', tes3.getObject('mwt_snd').filename, tes3.getObject('mwt_snd').volume)
            local chest = tes3.getReference('mwt_chest')
            tes3.addItem({ reference = chest, item = 'mwt_sword', count = 3 })
            tes3.removeItem({ reference = chest, item = sword, count = 1 })
            local n = 0 for _, st in ipairs(chest.object.inventory) do n = n + st.count end
            mwse.log('chest %d %d %s', tes3.getItemCount({ reference = chest, item = 'mwt_sword' }), n, tostring(chest.object.inventory:contains('mwt_sword')))
            local guard = tes3.getReference('mwt_guard')
            local m = guard.mobile
            mwse.log('mobile %d %d %s %d', m.health.current, m.health.base, tostring(m.isDead), m.actorType)
            tes3.setStatistic({ reference = guard, name = 'health', current = 30 })
            tes3.modStatistic({ reference = guard, skill = tes3.skill.longBlade, value = 5 })
            tes3.setStatistic({ reference = guard, attribute = tes3.attribute.strength, base = 70 })
            mwse.log('stats %d %d %d', m.health.current, m.longBlade.current, m.strength.base)
            local made = tes3.createReference({ object = 'mwt_rat', position = tes3vector3.new(8200, 10, 0), orientation = tes3vector3.new(0, 0, 1) })
            mwse.log('made %s %d %d', made.object.name, made.cell.gridX, made.position.x)
            local k = 0 for r in tes3.getCell({ x = 1, y = 0 }):iterateReferences(tes3.objectType.creature) do k = k + 1 end
            mwse.log('cell %d %s', k, tostring(tes3.getCell({ id = 'Balmora' }).isInterior))
            event.register('keyDown', function(e) mwse.log('key %d %s', e.keyCode, tostring(e.isShiftDown)) end, { filter = tes3.scanCode.e })
            event.register('uiActivated', function(e) mwse.log('ui %s', e.element.name) end, { filter = 'MenuMulti' })
            event.register('combatStarted', function(e) mwse.log('fight %s %s', e.actor.reference.id, e.target.reference.id) end)
        "#;
        let mut e = String::from("\"");
        crate::json::escape_into(main, &mut e);
        e.push('"');
        let start = format!(
            r#"{{"scripts":[],"sources":{{"mwse/mods/wg/t/main.lua":{e}}},"mwse":["mwse/mods/wg/t/main.lua"],"files":[],"weathers":["Clear"],
               "state":{{"objects":{{"c":{{"id":"mwt_chest","tag":"CONT","pos":[0,0,0],"cell":{{"name":"Mwt Hall","ext":false}}}},"g":{{"id":"mwt_guard","tag":"NPC_","pos":[10,0,0],"cell":{{"name":"Mwt Hall","ext":false}}}}}},
               "actors":{{"g":{{"hp":80,"mp":50,"fp":100,"max":[100,50,100],"items":{{}}}}}}}}}}"#
        );
        let mut r = runner();
        r.call("__wg_set_limits", "5,262144").unwrap();
        let a = r.call("__wg_start", &start).unwrap();
        let b = r.call("__wg_step", r#"{"dt":0.1,"keys":[{"code":8,"down":true,"shift":true}],"actors":{"g":{"hp":30,"mp":50,"fp":100,"max":[100,50,100],"items":{},"combat":"player"}}}"#).unwrap();
        *RECORD_ASK.lock().unwrap() = None;
        for want in [
            "sword Sword 50 w/sword.nif true mwt_ench",
            "guard Dark Elf mwt_fact 12 true",
            "lev 25 Rat 3",
            "sound fx/x.wav 255",
            "chest 2 2 true",
            "mobile 80 100 false 1",
            "stats 30 35 70",
            "made Rat 1 8200",
            "cell 1 true",
            "ui MenuMulti",
        ] {
            assert!(a.contains(want), "{want}: {a}");
        }
        assert!(a.contains(r#""k":"inv""#) && a.contains(r#""k":"create""#) && a.contains(r#""k":"dyn""#), "{a}");
        assert!(b.contains("key 18 true") && b.contains("fight mwt_guard PlayerSaveGame"), "{b}");
    }

    /// MWSE's report-only events in Play (Static 2026-12-26, `luaplay.lua` `MW_BUILD`): the status lists the ones a
    /// running MWSE mod registered, the page's `mw` events reach them with MWSE's fields, and a quest's change and a menu
    /// opening and closing are told from the frame itself.
    #[test]
    fn play_tells_mwse_mods_what_happened() {
        let main = r#"
            event.register('damaged', function(e) mwse.log('damaged %s %d %s', e.reference.id, e.damage, e.attackerReference.id) end)
            event.register('skillRaised', function(e) mwse.log('raised %d %d %s', e.skill, e.level, e.source) end)
            event.register('exerciseSkill', function(e) mwse.log('exercise %d %.1f', e.skill, e.progress) end)
            event.register('crimeWitnessed', function(e) mwse.log('crime %s %s %d', e.type, e.witnessReference.id, e.value) end)
            event.register('journal', function(e) mwse.log('journal %s %d %s', e.topic.id, e.index, tostring(e.new)) end)
            event.register('menuEnter', function(e) mwse.log('menu in') end)
            event.register('menuExit', function(e) mwse.log('menu out') end)
        "#;
        let mut state = crate::luacheck::scene();
        state["journal"] = serde_json::json!({"old": 5});
        let start = serde_json::json!({"scripts": [], "sources": {"mwse/mods/wg/p/main.lua": main}, "mwse": ["mwse/mods/wg/p/main.lua"], "weathers": ["Clear"]});
        let mut r = runner();
        let a: serde_json::Value = serde_json::from_str(&r.call("__wg_start", &with_state(&start.to_string(), Some(&state))).unwrap()).unwrap();
        let wants: Vec<&str> = a["status"]["play"]["mwse"].as_array().unwrap().iter().filter_map(|v| v.as_str()).collect();
        assert_eq!(wants, ["exerciseSkill", "skillRaised", "damaged", "crimeWitnessed", "journal", "menuEnter", "menuExit"], "{a}");
        let b = step(&mut r, serde_json::json!({"dt": 0.05, "journal": {"old": 5, "new": 10}, "play": {"modes": ["Interface"], "events": [
            {"e": "mw", "n": "damaged", "key": "k2", "by": "player", "hp": 7},
            {"e": "mw", "n": "skillRaised", "i": 8, "source": "trainer", "level": 31},
            {"e": "mw", "n": "exerciseSkill", "i": 20, "p": 1.5},
            {"e": "mw", "n": "crimeWitnessed", "key": "k2", "type": "Theft", "value": 40},
            {"e": "mw", "n": "lockPick", "key": "k1", "tool": "pick"}]}}));
        let c = step(&mut r, serde_json::json!({"dt": 0.05, "play": {"modes": []}}));
        let all = format!("{b}{c}");
        for want in ["journal new 10 true", "menu in", "damaged wg_check_npc 7 PlayerSaveGame", "raised 8 31 training", "exercise 20 1.5", "crime theft wg_check_npc 40", "menu out"] {
            assert!(all.contains(want), "{want}: {all}");
        }
    }

    /// An error as the corpus keeps it: a script's line numbers left out (`file.lua:N:`), so an
    /// edit to a mod's file that moves its lines is not a change.
    fn corpus_error(t: &str) -> String {
        let mut out = String::new();
        let mut rest = t;
        while let Some(i) = rest.find(':') {
            out.push_str(&rest[..=i]);
            rest = &rest[i + 1..];
            let n = rest.chars().take_while(|c| c.is_ascii_digit()).count();
            if n > 0 && rest[n..].starts_with(':') {
                out.push('N');
                rest = &rest[n..];
            }
        }
        out.push_str(rest);
        out
    }

    /// The Lua regression corpus (Static 2026-11-23: "a small regression corpus"): the mods
    /// `tests/lua_corpus/expected.json` lists, from the person's own copy (`WG_LUA_CORPUS`, the
    /// folder the paths are under; no mod is in the repository), each run as the surveys run them
    /// (OpenMW's built-ins from `WG_OMW_RES`), and their errors compared with what is expected: a
    /// new one fails, one gone is said. `WG_LUA_CORPUS_BLESS=1` writes what they say now as the
    /// expected. `tools/lua_corpus.ps1` runs it.
    #[test]
    #[ignore]
    fn lua_corpus() {
        let Ok(root) = std::env::var("WG_LUA_CORPUS") else { return };
        let root = std::path::PathBuf::from(root);
        let res = std::env::var("WG_OMW_RES").ok().map(std::path::PathBuf::from);
        let file = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/lua_corpus/expected.json");
        let mut want: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&file).unwrap()).unwrap();
        let bless = std::env::var("WG_LUA_CORPUS_BLESS").is_ok_and(|v| v == "1");
        let (mut new, mut gone, mut missing) = (Vec::new(), Vec::new(), Vec::new());
        for m in want["mods"].as_array_mut().unwrap() {
            let path = m["path"].as_str().unwrap().to_string();
            let dir = root.join(&path);
            if !dir.is_dir() {
                missing.push(path);
                continue;
            }
            let answers = if m["kind"] == "mwse" { mwse_mod_answers(&dir) } else { openmw_mod_answers(&dir, res.as_deref()) };
            let mut got = std::collections::BTreeSet::new();
            for a in &answers {
                let Ok(v) = serde_json::from_str::<serde_json::Value>(a) else {
                    got.insert(corpus_error(a.trim_matches('"')));
                    continue;
                };
                for l in v["log"].as_array().into_iter().flatten() {
                    if l["kind"] == "error" {
                        got.insert(corpus_error(l["text"].as_str().unwrap_or("")));
                    }
                }
            }
            let had: std::collections::BTreeSet<String> = m["errors"].as_array().into_iter().flatten().filter_map(|e| e.as_str().map(str::to_string)).collect();
            for e in got.difference(&had) {
                new.push(format!("{path}: {e}"));
            }
            for e in had.difference(&got) {
                gone.push(format!("{path}: {e}"));
            }
            if bless {
                m["errors"] = serde_json::json!(got.into_iter().collect::<Vec<_>>());
            }
        }
        println!("lua corpus: {} mods, {} not in the corpus folder", want["mods"].as_array().map_or(0, |a| a.len()), missing.len());
        for p in &missing {
            println!("  not found: {p}");
        }
        for e in &gone {
            println!("  fixed: {e}");
        }
        for e in &new {
            println!("  NEW: {e}");
        }
        if bless {
            std::fs::write(&file, serde_json::to_string_pretty(&want).unwrap() + "\n").unwrap();
            println!("expected written: {}", file.display());
            return;
        }
        assert!(new.is_empty(), "{} new error(s) in the corpus (above)", new.len());
    }

    /// What the Nexus dump's MWSE mods stopped at (github.com/MWSE/morrowind-nexus-lua-dump,
    /// 2026-11-23): every enumeration, MWSE's table and string additions, the logger, `dofile`
    /// of a mod's own file, its translations, an iterator, the classes as globals, a typed
    /// string field, and `modConfigReady`.
    #[test]
    fn what_the_nexus_dump_s_mods_use_is_there() {
        let main = r#"
            local log = require('logging.logger').new({ name = 'wgdump', logLevel = 'DEBUG' })
            local L2 = mwse.Logger.new()
            local i18n = mwse.loadTranslations('wg.dump')
            local more = dofile('wg.dump.more')
            local n = 0
            for o in tes3.iterateObjects(tes3.objectType.npc) do n = n + 1 end
            local v = tes3vector3.new(1, 2, 3)
            local t = table.copy({ a = { b = 1 } })
            log:debug('gmst %s key %s weapon %s', type(tes3.gmst.iMaxActivateDist), type(tes3.keybind.journal), type(tes3.weaponType.shortBladeOneHand))
            log:trace('not shown')
            mwse.log('copy %d find %s starts %s split %d dir %s', t.a.b, tostring(table.find({ 'x', 'y' }, 'y')), tostring(string.startswith('hello', 'he')), #string.split('a,b,c', ','), type(tes3.installDirectory))
            mwse.log('i18n %s / %s / %s more %s iter %d vec %d level %s', i18n('greet', { who = 'Fargoth' }), i18n('menu.title'), i18n('nope'), more, n, v.z, mwse.logLevel.info)
            event.register('modConfigReady', function() L2:info('mcm ready') end)
        "#;
        let esc = |t: &str| {
            let mut e = String::from("\"");
            crate::json::escape_into(t, &mut e);
            e.push('"');
            e
        };
        let start = format!(
            r#"{{"scripts":[],"sources":{{"mwse/mods/wg/dump/main.lua":{},"mwse/mods/wg/dump/more.lua":{},"mwse/mods/wg/dump/i18n/eng.lua":{}}},"mwse":["mwse/mods/wg/dump/main.lua"],"files":[],"weathers":["Clear"]}}"#,
            esc(main),
            esc("return 'loaded'"),
            esc("return { greet = 'Hello, %{who}', menu = { title = 'Settings' } }")
        );
        let mut r = runner();
        let a = r.call("__wg_start", &start).unwrap();
        for want in [
            "[wgdump] DEBUG: gmst number key number weapon number",
            "copy 1 find 2 starts true split 3 dir string",
            "i18n Hello, Fargoth / Settings / nope more loaded iter 0 vec 3 level INFO",
            "INFO: mcm ready",
        ] {
            assert!(a.contains(want), "{want}: {a}");
        }
        assert!(!a.contains("not shown") && !a.contains(r#""kind":"error""#), "{a}");
    }

    /// A mod's UI nested deep (the Horizontal Compass: its letters in a strip, in a clipped
    /// viewport, in its frame) reaches the screen whole: the encoder cut everything past twelve
    /// levels to null (Static 2026-11-23: "the lua compass no longer shows the N NW W ... headers").
    #[test]
    fn a_deep_ui_tree_reaches_the_screen_whole() {
        let script = "local ui = require('openmw.ui') local util = require('openmw.util')\n\
            local leaf = ui.create { type = ui.TYPE.Image, props = { size = util.vector2(7, 8), resource = ui.texture { path = 'textures/x.png' } } }\n\
            local e = leaf\n\
            for i = 1, 6 do e = ui.create { type = ui.TYPE.Widget, props = { size = util.vector2(i, i) }, content = ui.content { e } } end\n\
            e.layout.layer = 'HUD' e:update()\n\
            return {}";
        let mut esc = String::from("\"");
        crate::json::escape_into(script, &mut esc);
        esc.push('"');
        let start = format!(r#"{{"scripts":[{{"path":"scripts/t/p.lua","flags":["PLAYER"]}}],"sources":{{"scripts/t/p.lua":{esc}}},"files":[],"weathers":["Clear"]}}"#);
        let a = runner().call("__wg_start", &start).unwrap();
        assert!(a.contains(r#""resource":{"path":"textures/x.png"}"#) && a.contains(r#""x":7"#), "{a}");
    }

    /// What Static's downloaded OpenMW mods stopped at (2026-11-23): a vector's element-wise
    /// `emul`/`ediv`, magic effects by id, the dialogue's greetings, the MWScripts' records.
    #[test]
    fn what_static_s_openmw_mods_use_is_there() {
        let script = "local util = require('openmw.util') local core = require('openmw.core')\n\
            local v = util.vector2(4, 6):emul(util.vector2(2, 3)):ediv(util.vector2(4, 2))\n\
            print(math.floor(v.x), math.floor(v.y), core.magic.effects.records.recall.id, #core.magic.effects.records > 100, type(core.dialogue.greeting.records), type(core.mwscripts.records))";
        let (_r, a, _) = started(&[("scripts/t/g.lua", script)], 0.5, 262_144);
        assert!(a.contains(r#""text":"2 9 recall true table table""#), "{a}");
    }

    /// Not a check of its own: an OpenMW mod's scripts, as its `.omwscripts` register them, run
    /// on a small scene, for a survey of what breaks. `WG_OMW_MOD` is the mod's data folder.
    #[test]
    #[ignore]
    fn survey_one_openmw_mod() {
        let Ok(root) = std::env::var("WG_OMW_MOD") else { return };
        let res = std::env::var("WG_OMW_RES").ok();
        println!("WGDUMP [{}]", openmw_mod_answers(std::path::Path::new(&root), res.as_deref().map(std::path::Path::new)).join(","));
    }

    /// An OpenMW mod's data folder run on the survey's scene, its `.omwscripts` as registered and
    /// OpenMW's built-ins from `res` (a `resources` folder): the start's answer and three steps'.
    fn openmw_mod_answers(root: &std::path::Path, res: Option<&std::path::Path>) -> Vec<String> {
        let steps = [r#"{"dt":0.2,"activations":[{"key":"k1","by":"player"}]}"#.to_string(), r#"{"dt":1.0}"#.to_string(), r#"{"dt":0.1,"player":{"cell":{"name":"","ext":true,"gx":-3,"gy":-2}}}"#.to_string()];
        openmw_mod_run(root, res, &steps, false)
    }

    /// A library in MWSE/lib is found by `require`, as MWSE puts it on the package path (FluadHTN's
    /// MWSE build is `MWSE/lib/sb_htn`, required as `sb_htn.interop`; Static 2026-11-23).
    #[test]
    fn an_mwse_mod_requires_a_library_in_mwse_lib() {
        let esc = |t: &str| {
            let mut e = String::from("\"");
            crate::json::escape_into(t, &mut e);
            e.push('"');
            e
        };
        let start = format!(
            r#"{{"scripts":[],"sources":{{"mwse/mods/wg/lib/main.lua":{},"mwse/lib/wglib/util.lua":{}}},"mwse":["mwse/mods/wg/lib/main.lua"],"files":[],"weathers":["Clear"]}}"#,
            esc("local u = require('wglib.util') mwse.log('lib says %s', u.v)"),
            esc("return { v = 'hello' }")
        );
        let mut r = runner();
        let a = r.call("__wg_start", &start).unwrap();
        assert!(a.contains("lib says hello"), "{a}");
    }

    /// Not a check of its own: a mod Tools → HTN AI exported (`WG_OMW_MOD`, with FluadHTN's OpenMW
    /// build beside it) run for 30 ticks of a tenth of a second, the scene's objects sent in the
    /// first so their local scripts attach, as the Preview sends them. Prints one `WGDUMP` line.
    #[test]
    #[ignore]
    fn survey_htn_export() {
        let Ok(root) = std::env::var("WG_OMW_MOD") else { return };
        let res = std::env::var("WG_OMW_RES").ok().map(std::path::PathBuf::from);
        let mut steps = vec![r#"{"dt":0.05,"objects":{"k1":{"id":"wg_box","tag":"CONT","pos":[0,0,0]},"k2":{"id":"fargoth","tag":"NPC_","pos":[300,0,0]},"k3":{"id":"mudcrab","tag":"CREA","pos":[600,0,0]}}}"#.to_string()];
        steps.extend(std::iter::repeat_n(r#"{"dt":0.1}"#.to_string(), 30));
        // `WG_TABLE_EXT`: Rubic0n's table functions supplied, as the page's run does without Rubic0n.
        let ext = std::env::var("WG_TABLE_EXT").is_ok();
        println!("WGDUMP [{}]", openmw_mod_run(std::path::Path::new(&root), res.as_deref(), &steps, ext).join(","));
    }

    fn openmw_mod_run(root: &std::path::Path, res: Option<&std::path::Path>, steps: &[String], table_ext: bool) -> Vec<String> {
        let root = root.to_path_buf();
        let (mut sources, mut list) = (String::new(), Vec::new());
        let mut seen: Vec<(String, Vec<String>)> = Vec::new();
        let mut stack = vec![root.clone()];
        let push = |out: &mut String, k: &str, v: &str| {
            if !out.is_empty() { out.push(',') }
            out.push('"');
            crate::json::escape_into(k, out);
            out.push_str("\":\"");
            crate::json::escape_into(v, out);
            out.push('"');
        };
        while let Some(d) = stack.pop() {
            for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
                let p = e.path();
                if p.is_dir() { stack.push(p); continue }
                let rel = p.strip_prefix(&root).unwrap().to_string_lossy().replace('\\', "/").to_lowercase();
                let text = String::from_utf8_lossy(&std::fs::read(&p).unwrap()).into_owned();
                if rel.ends_with(".lua") { push(&mut sources, &rel, &text) }
                if rel.ends_with(".omwscripts") && !rel.contains('/') {
                    // Each script once, its flags merged, as the loader keeps it (`luascan`): a mod
                    // that ships several .omwscripts naming the same scripts (one to enable) runs them once.
                    for e in luacore::omwscripts::parse_omwscripts(&text, &rel).entries {
                        let path = e.path.replace('\\', "/").replace('"', "");
                        let at = match seen.iter().position(|(p, _): &(String, Vec<String>)| p.eq_ignore_ascii_case(&path)) {
                            Some(i) => i,
                            None => {
                                seen.push((path, Vec::new()));
                                seen.len() - 1
                            }
                        };
                        for f in e.flags.into_iter().filter(|x| x != "LOAD") {
                            if !seen[at].1.contains(&f) {
                                seen[at].1.push(f);
                            }
                        }
                    }
                }
            }
        }
        for (p, f) in &seen {
            if !f.is_empty() {
                list.push(format!(r#"{{"path":"{p}","flags":[{}]}}"#, f.iter().map(|x| format!("\"{x}\"")).collect::<Vec<_>>().join(",")));
            }
        }
        // OpenMW's own scripts first, as the preview runs them (`WG_OMW_RES`: a `resources` folder).
        let mut builtin = Vec::new();
        if let Some(res) = res {
            for sub in ["vfs", "vfs-mw"] {
                let base = res.join(sub);
                let mut st = vec![base.clone()];
                while let Some(d) = st.pop() {
                    for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
                        let p = e.path();
                        if p.is_dir() { st.push(p); continue }
                        let rel = p.strip_prefix(&base).unwrap().to_string_lossy().replace('\\', "/").to_lowercase();
                        if rel.ends_with(".lua") { push(&mut sources, &rel, &String::from_utf8_lossy(&std::fs::read(&p).unwrap())) }
                    }
                }
                if let Ok(t) = std::fs::read_to_string(base.join("builtin.omwscripts")) {
                    for e in luacore::omwscripts::parse_omwscripts(&t, "builtin.omwscripts").entries {
                        let k = e.path.replace('\\', "/").to_ascii_lowercase();
                        if BUILTINS.contains(&k.as_str()) && !builtin.iter().any(|(q, _): &(String, String)| *q == k) {
                            builtin.push((k.clone(), format!(r#"{{"path":"{k}","flags":[{}]}}"#, e.flags.iter().map(|x| format!("\"{x}\"")).collect::<Vec<_>>().join(","))));
                        }
                    }
                }
            }
        }
        list.splice(0..0, builtin.into_iter().map(|(_, j)| j));
        let start = format!(
            r#"{{"scripts":[{}],"sources":{{{sources}}},"files":[],"weathers":["Clear","Cloudy"],"state":{}}}"#,
            list.join(","),
            r#"{"player":{"pos":[100,200,0],"cell":{"name":"Balmora","ext":false}},"objects":{"k1":{"id":"wg_box","tag":"CONT","pos":[0,0,0]},"k2":{"id":"fargoth","tag":"NPC_","pos":[300,0,0]},"k3":{"id":"mudcrab","tag":"CREA","pos":[600,0,0]},"k4":{"id":"wg_door","tag":"DOOR","pos":[900,0,0]}}}"#
        );
        let start = if table_ext { format!("{{\"tableExt\":true,{}", &start[1..]) } else { start };
        let mut r = runner();
        r.call("__wg_set_limits", "5,262144").unwrap();
        let mut out = vec![r.call("__wg_start", &start).unwrap_or_else(|e| format!("\"START {}\"", e.to_string().replace('"', "'")))];
        for step in steps {
            out.push(r.call("__wg_step", step).unwrap_or_else(|e| format!("\"STEP {}\"", e.to_string().replace('"', "'"))));
        }
        out
    }

    /// Not a check of its own: real MWSE mods run on a small scene, for a survey of what breaks.
    /// `WG_MWSE_MOD` is a mod's `MWSE` folder (from the Nexus dump,
    /// github.com/MWSE/morrowind-nexus-lua-dump); prints one `WGDUMP {json}` line.
    #[test]
    #[ignore]
    fn survey_one_mwse_mod() {
        let Ok(root) = std::env::var("WG_MWSE_MOD") else { return };
        println!("WGDUMP [{}]", mwse_mod_answers(std::path::Path::new(&root)).join(","));
    }

    /// An MWSE mod's folder (`MWSE`) run on the survey's scene: the start's answer and three steps'.
    fn mwse_mod_answers(root: &std::path::Path) -> Vec<String> {
        let root = root.to_path_buf();
        let mut files = Vec::new();
        let mut stack = vec![root.clone()];
        while let Some(d) = stack.pop() {
            for e in std::fs::read_dir(&d).into_iter().flatten().flatten() {
                let p = e.path();
                if p.is_dir() { stack.push(p) } else if p.extension().is_some_and(|x| x.eq_ignore_ascii_case("lua")) { files.push(p) }
            }
        }
        let mut sources = String::new();
        let mut names = Vec::new();
        for f in &files {
            let rel = f.strip_prefix(&root).unwrap().to_string_lossy().replace('\\', "/").to_lowercase();
            let key = format!("mwse/{rel}");
            let text = String::from_utf8_lossy(&std::fs::read(f).unwrap()).into_owned();
            if !sources.is_empty() { sources.push(',') }
            sources.push('"');
            crate::json::escape_into(&key, &mut sources);
            sources.push_str("\":\"");
            crate::json::escape_into(&text, &mut sources);
            sources.push('"');
            names.push(key);
        }
        let names: Vec<String> = names.into_iter().filter(|n| !n.starts_with("mwse/lib/")).collect();
        let mains: Vec<String> = mwse_mains(&names).into_iter().map(|m| format!("\"{m}\"")).collect();
        let start = format!(
            r#"{{"scripts":[],"sources":{{{sources}}},"mwse":[{}],"files":[],"weathers":["Clear"],"state":{}}}"#,
            mains.join(","),
            r#"{"player":{"pos":[100,200,0],"cell":{"name":"Balmora","ext":false}},"objects":{"k1":{"id":"wg_box","tag":"CONT","pos":[0,0,0]},"k2":{"id":"fargoth","tag":"NPC_","pos":[300,0,0]}}}"#
        );
        let mut r = runner();
        r.call("__wg_set_limits", "5,262144").unwrap();
        let mut out = vec![r.call("__wg_start", &start).unwrap_or_else(|e| format!("\"START {e}\""))];
        for step in [r#"{"dt":0.2,"activations":[{"key":"k1","by":"player"}]}"#, r#"{"dt":1.0}"#, r#"{"dt":0.1,"player":{"cell":{"name":"","ext":true,"gx":-3,"gy":-2}}}"#] {
            out.push(r.call("__wg_step", step).unwrap_or_else(|e| format!("\"STEP {e}\"")));
        }
        out
    }

    #[test]
    fn mwse_starts_one_main_lua_a_mod() {
        let f = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        let files = f(&["mwse/mods/a/b/main.lua", "mwse/mods/a/main.lua", "mwse/mods/a/util.lua", "mwse/mods/c/main.lua", "mwse/lua/old/main.lua", "mwse/mods/main.lua.bak"]);
        assert_eq!(mwse_mains(&files), f(&["mwse/mods/a/main.lua", "mwse/mods/c/main.lua", "mwse/lua/old/main.lua"]));
    }

    /// The host's metatables are not a script's to read or replace (the audit of 2026-11-23,
    /// finding 5); a script's own are.
    #[test]
    fn the_host_s_metatables_are_shut() {
        let script = "local util = require('openmw.util')\n\
            local v = util.vector3(1, 2, 3)\n\
            local own = setmetatable({}, { __index = function() return 7 end })\n\
            print(getmetatable(v), pcall(setmetatable, v, {}), getmetatable(own) ~= nil, own.x, getmetatable('').__index == string)";
        let (_r, a, _) = started(&[("scripts/t/m.lua", script)], 0.5, 262_144);
        assert!(a.contains(r#""text":"false false true 7 true""#), "{a}");
    }

    /// `rawset` does not get past a write the host guards (code audit 2026-12-27): a read-only
    /// library (and an object handle, a box) refuses it; a script's own tables take it.
    #[test]
    fn rawset_does_not_get_past_a_guarded_write() {
        let script = "local own = setmetatable({}, { __newindex = function() error('own') end })\n\
            print((pcall(rawset, table, 'size', 1)), table.size == nil, (pcall(rawset, string, 'format', 1)), type(string.format), rawset({}, 'a', 1).a, rawset(own, 'b', 2).b)";
        let (_r, a, _) = started(&[("scripts/t/m.lua", script)], 0.5, 262_144);
        assert!(a.contains(r#""text":"false true false function 1 2""#), "{a}");
    }

    /// One script cannot change the libraries another uses, by the copy or through the string metatable.
    #[test]
    fn one_script_cannot_change_the_libraries_of_another() {
        let evil = "string.format = nil math.floor = nil getmetatable('').__index.upper = nil string.upper = nil table.insert = nil";
        let fine = "print(string.format('%d', 5), math.floor(2.5), ('x'):upper(), pcall(function() return 1 end))";
        let (_r, a, _) = started(&[("scripts/t/a.lua", evil), ("scripts/t/b.lua", fine)], 0.5, 262_144);
        assert!(a.contains(r#""text":"5 2 X true 1""#), "{a}");
    }

    /// OpenMW's standard libraries are read-only to its scripts (`luastate.cpp` `makeReadOnly`,
    /// Static 2026-11-23): a write stops the script, as in the game - a library meant for MWSE
    /// that adds `table.size` when MWSE is not there ran on in the Preview. Reading, `pairs`, `#`
    /// and the string methods work; `os` is OpenMW's three; an MWSE mod keeps its own writable.
    #[test]
    fn openmw_s_libraries_are_read_only() {
        let reads = "local n = 0 for _ in pairs(string) do n = n + 1 end\n\
            print('reads', string.format('%d', 7), ('x'):upper(), n > 10, #table == 0, type(os.clock), type(os.time), getmetatable('').__index == string)";
        let writes = "print('before') function table.size(t) return 0 end print('after')";
        let meta = "getmetatable('').__index.upper = nil print('meta wrote')";
        let (_r, a, _) = started(&[("scripts/t/r.lua", reads), ("scripts/t/w.lua", writes), ("scripts/t/m.lua", meta)], 0.5, 262_144);
        assert!(a.contains(r#""text":"reads 7 X true true nil function true""#), "{a}");
        assert!(a.contains(r#""text":"before""#) && !a.contains(r#""text":"after""#) && a.contains("table is read-only: 'size' cannot be set"), "{a}");
        assert!(!a.contains("meta wrote") && a.contains("string is read-only"), "{a}");
        // An MWSE mod: its own table, writable (MWSE's are).
        let main = "table.mine = function() return 5 end mwse.log('mwse %d %s', table.mine(), type(os.clock))";
        let mut e = String::from("\"");
        crate::json::escape_into(main, &mut e);
        e.push('"');
        let start = format!(r#"{{"scripts":[],"sources":{{"mwse/mods/wg/ro/main.lua":{e}}},"mwse":["mwse/mods/wg/ro/main.lua"],"files":[],"weathers":["Clear"]}}"#);
        let b = runner().call("__wg_start", &start).unwrap();
        assert!(b.contains(r#""text":"mwse 5 function""#), "{b}");
    }

    /// Tools → HTN AI's run on FluadHTN (Static 2026-11-23): a mod the page made is added to the
    /// start with the modules it requires read from the data folders, its scripts registered (one of
    /// the load order's at the same path replaced), and Rubic0n's table functions supplied only when
    /// asked.
    #[test]
    fn a_page_made_mod_runs_with_the_load_order_s() {
        let dir = std::env::temp_dir().join(format!("wg_extra_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("scripts/lib")).unwrap();
        std::fs::write(dir.join("scripts/lib/a.lua"), "return { b = require('scripts.lib.b') }").unwrap();
        std::fs::write(dir.join("scripts/lib/b.lua"), "return 'from b'").unwrap();
        let vfs = crate::vfs::Vfs::with_roots(&[("data".to_string(), dir.clone())]);
        let start = r#"{"scripts":[{"path":"scripts/m/g.lua","flags":["GLOBAL"]}],"sources":{"scripts/m/g.lua":"print('old')"},"files":[],"weathers":["Clear"]}"#;
        let g = "local ok, m = pcall(function() return require('scripts.lib.a') end) print('lib', ok and m.b, type(table.size), table.size and table.size({ 1, 2, x = 3 }))";
        let files = vec![("scripts/m/g.lua".to_string(), g.to_string())];
        let scripts = vec![("scripts/m/g.lua".to_string(), vec!["GLOBAL".to_string()])];
        let with = start_with_extra(start, &vfs, &files, &scripts, true);
        let v: serde_json::Value = serde_json::from_str(&with).unwrap();
        assert!(v["sources"]["scripts/lib/a.lua"].is_string() && v["sources"]["scripts/lib/b.lua"].is_string(), "{with}");
        assert_eq!(v["scripts"].as_array().unwrap().len(), 1, "{with}");
        let a = runner().call("__wg_start", &with).unwrap();
        assert!(a.contains(r#""text":"lib from b function 3""#) && !a.contains("old"), "{a}");
        // Not asked for: the table functions are not there (OpenMW's own LuaJIT has none).
        let b = runner().call("__wg_start", &start_with_extra(start, &vfs, &files, &scripts, false)).unwrap();
        assert!(b.contains(r#""text":"lib from b nil nil""#), "{b}");
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// An endless loop is stopped and named, in time, and the scripts after it still run.
    #[test]
    fn an_endless_loop_is_stopped_and_the_rest_still_run() {
        let (mut r, a, took) = started(&[("scripts/t/loop.lua", "while true do end"), ("scripts/t/after.lua", "print('after')")], 0.2, 262_144);
        assert!(a.contains("ran too long") && a.contains(r#""text":"after""#), "{a}");
        assert!(took < std::time::Duration::from_secs(5), "{took:?}");
        // And a handler's loop: once, then that script is dead and does not cost a frame again.
        let h = "return { engineHandlers = { onUpdate = function() while true do end end } }";
        let (mut r2, _, _) = started(&[("scripts/t/h.lua", h), ("scripts/t/c.lua", "local n = 0 return { engineHandlers = { onUpdate = function() n = n + 1 print('tick', n) end } }")], 0.2, 262_144);
        let t = std::time::Instant::now();
        let f1 = r2.call("__wg_step", r#"{"dt":0.05}"#).unwrap();
        let f2 = r2.call("__wg_step", r#"{"dt":0.05}"#).unwrap();
        assert!(f1.contains("ran too long") && f1.contains(r#""text":"tick 1""#), "{f1}");
        assert!(f2.contains(r#""text":"tick 2""#) && !f2.contains("ran too long"), "{f2}");
        assert!(t.elapsed() < std::time::Duration::from_secs(5));
        let _ = &mut r;
    }

    /// The guard is not the script's to catch: not by `pcall`, `xpcall`, a coroutine or a wrapped one.
    #[test]
    fn a_script_cannot_catch_the_stop() {
        for body in [
            "while true do pcall(function() while true do end end) end",
            "while true do xpcall(function() while true do end end, function() end) end",
            "local co = coroutine.create(function() while true do end end) while true do coroutine.resume(co) end",
            "local f = coroutine.wrap(function() while true do end end) while true do pcall(f) end",
        ] {
            let (_r, a, took) = started(&[("scripts/t/x.lua", body), ("scripts/t/after.lua", "print('after')")], 0.2, 262_144);
            assert!(a.contains("ran too long") && a.contains(r#""text":"after""#), "{body}: {a}");
            assert!(took < std::time::Duration::from_secs(5), "{body}: {took:?}");
        }
    }

    /// Memory: a script that keeps growing is stopped at the allowance, and one string.rep cannot
    /// ask for gigabytes in a single call.
    #[test]
    fn a_script_that_fills_memory_is_stopped() {
        let grow = "local t = {} local s = string.rep('x', 1000000) while true do t[#t + 1] = s .. #t end";
        let (_r, a, took) = started(&[("scripts/t/m.lua", grow), ("scripts/t/after.lua", "print('after')")], 5.0, 20_480);
        assert!(a.contains("too much memory") && a.contains(r#""text":"after""#), "{a}");
        assert!(took < std::time::Duration::from_secs(5), "{took:?}");
        let (_r, b, _) = started(&[("scripts/t/r.lua", "print(pcall(string.rep, 'x', 1e9))"), ("scripts/t/r2.lua", "print(pcall(function() return ('ab'):rep(1e8) end))")], 0.5, 262_144);
        assert!(b.matches("over 16 MB").count() == 2, "{b}");
    }

    /// The land's height on both parities of quad, on quads that are not planar: the cut
    /// alternates, so the same four corners give different heights on the two diagonals.
    #[test]
    fn ground_follows_the_parity_cut() {
        let mut hs = vec![0.0f32; 65 * 65];
        hs[1] = 100.0; // vertex (1, 0)
        hs[65] = 300.0; // vertex (0, 1)
        let mut c = Collider::default();
        c.lands.insert((0, 0), hs);
        let near = |a: f64, b: f64| (a - b).abs() < 1e-3;
        // Quad (0, 0), same parity, cut (0,0)-(1,1) through zeros: its middle is 0 (the other
        // diagonal would give 200); a quarter in from either side is on the matching triangle.
        assert!(near(c.ground(64.0, 64.0), 0.0), "{}", c.ground(64.0, 64.0));
        assert!(near(c.ground(96.0, 32.0), 50.0), "{}", c.ground(96.0, 32.0)); // tx .75, ty .25
        assert!(near(c.ground(32.0, 96.0), 150.0), "{}", c.ground(32.0, 96.0)); // tx .25, ty .75
        // Quad (1, 0), different parity, cut (2,0)-(1,1) through zeros: middle 0 (not 50).
        assert!(near(c.ground(192.0, 64.0), 0.0), "{}", c.ground(192.0, 64.0));
        // Quad (0, 1), different parity, cut (1,1)-(0,2): middle 0 (not 150).
        assert!(near(c.ground(64.0, 192.0), 0.0), "{}", c.ground(64.0, 192.0));
    }
}
