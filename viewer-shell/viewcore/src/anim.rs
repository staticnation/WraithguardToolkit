//! Named animation groups, for the scripts the Preview runs - Wraithguard.
//!
//! MWScript's `PlayGroup` and `LoopGroup` and OpenMW Lua's `openmw.animation` name a
//! group ("Idle3", "Hit2", "WalkForward"), on the whole body or on some of OpenMW's four
//! bone groups (lower body, torso, left arm, right arm: legs walking while the arms swing).
//!
//! Morrowind.exe has three animation slots: Lower, Upper and Special
//! (`GUESS_RequestAnimationGroup`, `SplitSkeletonBodyParts`; cs-ghidra/archive/r28.md 1; the bone-name
//! lists are at Morrowind.exe 0x788a24, 0x788a68 and 0x788acc). Each slot owns a fixed, disjoint
//! set of bones and has its own clock; the slots do not override one another, and root motion
//! comes from Lower. OpenMW's bone groups correspond to them:
//!
//! - Lower = LowerBody: Bip01, Pelvis, Spine, the legs and toes, MRT and the tails;
//! - Upper = Torso + RightArm: Spine1, Spine2, Neck, Head, the right arm and fingers, and Weapon Bone;
//! - Special = LeftArm: Bip01 L Clavicle, UpperArm, Forearm, Hand and the left fingers.
//!
//! So the "four slots against three" difference is only that OpenMW lets Torso and RightArm
//! take different groups, which the game cannot. "Shield Bone" is in our LeftArm but in none of
//! the game's three lists (it is ours). Which groups the game plays on Special alone was not found
//! (cs-ghidra r28, r29). A script's PlayGroup/LoopGroup asks for the group on the Lower slot alone in
//! the unpatched game (cs-ghidra/archive/r37.md 1; the all-three-slots request at FUN_00745b78 that r29 read is
//! the Morrowind Code Patch's own code), and a slot whose once-group ends is refilled from its request.
//!
//! The renderer plays one clip per mesh, the one [`KfSequence::idle`] picks, so a request
//! is turned into one clip that holds all of them:
//!
//! - the page asks for `__grp/<spec>/<model>` (an NPC: `__npc/<id>?group=<spec>`), the spec
//!   one slot for the whole body or four, comma-separated, one per bone group, each
//!   `group@at*speed` - `at` the renderer's clock when it began, an empty group the mesh's
//!   own idle;
//! - [`layered`] moves each slot's window of the `.kf` into a band of its own on the time
//!   axis (`band_start`) and gives each track the band of the bone group its node is in, so
//!   one clip, `Idle`, spans them all;
//! - [`retime`], on the parts read with it, gives each animated link its band's window and
//!   a clock that puts the band's first frame at `at` and runs at `speed` - so every group
//!   starts on its own first frame, at its own time, and loops its own length.
//!
//! [`groups`] lists what a `.kf` has, with each group's window, so the page knows how long a
//! group runs before the actor goes back to its idle.
//!
//! Nothing below `nif` changes: the binding and the renderer read controllers as they always
//! did (`t = frequency * secs + phase`, looped in `[start, stop]`).
//!
//! Copyright (c) 2026 StaticNation, MIT (as the rest of viewcore).

use crate::nif::{AnimLink, DrawPart, KfData, KfSequence, KfTrack};

/// The path prefix the page asks a mesh playing named groups by.
pub const GROUP_PREFIX: &str = "__grp/";

/// OpenMW's bone groups, in the order of a four-slot spec (and of `BLEND_MASK`'s bits). The game's
/// own slots are Lower (LowerBody), Upper (Torso and RightArm together) and Special (LeftArm);
/// see the module's header (cs-ghidra/archive/r28.md 1).
pub const BONE_GROUPS: [&str; 4] = ["LowerBody", "Torso", "LeftArm", "RightArm"];

/// One bone group's part of a request: the group (empty: the mesh's idle), the renderer's
/// clock when it began, its speed.
#[derive(Clone, Debug, PartialEq)]
pub struct Slot {
    pub group: String,
    pub at: f32,
    pub speed: f32,
}

/// `(spec, model)` from `__grp/<spec>/<model>`, or `None` for any other path.
pub fn group_request(path: &str) -> Option<(&str, &str)> {
    let rest = path.strip_prefix(GROUP_PREFIX).or_else(|| path.strip_prefix("__grp\\"))?;
    let (g, m) = rest.split_once(['/', '\\'])?;
    if g.is_empty() || m.is_empty() {
        return None;
    }
    Some((g, m))
}

/// The model a path names, without a group request in front of it.
pub fn model_of(path: &str) -> &str {
    group_request(path).map(|(_, m)| m).unwrap_or(path)
}

/// The four slots of a spec: one entry is the whole body, four are the bone groups in
/// [`BONE_GROUPS`] order. `group`, `group@at` and `group@at*speed` all read; a bad number
/// is 0 (at) or 1 (speed). `None` for any other count, or when every slot is the idle.
pub fn parse_spec(spec: &str) -> Option<[Slot; 4]> {
    let one = |s: &str| -> Slot {
        let (g, rest) = s.split_once('@').unwrap_or((s, ""));
        let (at, sp) = rest.split_once('*').unwrap_or((rest, ""));
        let speed = sp.trim().parse::<f32>().ok().filter(|v| v.is_finite() && *v > 0.0).unwrap_or(1.0);
        Slot { group: g.trim().to_string(), at: at.trim().parse::<f32>().ok().filter(|v| v.is_finite()).unwrap_or(0.0), speed }
    };
    let parts: Vec<&str> = spec.split(',').collect();
    let slots: [Slot; 4] = match parts.len() {
        1 => {
            let s = one(parts[0]);
            [s.clone(), s.clone(), s.clone(), s]
        }
        4 => [one(parts[0]), one(parts[1]), one(parts[2]), one(parts[3])],
        _ => return None,
    };
    if slots.iter().all(|s| s.group.is_empty()) {
        return None;
    }
    Some(slots)
}

/// The bone group a node is in, by OpenMW's roots (`Bip01 Spine1` the torso, the
/// clavicles the arms, everything else the lower body), read off the Biped names a
/// Morrowind skeleton uses. A creature whose bones are named otherwise is all lower body.
pub fn bone_group(node: &str) -> usize {
    let n = format!(" {} ", node.to_ascii_lowercase());
    let arm = |side: &str| ["clavicle", "upperarm", "forearm", "hand", "finger"].iter().any(|w| n.contains(&format!(" {side} {w}")));
    if arm("l") || n.contains("shield bone") {
        2
    } else if arm("r") || n.contains("weapon bone") {
        3
    } else if ["spine1", "spine2", "neck", "head"].iter().any(|w| n.contains(w)) {
        1
    } else {
        0
    }
}

/// Where bone group `k`'s band starts on the layered clip's time axis. A thousand seconds
/// apart, far past any clip's length and any controller a mesh keys on its own; low enough
/// that a key's time keeps its precision as an `f32`.
pub fn band_start(k: usize) -> f32 {
    1000.0 * (k as f32 + 1.0)
}

/// One band of a layered clip: its window on the time axis and the clock it runs on.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Band {
    pub start: f32,
    pub stop: f32,
    pub frequency: f32,
    pub phase: f32,
}

fn shifted(d: &KfData, by: f32) -> KfData {
    fn mv<V: Clone>(keys: &[(f32, V)], by: f32) -> Vec<(f32, V)> {
        keys.iter().map(|(t, v)| (*t + by, v.clone())).collect()
    }
    KfData {
        rot: mv(&d.rot, by),
        rot_xyz: d.rot_xyz.as_ref().map(|c| [mv(&c[0], by), mv(&c[1], by), mv(&c[2], by)]),
        rot_order: d.rot_order,
        trans: mv(&d.trans, by),
        scales: mv(&d.scales, by),
    }
}

/// Each slot's window of the `.kf`: its group's, the idle where it names none or one the
/// file lacks, `None` where there is nothing to play (its bones stand in their rest pose).
pub fn windows(kf: &KfSequence, slots: &[Slot; 4]) -> [Option<(f32, f32)>; 4] {
    let mut w: [Option<(f32, f32)>; 4] = [None; 4];
    for (k, s) in slots.iter().enumerate() {
        w[k] = if s.group.is_empty() { kf.idle() } else { window(kf, &s.group).or_else(|| kf.idle()) };
    }
    w
}

/// [`windows`] over several animation sources, base first: each slot's group is taken from the
/// *last* source that has it (OpenMW's `Animation::play`: the animation sources are searched from
/// the most recently added), the idle where it names none or one no source has. The source's index
/// goes with the window. A Biped creature's sources are `xbase_anim` then its own `.kf`.
pub fn windows_over(kfs: &[&KfSequence], slots: &[Slot; 4]) -> [Option<(usize, (f32, f32))>; 4] {
    let idle = || kfs.iter().enumerate().rev().find_map(|(i, k)| k.idle().map(|w| (i, w)));
    let mut w: [Option<(usize, (f32, f32))>; 4] = [None; 4];
    for (k, s) in slots.iter().enumerate() {
        w[k] = if s.group.is_empty() { idle() } else { kfs.iter().enumerate().rev().find_map(|(i, kf)| window(kf, &s.group).map(|w| (i, w))).or_else(idle) };
    }
    w
}

/// The bands for `slots` over their `windows`: each bone group's place on the time axis
/// and the clock that starts it on its first frame at `at`.
pub fn bands(windows: &[Option<(f32, f32)>; 4], slots: &[Slot; 4]) -> [Option<Band>; 4] {
    let mut out: [Option<Band>; 4] = [None; 4];
    for (k, (w, s)) in windows.iter().zip(slots.iter()).enumerate() {
        if let Some((a, b)) = *w {
            let o = band_start(k);
            out[k] = Some(Band { start: o, stop: o + (b - a), frequency: s.speed, phase: o - s.speed * s.at });
        }
    }
    out
}

/// The node an actor's movement is accumulated on: the parent of `Bip01 NonAccum`, `Bip01`
/// in Morrowind's skeletons (OpenMW's `mAccumRoot`).
pub const ACCUM_ROOT: &str = "Bip01";

/// The nodes a movement can be accumulated on, in OpenMW's priority (`Animation::addAnimSource`:
/// `{ "bip01", "root bone" }`, "bip01 is preferred"): the first of them the `.kf` animates. A
/// creature skeleton - the spiders, many a daedra - has no `Bip01`, only `Root Bone`; read for
/// `Bip01` alone, its walk measured no velocity (so it played at one speed whatever its pace,
/// feet shuffling) and its root motion was left in.
pub const ACCUM_ROOTS: [&str; 2] = [ACCUM_ROOT, "Root Bone"];

/// The accumulation node this `.kf` animates, if any (see [`ACCUM_ROOTS`]).
pub fn accum_root(kf: &KfSequence) -> Option<&'static str> {
    ACCUM_ROOTS.iter().copied().find(|name| kf.tracks.iter().any(|t| t.node.eq_ignore_ascii_case(name)))
}

/// The root motion of a group taken off, as OpenMW takes it (Animation's accumulation,
/// `(1, 1, 0)` for actors): `Bip01`'s translation keys keep their height but stand where the
/// group starts across the ground - the actor itself is what moves. Played with it, a walk
/// carried the body ahead of the actor through each cycle and back at its loop (Static: "still
/// rubberbanding"). `start` is the group's first instant, in the file's own times.
fn strip_root_motion(d: &mut KfData, start: f32) {
    let Some(at) = d.trans.iter().find(|(t, _)| *t >= start - 1e-4).or(d.trans.first()).map(|(_, v)| *v) else { return };
    for (_, v) in d.trans.iter_mut() {
        v[0] = at[0];
        v[1] = at[1];
    }
}

/// The time of the *last* text-key line `marker` (`"Walk: Loop Start"`) in the `.kf`, as OpenMW's
/// `addAnimSource` reads the keys (later keys of the same name win).
fn last_key(kf: &KfSequence, marker: &str) -> Option<f32> {
    let want = marker.to_ascii_lowercase();
    kf.text_keys.iter().rev().find(|(_, k)| k.lines().any(|l| l.trim().to_ascii_lowercase() == want)).map(|(t, _)| *t)
}

/// A translation track's value at `t`: linear between its keys, held at the first and last.
fn trans_at(keys: &[(f32, [f32; 3])], t: f32) -> Option<[f32; 3]> {
    let first = keys.first()?;
    let last = keys.last()?;
    if t <= first.0 {
        return Some(first.1);
    }
    if t >= last.0 {
        return Some(last.1);
    }
    let i = keys.iter().position(|(k, _)| *k >= t)?;
    let ((t0, p), (t1, q)) = (keys[i - 1], keys[i]);
    let w = if t1 > t0 { (t - t0) / (t1 - t0) } else { 1.0 };
    Some([p[0] + (q[0] - p[0]) * w, p[1] + (q[1] - p[1]) * w, p[2] + (q[2] - p[2]) * w])
}

/// How fast group `group` carries the accumulation node across the ground, units a second
/// (OpenMW's `Animation::addAnimSource` / `calcAnimVelocity`): the node's translation, interpolated
/// at the group's last `Loop Start` key (else `Start`) and last `Loop Stop` key (else `Stop`), the
/// horizontal distance between the two over the time between them. If the loop keys give nothing,
/// the `Start`/`Stop` window is measured instead. What the walk or run is played against, so its
/// feet keep the ground at the actor's pace. 0 for a group that does not travel.
pub fn velocity(kf: &KfSequence, group: &str) -> f32 {
    let Some(root) = accum_root(kf) else { return 0.0 };
    let Some(t) = kf.tracks.iter().find(|t| t.node.eq_ignore_ascii_case(root)) else { return 0.0 };
    let key = |tail: &str| last_key(kf, &format!("{group}: {tail}"));
    let measure = |a: Option<f32>, b: Option<f32>| -> f32 {
        let (Some(a), Some(b)) = (a, b) else { return 0.0 };
        let dt = b - a;
        if dt <= 1e-4 {
            return 0.0;
        }
        let (Some(p), Some(q)) = (trans_at(&t.data.trans, a), trans_at(&t.data.trans, b)) else { return 0.0 };
        ((q[0] - p[0]).powi(2) + (q[1] - p[1]).powi(2)).sqrt() / dt
    };
    let v = measure(key("loop start").or_else(|| key("start")), key("loop stop").or_else(|| key("stop")));
    if v > 0.0 {
        v
    } else {
        measure(key("start"), key("stop"))
    }
}

/// The `.kf` laid out for `windows` (see [`windows`]): each track's window of keys moved
/// into its bone group's band, the accumulation root's travel across the ground taken off
/// ([`strip_root_motion`]). `None` when no slot plays anything.
pub fn layout(kf: &KfSequence, windows: &[Option<(f32, f32)>; 4]) -> Option<KfSequence> {
    layout_over(&[kf], &windows.map(|w| w.map(|w| (0, w))))
}

/// [`layout`] over several sources (see [`windows_over`]): each bone group's tracks are the chosen
/// source's, so a Biped creature's legs can walk by `xbase_anim` while its arms play its own attack.
pub fn layout_over(kfs: &[&KfSequence], windows: &[Option<(usize, (f32, f32))>; 4]) -> Option<KfSequence> {
    layout_filled(kfs, windows, &Default::default())
}

/// The windows the sources *under* each slot's chosen one have for the same group, nearest first:
/// where the chosen source has the group, the group in the others; where the slot played the idle
/// (it named none, or none has it), their idles. [`layout_filled`] takes the bones the chosen
/// source does not key from them.
///
/// This filling is OpenMW's behavior, not Morrowind.exe's: vanilla binds each animation group to one
/// source model and leaves a bone that source does not key undriven (it keeps whatever was last written;
/// there is no base pose, loop or hold; `cs-ghidra/archive/r19.md` 3). Kept because mods target OpenMW.
pub fn fills_over(kfs: &[&KfSequence], windows: &[Option<(usize, (f32, f32))>; 4], slots: &[Slot; 4]) -> [Vec<(usize, (f32, f32))>; 4] {
    let mut out: [Vec<(usize, (f32, f32))>; 4] = Default::default();
    for (k, (w, s)) in windows.iter().zip(slots.iter()).enumerate() {
        let Some((i, _)) = *w else { continue };
        let by_group = !s.group.is_empty() && window(kfs[i], &s.group).is_some();
        for j in (0..i).rev() {
            let under = if by_group { window(kfs[j], &s.group) } else { kfs[j].idle() };
            out[k].extend(under.map(|u| (j, u)));
        }
    }
    out
}

/// [`layout_over`] with per-bone sources, as OpenMW blends by node: a bone group's tracks are the
/// chosen source's, and a bone of the group the chosen source does not key is taken from the
/// first of `fills` ([`fills_over`]) that keys it - a creature's `.kf` that keys a few of the
/// bones a group moves keeps the base's keys for the rest, instead of leaving them in the rest
/// pose. A filled bone's keys are the other source's window, on the band's clock.
///
/// Filling an unkeyed bone from the base is OpenMW's behavior; vanilla Morrowind leaves it undriven
/// (see [`fills_over`]).
pub fn layout_filled(kfs: &[&KfSequence], windows: &[Option<(usize, (f32, f32))>; 4], fills: &[Vec<(usize, (f32, f32))>; 4]) -> Option<KfSequence> {
    if windows.iter().all(|w| w.is_none()) {
        return None;
    }
    let mut tracks = Vec::new();
    for (k, w) in windows.iter().enumerate() {
        let Some(first) = *w else { continue };
        // The nodes the sources before have keyed (a source's own tracks all stay).
        let mut have: Vec<&str> = Vec::new();
        for (i, (a, b)) in std::iter::once(first).chain(fills[k].iter().copied()) {
            let kf = kfs[i];
            let root = accum_root(kf);
            let before = have.len();
            for t in kf.tracks.iter().filter(|t| bone_group(&t.node) == k) {
                if have[..before].iter().any(|n| n.eq_ignore_ascii_case(&t.node)) {
                    continue;
                }
                have.push(&t.node);
                let mut d = t.data.window(a, b);
                if root.is_some_and(|r| t.node.eq_ignore_ascii_case(r)) {
                    strip_root_motion(&mut d, a);
                }
                tracks.push(KfTrack { node: t.node.clone(), ctrl: t.ctrl.clone(), data: shifted(&d, band_start(k) - a) });
            }
        }
    }
    let text_keys = vec![(0.0, "Idle: Start".to_string()), (band_start(4), "Idle: Stop".to_string())];
    Some(KfSequence { text_keys, tracks })
}

/// [`layout`] and [`bands`] at once: the `.kf` laid out for `slots`, and each bone group's
/// band. `None` when no slot plays anything.
pub fn layered(kf: &KfSequence, slots: &[Slot; 4]) -> Option<(KfSequence, [Option<Band>; 4])> {
    let w = windows(kf, slots);
    layout(kf, &w).map(|k| (k, bands(&w, slots)))
}

/// [`layered`] over several sources (see [`windows_over`]).
pub fn layered_over(kfs: &[&KfSequence], slots: &[Slot; 4]) -> Option<(KfSequence, [Option<Band>; 4])> {
    let w = windows_over(kfs, slots);
    layout_filled(kfs, &w, &fills_over(kfs, &w, slots)).map(|k| (k, bands(&w.map(|o| o.map(|(_, x)| x)), slots)))
}

/// One group of a model's animation sources as the page switches an actor to it in place (`ui/src/18_cellpreview.js`
/// `previewSwapActor`'s pool): the group's length and every node's keys from 0, the same windows, fills and root motion
/// taken off as [`layered_over`] lays out for a whole-body play. `None` when no source has the group.
pub fn group_tracks(kfs: &[&KfSequence], group: &str) -> Option<(f32, Vec<KfTrack>)> {
    if group.trim().is_empty() || !kfs.iter().any(|k| window(k, group).is_some()) {
        return None;
    }
    let slots: [Slot; 4] = std::array::from_fn(|_| Slot { group: group.to_string(), at: 0.0, speed: 1.0 });
    let w = windows_over(kfs, &slots);
    let (_, (a, b)) = w.iter().flatten().next().copied()?;
    let laid = layout_filled(kfs, &w, &fills_over(kfs, &w, &slots))?;
    let tracks = laid.tracks.into_iter().map(|t| KfTrack { data: shifted(&t.data, -band_start(bone_group(&t.node))), ..t }).collect();
    Some(((b - a).max(0.0), tracks))
}

/// A group's own text keys, from the last source that has it, as `(time from the group's start, key)`: each line
/// `"<group>: <key>"` in its window, the key in lower case (`"chop start"`, `"equip attach"`, `"hit"`), in time order.
pub fn group_keys(kfs: &[&KfSequence], group: &str) -> Vec<(f32, String)> {
    let Some((kf, (a, b))) = kfs.iter().rev().find_map(|k| window(k, group).map(|w| (*k, w))) else { return Vec::new() };
    let want = format!("{}:", group.to_ascii_lowercase());
    let mut out = Vec::new();
    for (t, text) in &kf.text_keys {
        if *t < a - 1e-4 || *t > b + 1e-4 {
            continue;
        }
        for line in text.lines() {
            let l = line.trim().to_ascii_lowercase();
            if let Some(rest) = l.strip_prefix(&want) {
                out.push(((t - a).max(0.0), rest.trim().to_string()));
            }
        }
    }
    out.sort_by(|x, y| x.0.total_cmp(&y.0));
    out
}

/// A spec without its times and speeds: what the laid-out clip depends on, for a cache key.
pub fn spec_groups(slots: &[Slot; 4]) -> String {
    slots.iter().map(|s| s.group.to_ascii_lowercase()).collect::<Vec<_>>().join(",")
}

/// The band a link's keys fall in: the middle of its first and last key, which a clip's
/// window (with the one key either side `window` keeps) puts inside its band.
fn band_of(d: &KfData) -> Option<usize> {
    let mut lo = f32::MAX;
    let mut hi = f32::MIN;
    let mut see = |t: f32| {
        lo = lo.min(t);
        hi = hi.max(t);
    };
    d.rot.iter().for_each(|(t, _)| see(*t));
    d.trans.iter().for_each(|(t, _)| see(*t));
    d.scales.iter().for_each(|(t, _)| see(*t));
    if let Some(c) = &d.rot_xyz {
        c.iter().flatten().for_each(|(t, _)| see(*t));
    }
    if lo > hi {
        return None;
    }
    let k = ((lo + hi) / 2.0 / 1000.0).floor() as i64 - 1;
    (0..4).contains(&k).then_some(k as usize)
}

/// Each animated link of `parts` given its band's window and clock (see the module).
/// Links whose keys are not in a band - a mesh's own controllers - are left as they are.
pub fn retime(parts: &mut [DrawPart], bands: &[Option<Band>; 4]) {
    let fix = |l: &mut AnimLink| {
        let Some(b) = band_of(&l.data).and_then(|k| bands[k]) else { return };
        l.ctrl.start = b.start;
        l.ctrl.stop = b.stop;
        l.ctrl.frequency = b.frequency;
        l.ctrl.phase = b.phase;
        l.ctrl.flags = (l.ctrl.flags & !0x6) | 0x8; // on, looping
    };
    for p in parts.iter_mut() {
        if let Some(a) = p.anim.as_mut() {
            a.nodes.iter_mut().for_each(fix);
        }
        if let Some(s) = p.skin.as_mut() {
            s.bones.iter_mut().flat_map(|b| b.chain.iter_mut()).for_each(fix);
        }
    }
}

/// The game's group kinds (Morrowind.exe's kind table at 0x78b0a8, by the 150 group names at 0x78a970;
/// `cs-ghidra/archive/r44_anim.md` 1d): which text keys a group has and where it gives its slot back.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum GroupKind {
    /// 0: played once (the hits, deaths and knockdowns): Start, Stop.
    Once,
    /// 1: looping (the idles, every walk, run, sneak, swim, turn and jump, Torch, KnockOut, Inventory*):
    /// Start, Stop, Loop Start, Loop Stop.
    Loop,
    /// 2: a creature's attacks (Attack1-3, SwimAttack1-3): Start, Hit, Stop.
    CreatureAttack,
    /// 3: Crossbow, BowAndArrow, ThrowWeapon: equip, unequip, then the shot's keys.
    Ranged,
    /// 4: Shield: Block Start, Block Hit, Block Stop.
    Shield,
    /// 5: PickProbe: equip, unequip, then Start and Stop.
    PickProbe,
    /// 6: SpellCast: equip, unequip, then Self, Touch and Target (each Start, Release, Stop).
    Spell,
    /// 7: HandToHand, WeaponOneHand, WeaponTwoHand, WeaponTwoWide: equip, unequip, then Slash, Chop and
    /// Thrust (each Start, Min Attack, Max Attack, Min Hit, Hit and the three follow-throughs' Start and Stop).
    Weapon,
}

const KEYS_ONCE: [&str; 2] = ["start", "stop"];
const KEYS_LOOP: [&str; 4] = ["start", "stop", "loop start", "loop stop"];
const KEYS_ATTACK: [&str; 3] = ["start", "hit", "stop"];
const KEYS_RANGED: [&str; 15] = [
    "equip start", "equip attach", "equip stop", "unequip start", "unequip detach", "unequip stop",
    "shoot start", "shoot attach", "shoot min attack", "shoot max attack", "shoot min hit", "shoot release",
    "shoot follow start", "shoot follow attach", "shoot follow stop",
];
const KEYS_SHIELD: [&str; 3] = ["block start", "block hit", "block stop"];
const KEYS_PICK: [&str; 8] = ["equip start", "equip attach", "equip stop", "unequip start", "unequip detach", "unequip stop", "start", "stop"];
const KEYS_SPELL: [&str; 15] = [
    "equip start", "equip attach", "equip stop", "unequip start", "unequip detach", "unequip stop",
    "self start", "self release", "self stop", "touch start", "touch release", "touch stop", "target start", "target release", "target stop",
];
const KEYS_WEAPON: [&str; 39] = [
    "equip start", "equip attach", "equip stop", "unequip start", "unequip detach", "unequip stop",
    "slash start", "slash min attack", "slash max attack", "slash min hit", "slash hit",
    "slash small follow start", "slash small follow stop", "slash medium follow start", "slash medium follow stop", "slash large follow start", "slash large follow stop",
    "chop start", "chop min attack", "chop max attack", "chop min hit", "chop hit",
    "chop small follow start", "chop small follow stop", "chop medium follow start", "chop medium follow stop", "chop large follow start", "chop large follow stop",
    "thrust start", "thrust min attack", "thrust max attack", "thrust min hit", "thrust hit",
    "thrust small follow start", "thrust small follow stop", "thrust medium follow start", "thrust medium follow stop", "thrust large follow start", "thrust large follow stop",
];

impl GroupKind {
    /// The key names the game reads for a group of this kind, by their number (lower case).
    pub fn keys(self) -> &'static [&'static str] {
        match self {
            GroupKind::Once => &KEYS_ONCE,
            GroupKind::Loop => &KEYS_LOOP,
            GroupKind::CreatureAttack => &KEYS_ATTACK,
            GroupKind::Ranged => &KEYS_RANGED,
            GroupKind::Shield => &KEYS_SHIELD,
            GroupKind::PickProbe => &KEYS_PICK,
            GroupKind::Spell => &KEYS_SPELL,
            GroupKind::Weapon => &KEYS_WEAPON,
        }
    }

    /// The key numbers at which the group gives its slot back (UpdateActorAnimation 0x46c860, cs-ghidra/archive/r44_anim.md 1d): a
    /// once or looping group at its Stop (a loop's after its count of passes); a ranged weapon at Equip Stop,
    /// Unequip Stop and Shoot Follow Stop (2, 5, 14); the shield after Block Stop; the pick at 2, 5, 7; the spell at
    /// 2, 5 and each range's Stop (8, 11, 14); a melee weapon at 2, 5 and each follow-through's Stop (12, 14, 16, 23,
    /// 25, 27, 34, 36, 38). A creature attack's was not read: empty. The Hit, Min/Max Attack and Release keys do not
    /// end the slot: the combat code reads their times.
    pub fn releases(self) -> &'static [usize] {
        match self {
            GroupKind::Once | GroupKind::Loop => &[1],
            GroupKind::CreatureAttack => &[],
            GroupKind::Ranged => &[2, 5, 14],
            GroupKind::Shield => &[2],
            GroupKind::PickProbe => &[2, 5, 7],
            GroupKind::Spell => &[2, 5, 8, 11, 14],
            GroupKind::Weapon => &[2, 5, 12, 14, 16, 23, 25, 27, 34, 36, 38],
        }
    }
}

/// A group's kind by its name (case-insensitive), as the game's kind table has it (cs-ghidra/archive/r44_anim.md 1d); `None` for a
/// name that is none of the kinds listed there.
pub fn group_kind(group: &str) -> Option<GroupKind> {
    let g = group.trim().to_ascii_lowercase();
    let num = |rest: &str, lo: u8, hi: u8| rest.len() == 1 && rest.as_bytes()[0] >= b'0' + lo && rest.as_bytes()[0] <= b'0' + hi;
    let stance = |rest: &str| ["", "hh", "1h", "2c", "2w"].contains(&rest);
    let moves = ["walkforward", "walkback", "walkleft", "walkright", "turnleft", "turnright", "runforward", "runback", "runleft", "runright", "sneakforward", "sneakback", "sneakleft", "sneakright", "jump"];
    Some(match g.as_str() {
        "knockdown" | "deathknockdown" | "deathknockout" | "swimknockdown" | "swimdeathknockdown" | "swimdeathknockout" => GroupKind::Once,
        "crossbow" | "bowandarrow" | "throwweapon" => GroupKind::Ranged,
        "shield" => GroupKind::Shield,
        "pickprobe" => GroupKind::PickProbe,
        "spellcast" => GroupKind::Spell,
        "handtohand" | "weapononehand" | "weapontwohand" | "weapontwowide" => GroupKind::Weapon,
        "idle" | "idlehh" | "idle1h" | "idle2c" | "idle2w" | "idleswim" | "idlespell" | "idlecrossbow" | "idlesneak" | "idlestorm" | "torch" | "knockout" | "swimknockout"
        | "spellturnleft" | "spellturnright" | "swimturnleft" | "swimturnright" => GroupKind::Loop,
        _ if g.starts_with("inventory") => GroupKind::Loop,
        _ if g.strip_prefix("idle").is_some_and(|r| num(r, 2, 9)) => GroupKind::Loop,
        _ if g.strip_prefix("hit").is_some_and(|r| num(r, 1, 5)) || g.strip_prefix("swimhit").is_some_and(|r| num(r, 1, 3)) => GroupKind::Once,
        _ if g.strip_prefix("death").is_some_and(|r| num(r, 1, 5)) => GroupKind::Once,
        _ if g.strip_prefix("swimdeath").is_some_and(|r| r.is_empty() || num(r, 2, 5)) => GroupKind::Once,
        _ if g.strip_prefix("attack").is_some_and(|r| num(r, 1, 3)) || g.strip_prefix("swimattack").is_some_and(|r| num(r, 1, 3)) => GroupKind::CreatureAttack,
        _ if ["swimwalk", "swimrun"].iter().any(|p| g.strip_prefix(p).is_some_and(|r| ["forward", "back", "left", "right"].contains(&r))) => GroupKind::Loop,
        _ if moves.iter().any(|m| g.strip_prefix(m).is_some_and(stance)) => GroupKind::Loop,
        _ => return None,
    })
}

/// Whether the key `key` (a name of the group's kind, any case) is where the game gives a group's slot back
/// ([`GroupKind::releases`]); false for a group of no known kind or a key it does not have.
pub fn released_at(group: &str, key: &str) -> bool {
    let Some(k) = group_kind(group) else { return false };
    let key = key.trim().to_ascii_lowercase();
    k.keys().iter().position(|n| *n == key).is_some_and(|i| k.releases().contains(&i))
}

/// The time of a group's own key in `kf` (`"<group>: <key>"`, any case), the first such line.
fn key_time(kf: &KfSequence, group: &str, key: &str) -> Option<f32> {
    let want = format!("{}: {}", group.trim(), key).to_ascii_lowercase();
    kf.text_keys.iter().find(|(_, k)| k.lines().any(|l| l.trim().to_ascii_lowercase() == want)).map(|(t, _)| *t)
}

/// A group's window in `kf`, for laying it out and reading its keys: [`KfSequence::clip`]'s (Start and Stop, its
/// loop when it has one), else, for a weapon, shield, pick or spell group (kinds 3-7), whose keys are its kind's own
/// (`Equip Start` ... `Thrust Large Follow Stop`) and need not include a plain Start and Stop, the span from its
/// first to its last key of its kind. `None` when the file has neither.
pub fn window(kf: &KfSequence, group: &str) -> Option<(f32, f32)> {
    if let Some(w) = kf.clip(group) {
        return Some(w);
    }
    let k = group_kind(group).filter(|k| !matches!(k, GroupKind::Once | GroupKind::Loop | GroupKind::CreatureAttack))?;
    let times: Vec<f32> = k.keys().iter().filter_map(|n| key_time(kf, group, n)).collect();
    let a = times.iter().copied().fold(f32::MAX, f32::min);
    let b = times.iter().copied().fold(f32::MIN, f32::max);
    (b > a + 1e-4).then_some((a, b))
}

/// What a request plays of a weapon, shield, pick or spell group (kinds 3-7) started from its first key: from that
/// key (`Equip Start`, `Block Start`) to the first key after it where the game gives the slot back (`Equip Stop`,
/// `Block Stop`; cs-ghidra/archive/r44_anim.md 1d). `None` for any other kind, or a file without those keys.
pub fn play_window(kf: &KfSequence, group: &str) -> Option<(f32, f32)> {
    let k = group_kind(group).filter(|k| !matches!(k, GroupKind::Once | GroupKind::Loop | GroupKind::CreatureAttack))?;
    let a = key_time(kf, group, k.keys()[0])?;
    let b = k.releases().iter().filter_map(|&i| k.keys().get(i)).filter_map(|n| key_time(kf, group, n)).filter(|t| *t > a + 1e-4).fold(f32::MAX, f32::min);
    (b < f32::MAX).then_some((a, b))
}

/// The text-key lines the game would log as "Bad note string" (ParseAnimationTextKeys 0x4c30f0, cs-ghidra/archive/r44_anim.md 1d): a
/// line `"<group>: <key>"` naming a group of a known kind with a key that kind does not have. `Sound:` and
/// `SoundGen:` lines belong to the group before them and are not checked here; a group name outside the kinds
/// listed is not judged (the game's whole 150-name table is not here). Each as written, in file order.
pub fn bad_notes(kf: &KfSequence) -> Vec<String> {
    let mut out = Vec::new();
    for (_, text) in &kf.text_keys {
        for line in text.lines() {
            let l = line.trim();
            let Some((g, key)) = l.split_once(':') else { continue };
            if g.trim().eq_ignore_ascii_case("sound") || g.trim().eq_ignore_ascii_case("soundgen") {
                continue;
            }
            let Some(k) = group_kind(g) else { continue };
            let key = key.trim().to_ascii_lowercase();
            if !k.keys().contains(&key.as_str()) {
                out.push(l.to_string());
            }
        }
    }
    out
}

/// When `name: Start` is keyed, for a group with no length.
fn start_of(kf: &KfSequence, name: &str) -> Option<f32> {
    let want = format!("{name}: start").to_ascii_lowercase();
    kf.text_keys.iter().find(|(_, k)| k.lines().any(|l| l.trim().to_ascii_lowercase() == want)).map(|(t, _)| *t)
}

/// The groups a `.kf` marks, in file order, each with the window [`KfSequence::clip`]
/// gives it (its loop when it has one); a group with no length with its one instant.
pub fn groups(kf: &KfSequence) -> Vec<(String, f32, f32)> {
    let mut seen: Vec<String> = Vec::new();
    let mut out = Vec::new();
    for (_, k) in &kf.text_keys {
        for line in k.lines() {
            let line = line.trim();
            let Some((name, tail)) = line.split_once(':') else { continue };
            let name = name.trim();
            // A group's first key: `Start`, or its kind's first (`Equip Start`, `Block Start`: cs-ghidra/archive/r44_anim.md 1d).
            let first = group_kind(name).map(|k| k.keys()[0]).unwrap_or("start");
            if !tail.trim().eq_ignore_ascii_case("start") && !tail.trim().eq_ignore_ascii_case(first) {
                continue;
            }
            if name.is_empty() || seen.iter().any(|s| s.eq_ignore_ascii_case(name)) {
                continue;
            }
            seen.push(name.to_string());
            /* A group with no length - a banner's `Idle`, its still pose - is listed with its
               one instant, so a script's `PlayGroup Idle` finds it (the page takes it as the
               mesh's own idle). A weapon, spell, shield or pick group without a plain Start and
               Stop is listed with what a request plays of it: its first key to its first release
               ([`play_window`]). */
            if let Some((a, b)) = kf.clip(name).or_else(|| play_window(kf, name)) {
                out.push((name.to_string(), a, b));
            } else if let Some(t) = start_of(kf, name) {
                out.push((name.to_string(), t, t));
            }
        }
    }
    out
}

/// [`groups`] of several sources, base first, each with how fast it carries the actor across the
/// ground ([`velocity`], read from the source that has the group): a later source's group replaces
/// an earlier one of the same name, as it does in OpenMW.
pub fn groups_over(kfs: &[&KfSequence]) -> Vec<(String, f32, f32, f32)> {
    let mut out: Vec<(String, f32, f32, f32)> = Vec::new();
    for kf in kfs {
        for (g, a, b) in groups(kf) {
            let row = (g.clone(), a, b, velocity(kf, &g));
            match out.iter_mut().find(|r| r.0.eq_ignore_ascii_case(&row.0)) {
                Some(r) => *r = row,
                None => out.push(row),
            }
        }
    }
    out
}

/// The eight SNDG types, in the game's order (r24 3c: `SoundGen: <name>` is the index of the
/// name here): what a creature's SNDG record is keyed by.
pub const SOUND_GEN_NAMES: [&str; 8] = ["Left", "Right", "SwimLeft", "SwimRight", "Moan", "Roar", "Scream", "Land"];

/// What a text key asks to be played (`Sound:` and `SoundGen:`, as Morrowind.exe reads them:
/// `cs-ghidra/archive/r24.md` 3c).
#[derive(Clone, Debug, PartialEq)]
pub enum SoundKey {
    /// `Sound: <id>[, volume[, pitch]]`: that SOUN record; the numbers multiply (1 when absent).
    Sound { id: String, volume: f32, pitch: f32 },
    /// `SoundGen: <name>`: the SNDG type, an index into [`SOUND_GEN_NAMES`].
    Gen(u8),
}

/// One text-key line as a sound key: `Sound: id[, vol[, pitch]]` (the separator a comma or a
/// space, so an id holds none) or `SoundGen: name` (a name of [`SOUND_GEN_NAMES`], any case);
/// anything else - a group's `Start`, a name the game does not know - `None`.
pub fn parse_sound_key(line: &str) -> Option<SoundKey> {
    let (head, tail) = line.trim().split_once(':')?;
    let tail = tail.trim();
    if head.trim().eq_ignore_ascii_case("soundgen") {
        let name = tail.split([',', ' ', '\t']).find(|t| !t.is_empty())?;
        let i = SOUND_GEN_NAMES.iter().position(|n| n.eq_ignore_ascii_case(name))?;
        return Some(SoundKey::Gen(i as u8));
    }
    if head.trim().eq_ignore_ascii_case("sound") {
        let mut toks = tail.split([',', ' ', '\t']).filter(|t| !t.is_empty());
        let id = toks.next()?.to_string();
        let volume = toks.next().and_then(|t| t.parse::<f32>().ok()).filter(|v| v.is_finite()).unwrap_or(1.0);
        let pitch = toks.next().and_then(|t| t.parse::<f32>().ok()).filter(|v| v.is_finite()).unwrap_or(1.0);
        return Some(SoundKey::Sound { id, volume, pitch });
    }
    None
}

/// The sound keys inside `group`'s window ([`KfSequence::clip`], its loop when it has one),
/// in the order they fire - by time, a file's order within one time - each with its time
/// counted from the window's start. Empty for a group the file does not have.
pub fn sound_keys(kf: &KfSequence, group: &str) -> Vec<(f32, SoundKey)> {
    let Some((a, b)) = window(kf, group).or_else(|| start_of(kf, group).map(|t| (t, t))) else { return Vec::new() };
    let mut out: Vec<(f32, SoundKey)> = Vec::new();
    for (t, k) in &kf.text_keys {
        if *t < a - 1e-4 || *t > b + 1e-4 {
            continue;
        }
        for line in k.lines() {
            if let Some(sk) = parse_sound_key(line) {
                out.push(((*t - a).max(0.0), sk));
            }
        }
    }
    out.sort_by(|x, y| x.0.total_cmp(&y.0));
    out
}

/// [`sound_keys`] of several sources, base first: the last source that has the group, as
/// [`groups_over`] has it.
pub fn sound_keys_over(kfs: &[&KfSequence], group: &str) -> Vec<(f32, SoundKey)> {
    kfs.iter().rev().find(|kf| window(kf, group).is_some() || start_of(kf, group).is_some()).map(|kf| sound_keys(kf, group)).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::nif::KfCtrl;

    fn track(node: &str, times: &[f32]) -> KfTrack {
        KfTrack {
            node: node.into(),
            ctrl: KfCtrl { next: -1, flags: 8, frequency: 1.0, phase: 0.0, start: 0.0, stop: 0.0, target: -1, data: -1 },
            data: KfData { rot: times.iter().map(|t| (*t, [1.0, 0.0, 0.0, 0.0])).collect(), rot_xyz: None, rot_order: 0, trans: Vec::new(), scales: Vec::new() },
        }
    }

    fn kf() -> KfSequence {
        let times: Vec<f32> = (0..=12).map(|i| i as f32 * 0.5).collect();
        KfSequence {
            text_keys: vec![
                (0.0, "Idle: Start".into()),
                (2.0, "Idle: Stop\r\nIdle2: Start".into()),
                (2.5, "Idle2: Loop Start".into()),
                (4.0, "Idle2: Loop Stop".into()),
                (5.0, "Idle2: Stop".into()),
                (6.0, "Death1: Start".into()),
                (6.0, "Death1: Stop".into()),
            ],
            tracks: vec![track("Bip01 Pelvis", &times), track("Bip01 Spine1", &times), track("Bip01 L Forearm", &times), track("Bip01 R Hand", &times)],
        }
    }

    /// A walk whose `Bip01` travels 0 -> 200 across the ground in 2 s (and bobs 0 -> 5 -> 0):
    /// laid out, it stays where the walk starts across the ground and keeps its bob; its
    /// velocity is 100 units a second; a group with no travel is 0.
    #[test]
    fn a_walk_s_root_motion_is_taken_off_and_its_velocity_measured() {
        let mut root = track("Bip01", &[]);
        root.data.trans = vec![(10.0, [0.0, 0.0, 0.0]), (11.0, [0.0, 100.0, 5.0]), (12.0, [0.0, 200.0, 0.0])];
        let mut k = kf();
        k.text_keys.push((10.0, "WalkForward: Start".into()));
        k.text_keys.push((12.0, "WalkForward: Stop".into()));
        k.tracks.push(root);
        assert!((velocity(&k, "WalkForward") - 100.0).abs() < 1e-3);
        assert_eq!(velocity(&k, "Idle"), 0.0);
        let slots = parse_spec("WalkForward@0").unwrap();
        let (laid, _) = layered(&k, &slots).unwrap();
        let t = laid.tracks.iter().find(|t| t.node == "Bip01").unwrap();
        assert!(t.data.trans.iter().all(|(_, v)| v[0] == 0.0 && v[1] == 0.0), "{:?}", t.data.trans);
        assert!(t.data.trans.iter().any(|(_, v)| v[2] == 5.0), "the bob kept: {:?}", t.data.trans);
        // Any other node keeps its translation.
        let mut k2 = k.clone();
        k2.tracks.last_mut().unwrap().node = "Bip01 Pelvis".into();
        let (laid2, _) = layered(&k2, &slots).unwrap();
        assert!(laid2.tracks.iter().any(|t| t.data.trans.iter().any(|(_, v)| v[1] == 200.0)));
    }

    /// OpenMW's walk velocity: the accumulation node interpolated at the last `Loop Start`/`Start`
    /// and `Loop Stop`/`Stop` keys, not the translation keys that happen to lie inside.
    #[test]
    fn velocity_is_interpolated_at_the_loop_keys() {
        let walk = |keys: &[(f32, &str)], trans: Vec<(f32, [f32; 3])>| {
            let mut k = kf();
            k.text_keys.extend(keys.iter().map(|(t, s)| (*t, s.to_string())));
            let mut r = track("Bip01", &[]);
            r.data.trans = trans;
            k.tracks.push(r);
            k
        };
        // Keys off the window's ends: 0 at t=9, 300 at t=12 (100 a second), z climbing, ignored.
        let off = walk(
            &[(10.0, "W: Start"), (11.0, "W: Loop Start"), (12.0, "W: Loop Stop"), (13.0, "W: Stop")],
            vec![(9.0, [0.0, 0.0, 0.0]), (12.0, [0.0, 300.0, 50.0]), (15.0, [0.0, 300.0, 90.0])],
        );
        // Loop 11 -> 12: y 200 -> 300, in one second; the old keys-inside read (12 -> 12) found none.
        assert!((velocity(&off, "W") - 100.0).abs() < 1e-3);
        // Interpolated between keys, x and y both: 2 s of a 3 s run of 5 units.
        let diag = walk(&[(0.5, "D: Start"), (2.5, "D: Stop")], vec![(0.0, [0.0, 0.0, 0.0]), (3.0, [3.0, 4.0, 0.0])]);
        let v = 5.0 / 3.0;
        assert!((velocity(&diag, "D") - v).abs() < 1e-3, "{}", velocity(&diag, "D"));
        // The last of repeated keys wins.
        let twice = walk(&[(10.0, "W: Start"), (11.0, "W: Start"), (12.0, "W: Stop")], vec![(10.0, [0.0, 0.0, 0.0]), (12.0, [0.0, 200.0, 0.0])]);
        assert!((velocity(&twice, "W") - 100.0).abs() < 1e-3);
    }

    /// Keys on the window's ends read as before: first to last key over the time between.
    #[test]
    fn velocity_with_keys_on_the_window_ends_is_unchanged() {
        let mut k = kf();
        k.text_keys.push((10.0, "W: Start".into()));
        k.text_keys.push((12.0, "W: Stop".into()));
        let mut r = track("Root Bone", &[]);
        r.data.trans = vec![(10.0, [0.0, 0.0, 0.0]), (11.0, [30.0, 40.0, 9.0]), (12.0, [60.0, 80.0, 0.0])];
        k.tracks.push(r);
        assert!((velocity(&k, "W") - 50.0).abs() < 1e-3);
        // With a loop on the same ends it is the same.
        k.text_keys.push((10.0, "W: Loop Start".into()));
        k.text_keys.push((12.0, "W: Loop Stop".into()));
        assert!((velocity(&k, "W") - 50.0).abs() < 1e-3);
    }

    /// A loop that does not travel (or has no length) falls back to the Start/Stop window.
    #[test]
    fn velocity_falls_back_to_the_start_stop_window() {
        let mut k = kf();
        for (t, s) in [(10.0, "W: Start"), (11.0, "W: Loop Start"), (11.0, "W: Loop Stop"), (14.0, "W: Stop")] {
            k.text_keys.push((t, s.into()));
        }
        let mut r = track("Bip01", &[]);
        r.data.trans = vec![(10.0, [0.0, 0.0, 0.0]), (14.0, [0.0, 400.0, 0.0])];
        k.tracks.push(r);
        assert!((velocity(&k, "W") - 100.0).abs() < 1e-3); // loop of no length
        k.text_keys.retain(|(_, s)| s != "W: Loop Stop");
        k.text_keys.push((13.0, "W: Loop Stop".into()));
        k.tracks.last_mut().unwrap().data.trans = vec![(10.0, [0.0, 0.0, 0.0]), (11.0, [0.0, 100.0, 0.0]), (13.0, [0.0, 100.0, 0.0]), (14.0, [0.0, 400.0, 0.0])];
        assert!((velocity(&k, "W") - 100.0).abs() < 1e-3); // loop standing still: 0 -> 400 over 4 s
    }

    #[test]
    fn a_group_request_names_the_spec_and_the_model() {
        assert_eq!(group_request("__grp/Idle3/r/xsiltstrider.nif"), Some(("Idle3", "r/xsiltstrider.nif")));
        assert_eq!(group_request("__grp/Idle3@12.5*2,,,/r/x.nif"), Some(("Idle3@12.5*2,,,", "r/x.nif")));
        assert_eq!(group_request("r/xsiltstrider.nif"), None);
        assert_eq!(group_request("__grp//x.nif"), None);
        assert_eq!(model_of("__grp/Hit1/x.nif"), "x.nif");
        assert_eq!(model_of("x.nif"), "x.nif");
    }

    #[test]
    fn a_spec_is_one_slot_or_four() {
        let s = parse_spec("Idle2@12.5*1.5").unwrap();
        assert!(s.iter().all(|x| *x == Slot { group: "Idle2".into(), at: 12.5, speed: 1.5 }));
        let s = parse_spec("WalkForward@3,,Idle9@4*x,").unwrap();
        assert_eq!(s[0], Slot { group: "WalkForward".into(), at: 3.0, speed: 1.0 });
        assert_eq!(s[1].group, "");
        assert_eq!(s[2], Slot { group: "Idle9".into(), at: 4.0, speed: 1.0 });
        assert!(parse_spec(",,,").is_none() && parse_spec("a,b").is_none());
        assert_eq!(spec_groups(&parse_spec("Walk@3,,Idle9@4*2,").unwrap()), "walk,,idle9,", "the cache key leaves the times out");
    }

    #[test]
    fn bones_fall_in_openmw_s_groups() {
        assert_eq!(bone_group("Bip01 Pelvis"), 0);
        assert_eq!(bone_group("Bip01 Spine"), 0);
        assert_eq!(bone_group("Bip01 L Thigh"), 0);
        assert_eq!(bone_group("Bip01 Spine1"), 1);
        assert_eq!(bone_group("Bip01 Head"), 1);
        assert_eq!(bone_group("Bip01 L Clavicle"), 2);
        assert_eq!(bone_group("Shield Bone"), 2);
        assert_eq!(bone_group("Bip01 R Finger1"), 3);
        assert_eq!(bone_group("Weapon Bone"), 3);
        assert_eq!(bone_group("Root Bone"), 0);
    }

    #[test]
    fn layered_puts_each_bone_group_in_its_band() {
        let slots = parse_spec("Idle2@10*2,,Idle2@10*2,Idle2@10*2").unwrap();
        let (k, bands) = layered(&kf(), &slots).expect("plays");
        assert_eq!(k.idle(), Some((0.0, band_start(4))), "one clip over every band");
        // The pelvis plays Idle2's loop (2.5..4) in band 0; the spine the idle (0..2) in band 1.
        assert_eq!(bands[0], Some(Band { start: 1000.0, stop: 1001.5, frequency: 2.0, phase: 1000.0 - 20.0 }));
        assert_eq!(bands[1], Some(Band { start: 2000.0, stop: 2002.0, frequency: 1.0, phase: 2000.0 }));
        let pelvis = &k.tracks[0].data.rot;
        assert!(pelvis.first().unwrap().0 >= 999.9 && pelvis.last().unwrap().0 <= 1001.6, "{pelvis:?}");
        assert_eq!(band_of(&k.tracks[0].data), Some(0));
        assert_eq!(band_of(&k.tracks[1].data), Some(1));
        assert_eq!(band_of(&k.tracks[2].data), Some(2));
        assert_eq!(band_of(&k.tracks[3].data), Some(3));
        // A group the file lacks plays the idle; nothing to play at all is None.
        let (_, b) = layered(&kf(), &parse_spec("Swim").unwrap()).unwrap();
        assert_eq!(b[0].unwrap().stop - b[0].unwrap().start, 2.0);
        let still = KfSequence { text_keys: vec![(0.0, "Idle: Start".into()), (0.0, "Idle: Stop".into())], tracks: Vec::new() };
        assert!(layered(&still, &parse_spec("Swim").unwrap()).is_none());
    }

    #[test]
    fn retime_gives_links_their_band_s_clock() {
        let slots = parse_spec("Idle2@10*2").unwrap();
        let (k, bands) = layered(&kf(), &slots).unwrap();
        let link = |d: &KfData| AnimLink { pre: crate::nif::identity(), local: crate::nif::identity(), ctrl: k.tracks[0].ctrl.clone(), data: d.clone(), name: String::new() };
        let own = KfData { rot: vec![(0.0, [1.0, 0.0, 0.0, 0.0]), (3.0, [1.0, 0.0, 0.0, 0.0])], ..Default::default() };
        let mut parts = vec![DrawPart {
            anim: Some(crate::nif::PartAnim { nodes: vec![link(&k.tracks[2].data), link(&own)], ..Default::default() }),
            ..Default::default()
        }];
        retime(&mut parts, &bands);
        let n = &parts[0].anim.as_ref().unwrap().nodes;
        assert_eq!((n[0].ctrl.start, n[0].ctrl.stop, n[0].ctrl.frequency, n[0].ctrl.phase), (3000.0, 3001.5, 2.0, 2980.0));
        // At the clock's reading when it began, the band's first frame.
        assert_eq!(n[0].ctrl.frequency * 10.0 + n[0].ctrl.phase, 3000.0);
        assert_eq!((n[1].ctrl.start, n[1].ctrl.stop), (0.0, 0.0), "a mesh's own controller is left alone");
    }

    #[test]
    fn groups_are_listed_with_their_windows() {
        let g = groups(&kf());
        assert_eq!(g, vec![("Idle".to_string(), 0.0, 2.0), ("Idle2".to_string(), 2.5, 4.0), ("Death1".to_string(), 6.0, 6.0)]);
    }

    /// A creature walk accumulates on `Root Bone` (no `Bip01` in its skeleton): its velocity is
    /// measured and its root motion taken off, as for an actor; with both, `Bip01` is the one
    /// (OpenMW's `{ "bip01", "root bone" }`), and a `.kf` with neither measures none.
    #[test]
    fn a_creature_walk_accumulates_on_root_bone_and_bip01_wins_when_both_are_there() {
        let walk = |names: &[&str]| {
            let mut k = kf();
            k.text_keys.push((10.0, "WalkForward: Start".into()));
            k.text_keys.push((12.0, "WalkForward: Stop".into()));
            for (i, n) in names.iter().enumerate() {
                let mut t = track(n, &[]);
                let speed = 100.0 * (i as f32 + 1.0); // the second root, if any, would be 200 a second
                t.data.trans = vec![(10.0, [0.0, 0.0, 0.0]), (12.0, [0.0, 2.0 * speed, 0.0])];
                k.tracks.push(t);
            }
            k
        };
        let creature = walk(&["Root Bone"]);
        assert_eq!(accum_root(&creature), Some("Root Bone"));
        assert!((velocity(&creature, "WalkForward") - 100.0).abs() < 1e-3);
        let (laid, _) = layered(&creature, &parse_spec("WalkForward@0").unwrap()).unwrap();
        let t = laid.tracks.iter().find(|t| t.node == "Root Bone").unwrap();
        assert!(t.data.trans.iter().all(|(_, v)| v[0] == 0.0 && v[1] == 0.0), "{:?}", t.data.trans);
        // Both: Bip01 (the first, 100 a second) is the accumulation root; Root Bone keeps its travel.
        let both = walk(&["Bip01", "Root Bone"]);
        assert_eq!(accum_root(&both), Some("Bip01"));
        assert!((velocity(&both, "WalkForward") - 100.0).abs() < 1e-3);
        let (laid, _) = layered(&both, &parse_spec("WalkForward@0").unwrap()).unwrap();
        let rb = laid.tracks.iter().find(|t| t.node == "Root Bone").unwrap();
        assert!(rb.data.trans.iter().any(|(_, v)| v[1] != 0.0));
        // Neither: nothing to measure, nothing to strip.
        let none = walk(&[]);
        assert_eq!((accum_root(&none), velocity(&none, "WalkForward")), (None, 0.0));
    }

    /// A Biped creature's animation is two sources, `xbase_anim` under its own `.kf`: a group is the
    /// last source's that has it, the rest comes from the one beneath, and a group's velocity is
    /// measured in the source it is taken from.
    #[test]
    fn a_biped_creature_walks_by_the_base_and_acts_by_its_own() {
        let mut base = kf();
        base.text_keys = vec![
            (0.0, "Idle: Start".into()), (1.0, "Idle: Stop".into()),
            (10.0, "WalkForward: Start".into()), (12.0, "WalkForward: Stop".into()),
        ];
        let mut bip = track("Bip01", &[]);
        bip.data.trans = vec![(10.0, [0.0, 0.0, 0.0]), (12.0, [0.0, 300.0, 0.0])];
        base.tracks = vec![bip, track("Bip01 Spine1", &[0.0, 1.0, 10.0, 12.0])];
        let mut own = kf();
        own.text_keys = vec![
            (0.0, "Idle: Start".into()), (2.0, "Idle: Stop".into()),
            (5.0, "AttackWeapon: Start".into()), (6.0, "AttackWeapon: Stop".into()),
        ];
        own.tracks = vec![track("Bip01 Spine1", &[0.0, 2.0, 5.0, 6.0])];
        let kfs = [&base, &own];
        // The groups: the base's walk (with its velocity), its own idle over the base's, its attack.
        let g = groups_over(&kfs);
        let names: Vec<&str> = g.iter().map(|r| r.0.as_str()).collect();
        assert_eq!(names, ["Idle", "WalkForward", "AttackWeapon"]);
        assert_eq!(g[0].2, 2.0, "the creature's own Idle replaces the base's");
        assert!((g[1].3 - 150.0).abs() < 1e-3, "the walk's velocity is the base's: {:?}", g[1]);
        // Windows: a walk from source 0, the attack from source 1, an unknown group the top idle.
        let w = windows_over(&kfs, &parse_spec("WalkForward").unwrap());
        assert!(w.iter().all(|x| matches!(x, Some((0, (a, b))) if (*a, *b) == (10.0, 12.0))), "{w:?}");
        let w = windows_over(&kfs, &parse_spec("AttackWeapon").unwrap());
        assert!(w.iter().all(|x| matches!(x, Some((1, _)))), "{w:?}");
        let w = windows_over(&kfs, &parse_spec("NoSuchGroup,WalkForward,AttackWeapon,").unwrap());
        assert!(matches!(w[0], Some((1, _))), "unknown: the top source's idle: {:?}", w[0]);
        assert!(matches!(w[1], Some((0, _))) && matches!(w[2], Some((1, _))));
        // Laid out: the lower body's root travel (Bip01) taken off the base's walk.
        let (laid, _) = layered_over(&kfs, &parse_spec("WalkForward").unwrap()).unwrap();
        let bip = laid.tracks.iter().find(|t| t.node == "Bip01").unwrap();
        assert!(bip.data.trans.iter().all(|(_, v)| v[1] == 0.0), "{:?}", bip.data.trans);
        // One source is the old behaviour.
        assert_eq!(layered_over(&[&base], &parse_spec("WalkForward").unwrap()).map(|r| r.0.tracks.len()), layered(&base, &parse_spec("WalkForward").unwrap()).map(|r| r.0.tracks.len()));
    }

    /// A creature's `.kf` that keys a few bones of a group the base also keys: the bones it does not
    /// key take the base's keys, in the same group's window; its own bones stay its own.
    #[test]
    fn a_bone_the_creature_does_not_key_takes_the_base_s_keys() {
        // Spine and Head are both in one bone group; the base keys both, the creature only Head.
        assert_eq!(bone_group("Bip01 Spine1"), bone_group("Bip01 Head"));
        let mut base = kf();
        base.text_keys = vec![(0.0, "Idle: Start".into()), (1.0, "Idle: Stop".into()), (10.0, "Hit: Start".into()), (11.0, "Hit: Stop".into())];
        base.tracks = vec![track("Bip01 Spine1", &[0.0, 1.0, 10.0, 11.0]), track("Bip01 Head", &[0.0, 1.0, 10.0, 11.0])];
        let mut own = kf();
        own.text_keys = vec![(0.0, "Idle: Start".into()), (2.0, "Idle: Stop".into()), (5.0, "Hit: Start".into()), (6.0, "Hit: Stop".into())];
        own.tracks = vec![track("bip01 head", &[0.0, 2.0, 5.0, 6.0])];
        let kfs = [&base, &own];
        for spec in ["Hit", "Idle"] {
            let slots = parse_spec(spec).unwrap();
            let (laid, _) = layered_over(&kfs, &slots).unwrap();
            let k = bone_group("Bip01 Head");
            let nodes: Vec<&str> = laid.tracks.iter().filter(|t| bone_group(&t.node) == k).map(|t| t.node.as_str()).collect();
            assert_eq!(nodes.len(), 2, "{spec}: Head once, Spine from the base: {nodes:?}");
            let head = laid.tracks.iter().find(|t| t.node.eq_ignore_ascii_case("bip01 head")).unwrap();
            let spine = laid.tracks.iter().find(|t| t.node == "Bip01 Spine1").unwrap();
            // Head is the creature's own window (5-6 for Hit, 0-2 for Idle), Spine the base's (10-11, 0-1).
            let (own_w, base_w) = if spec == "Hit" { ((5.0, 6.0), (10.0, 11.0)) } else { ((0.0, 2.0), (0.0, 1.0)) };
            let span = |t: &KfTrack| (t.data.rot.first().map(|k| k.0).unwrap(), t.data.rot.last().map(|k| k.0).unwrap());
            let o = band_start(k);
            assert_eq!(span(head), (o, o + own_w.1 - own_w.0), "{spec}");
            assert_eq!(span(spine), (o, o + base_w.1 - base_w.0), "{spec}");
        }
        // The old layout (no fills) leaves Spine out.
        let w = windows_over(&kfs, &parse_spec("Hit").unwrap());
        assert_eq!(layout_over(&kfs, &w).unwrap().tracks.len(), 1);
        // A creature that is the only source has nothing to fill from.
        let (one, _) = layered_over(&[&own], &parse_spec("Hit").unwrap()).unwrap();
        assert_eq!(one.tracks.len(), 1);
    }

    /// The page's library of a group (`group_tracks`): every node of the whole body from 0, the root's travel off, the
    /// fills as a whole-body play has them; none for a group no source has.
    #[test]
    fn a_group_s_tracks_start_at_zero() {
        let mut base = kf();
        base.text_keys = vec![(0.0, "Idle: Start".into()), (1.0, "Idle: Stop".into()), (10.0, "Hit: Start".into()), (11.5, "Hit: Stop".into())];
        base.tracks = vec![track("Bip01 Spine1", &[0.0, 1.0, 10.0, 11.5]), track("Bip01 L Thigh", &[0.0, 1.0, 10.0, 11.5])];
        let mut own = kf();
        own.text_keys = vec![(0.0, "Idle: Start".into()), (2.0, "Idle: Stop".into()), (5.0, "Hit: Start".into()), (6.0, "Hit: Stop".into())];
        own.tracks = vec![track("bip01 head", &[0.0, 2.0, 5.0, 6.0])];
        let (len, tracks) = group_tracks(&[&base, &own], "hit").unwrap();
        assert_eq!(len, 1.0, "the creature's own Hit, the last source that has it");
        let span = |n: &str| tracks.iter().find(|t| t.node.eq_ignore_ascii_case(n)).map(|t| (t.data.rot.first().unwrap().0, t.data.rot.last().unwrap().0));
        assert_eq!(span("bip01 head"), Some((0.0, 1.0)));
        assert_eq!(span("Bip01 Spine1"), Some((0.0, 1.5)), "filled from the base's Hit, from 0 too");
        assert_eq!(span("Bip01 L Thigh"), Some((0.0, 1.5)), "a bone the creature does not key: the base's, in every bone group");
        assert!(group_tracks(&[&base], "NoSuchGroup").is_none() && group_tracks(&[&base], "").is_none());
        // Its own keys, from 0: the creature's Hit (5 to 6), not the base's.
        assert_eq!(group_keys(&[&base, &own], "Hit"), vec![(0.0, "start".to_string()), (1.0, "stop".to_string())]);
        let mut w = kf();
        w.text_keys.push((20.0, "WeaponOneHand: Start\r\nWeaponOneHand: Equip Start".into()));
        w.text_keys.push((20.5, "WeaponOneHand: Equip Attach".into()));
        w.text_keys.push((22.0, "WeaponOneHand: Chop Hit\r\nIdle: Something".into()));
        w.text_keys.push((24.0, "WeaponOneHand: Stop".into()));
        assert_eq!(group_keys(&[&w], "weaponOneHand").iter().map(|k| (k.0, k.1.as_str())).collect::<Vec<_>>(), vec![(0.0, "start"), (0.0, "equip start"), (0.5, "equip attach"), (2.0, "chop hit"), (4.0, "stop")]);
        // The walk: Bip01's travel is taken off, as in a play.
        let mut root = track("Bip01", &[]);
        root.data.trans = vec![(10.0, [0.0, 0.0, 0.0]), (11.0, [0.0, 100.0, 5.0]), (12.0, [0.0, 200.0, 0.0])];
        let mut k = kf();
        k.text_keys.push((10.0, "WalkForward: Start".into()));
        k.text_keys.push((12.0, "WalkForward: Stop".into()));
        k.tracks.push(root);
        let (len, walk) = group_tracks(&[&k], "WalkForward").unwrap();
        assert_eq!(len, 2.0);
        let bip = walk.iter().find(|t| t.node == "Bip01").unwrap();
        assert!(bip.data.trans.iter().all(|(_, v)| v[1] == 0.0) && bip.data.trans.first().unwrap().0 >= -1e-3, "{:?}", bip.data.trans);
    }

    #[test]
    fn sound_keys_are_read_as_the_game_reads_them() {
        assert_eq!(parse_sound_key("Sound: Swish"), Some(SoundKey::Sound { id: "Swish".into(), volume: 1.0, pitch: 1.0 }));
        assert_eq!(parse_sound_key(" sound:  Swish, 0.5, 1.25 "), Some(SoundKey::Sound { id: "Swish".into(), volume: 0.5, pitch: 1.25 }));
        assert_eq!(parse_sound_key("Sound: Swish 0.5"), Some(SoundKey::Sound { id: "Swish".into(), volume: 0.5, pitch: 1.0 }), "a space separates too");
        assert_eq!(parse_sound_key("Sound: Swish, loud"), Some(SoundKey::Sound { id: "Swish".into(), volume: 1.0, pitch: 1.0 }), "a number that is none counts 1");
        assert_eq!(parse_sound_key("Sound:"), None);
        for (i, n) in SOUND_GEN_NAMES.iter().enumerate() {
            assert_eq!(parse_sound_key(&format!("SoundGen: {n}")), Some(SoundKey::Gen(i as u8)), "{n}");
        }
        assert_eq!(parse_sound_key("soundgen: swimright"), Some(SoundKey::Gen(3)));
        assert_eq!(parse_sound_key("SoundGen: Fart"), None, "a name the game does not know is dropped");
        assert_eq!(parse_sound_key("WalkForward: Start"), None);
        assert_eq!(parse_sound_key("SoundGenX: Left"), None);
    }

    #[test]
    fn a_group_s_sound_keys_come_in_firing_order_from_its_start() {
        let mut k = kf();
        k.text_keys = vec![
            (10.0, "Walk: Start".into()),
            (10.0, "SoundGen: Left".into()),
            (10.5, "Sound: Clank, 0.5".into()),
            (10.25, "SoundGen: Right\r\nSomething: Else".into()),
            (11.0, "Walk: Stop".into()),
            (12.0, "SoundGen: Land".into()),
            (13.0, "Run: Start".into()),
            (13.5, "SoundGen: Left".into()),
            (14.0, "Run: Stop".into()),
        ];
        let w = sound_keys(&k, "Walk");
        assert_eq!(w.iter().map(|(t, _)| *t).collect::<Vec<_>>(), vec![0.0, 0.25, 0.5]);
        assert_eq!(w[0].1, SoundKey::Gen(0));
        assert_eq!(w[1].1, SoundKey::Gen(1));
        assert_eq!(w[2].1, SoundKey::Sound { id: "Clank".into(), volume: 0.5, pitch: 1.0 });
        assert_eq!(sound_keys(&k, "run"), vec![(0.5, SoundKey::Gen(0))], "the group's name in any case; keys outside its window are not its");
        assert!(sound_keys(&k, "Nope").is_empty());
        // A loop's window: the keys of the loop, from its start.
        k.text_keys.extend([(20.0, "L: Start".into()), (20.5, "L: Loop Start".into()), (20.75, "SoundGen: Right".into()), (21.5, "L: Loop Stop".into()), (22.0, "L: Stop".into())]);
        assert_eq!(sound_keys(&k, "L"), vec![(0.25, SoundKey::Gen(1))]);
        // Later source wins, as for the windows.
        let mut base = kf();
        base.text_keys = vec![(0.0, "Walk: Start".into()), (0.5, "SoundGen: Left".into()), (1.0, "Walk: Stop".into())];
        assert_eq!(sound_keys_over(&[&base, &k], "Walk").len(), 3);
        assert_eq!(sound_keys_over(&[&k, &base], "Walk"), vec![(0.5, SoundKey::Gen(0))]);
        assert_eq!(sound_keys_over(&[&base], "Run"), Vec::new());
    }

    /* The game has three slots, Lower, Upper and Special; OpenMW's four bone groups map onto them
       as the header says (cs-ghidra/archive/r28.md 1): LowerBody is Lower, Torso and RightArm together
       are Upper, LeftArm is Special. The spec's four slots keep that order. */
    #[test]
    fn the_four_bone_groups_map_onto_the_game_s_three_slots() {
        assert_eq!(BONE_GROUPS, ["LowerBody", "Torso", "LeftArm", "RightArm"]);
        let game_slots = |g: &str| match g {
            "LowerBody" => "Lower",
            "Torso" | "RightArm" => "Upper",
            "LeftArm" => "Special",
            _ => "",
        };
        assert_eq!(BONE_GROUPS.iter().map(|g| game_slots(g)).collect::<std::collections::BTreeSet<_>>().len(), 3);
        assert_eq!(game_slots("LeftArm"), "Special");
        assert_eq!(bone_group("Bip01 L Hand"), 2);
        assert_eq!(bone_group("Bip01 R Forearm"), 3);
        assert_eq!(bone_group("Weapon Bone"), 3);
    }

    /* The game's group kinds and where each gives its slot back (cs-ghidra/archive/r44_anim.md 1d). */
    #[test]
    fn group_kinds_and_their_keys_are_the_game_s() {
        assert_eq!(group_kind("Hit3"), Some(GroupKind::Once));
        assert_eq!(group_kind("SwimDeath"), Some(GroupKind::Once));
        assert_eq!(group_kind("DeathKnockOut"), Some(GroupKind::Once));
        assert_eq!(group_kind("Idle9"), Some(GroupKind::Loop));
        assert_eq!(group_kind("idleswim"), Some(GroupKind::Loop));
        assert_eq!(group_kind("WalkForward1h"), Some(GroupKind::Loop));
        assert_eq!(group_kind("Jump2w"), Some(GroupKind::Loop));
        assert_eq!(group_kind("SwimRunLeft"), Some(GroupKind::Loop));
        assert_eq!(group_kind("Torch"), Some(GroupKind::Loop));
        assert_eq!(group_kind("Attack2"), Some(GroupKind::CreatureAttack));
        assert_eq!(group_kind("Crossbow"), Some(GroupKind::Ranged));
        assert_eq!(group_kind("Shield"), Some(GroupKind::Shield));
        assert_eq!(group_kind("PickProbe"), Some(GroupKind::PickProbe));
        assert_eq!(group_kind("SpellCast"), Some(GroupKind::Spell));
        assert_eq!(group_kind("WeaponTwoWide"), Some(GroupKind::Weapon));
        assert_eq!((group_kind("Idle1"), group_kind("Hit6"), group_kind("Dance")), (None, None, None));
        // The key numbers r44 gives: kind 7's follow-throughs, kind 3's shot, kind 6's ranges.
        let w = GroupKind::Weapon.keys();
        assert_eq!((w[2], w[5], w[12], w[16], w[23], w[38]), ("equip stop", "unequip stop", "slash small follow stop", "slash large follow stop", "chop small follow stop", "thrust large follow stop"));
        assert_eq!((GroupKind::Ranged.keys()[14], GroupKind::Spell.keys()[11], GroupKind::PickProbe.keys()[7]), ("shoot follow stop", "touch stop", "stop"));
        assert!(released_at("WeaponOneHand", "Chop Medium Follow Stop") && released_at("WeaponOneHand", "equip stop"));
        assert!(!released_at("WeaponOneHand", "Chop Hit") && !released_at("WeaponOneHand", "Chop Medium Follow Start") && !released_at("SpellCast", "Target Release"));
        assert!(released_at("SpellCast", "Self Stop") && released_at("Crossbow", "Shoot Follow Stop") && released_at("Shield", "Block Stop") && released_at("Idle2", "Stop"));
        assert!(!released_at("Attack1", "Stop") && !released_at("Dance", "Stop"));
    }

    /* A weapon group keyed by its kind's own names, with no plain Start and Stop: its window is its whole span (the
       pool and the combat slice it by its keys), what a request plays is Equip Start to Equip Stop, and a key the kind
       does not have is the game's "Bad note string". */
    #[test]
    fn a_weapon_group_without_start_and_stop_is_read_by_its_kind_s_keys() {
        let mut k = kf();
        k.text_keys.extend([
            (10.0, "WeaponOneHand: Equip Start".into()),
            (10.5, "WeaponOneHand: Equip Attach".into()),
            (11.0, "WeaponOneHand: Equip Stop\r\nWeaponOneHand: Unequip Start".into()),
            (12.0, "WeaponOneHand: Unequip Stop".into()),
            (12.5, "WeaponOneHand: Chop Start".into()),
            (13.0, "WeaponOneHand: Chop Hit\r\nSound: Weapon Swish".into()),
            (14.0, "WeaponOneHand: Chop Large Follow Stop".into()),
            (14.5, "WeaponOneHand: Chop Wiggle".into()),
        ]);
        assert_eq!(k.clip("WeaponOneHand"), None);
        assert_eq!(window(&k, "WeaponOneHand"), Some((10.0, 14.0)));
        assert_eq!(play_window(&k, "weapononehand"), Some((10.0, 11.0)));
        assert_eq!(window(&k, "Idle2"), k.clip("Idle2"));
        assert_eq!(play_window(&k, "Idle2"), None);
        let g = groups(&k);
        assert!(g.iter().any(|(n, a, b)| n == "WeaponOneHand" && *a == 10.0 && *b == 11.0), "{g:?}");
        let keys = group_keys(&[&k], "WeaponOneHand");
        assert_eq!(keys.first(), Some(&(0.0, "equip start".to_string())));
        assert_eq!(keys.last(), Some(&(4.0, "chop large follow stop".to_string())));
        assert_eq!(bad_notes(&k), vec!["WeaponOneHand: Chop Wiggle".to_string()]);
        assert!(group_tracks(&[&k], "WeaponOneHand").is_some());
    }
}
