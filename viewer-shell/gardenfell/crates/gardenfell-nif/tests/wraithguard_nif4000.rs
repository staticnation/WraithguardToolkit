//! Wraithguard (0028): NIF 4.0.0.0 and 4.0.0.1, which Morrowind.exe loads (its accepted range
//! is 3.3.0.4 through 4.0.0.2, r6.md), read as 4.0.0.2 does. The fixtures are a 4.0.0.2 mesh
//! with its header line and version word changed, which is all that differs for the block
//! types Morrowind has: the crate has no version conditional in any block.

use gardenfell_nif::netimmerse::stream::Stream;
use gardenfell_nif::nif;

fn f32s(v: &[f32]) -> Vec<u8> {
    v.iter().flat_map(|x| x.to_le_bytes()).collect()
}
fn strb(s: &str) -> Vec<u8> {
    let mut o = (s.len() as u32).to_le_bytes().to_vec();
    o.extend_from_slice(s.as_bytes());
    o
}
const IDENT3: [f32; 9] = [1., 0., 0., 0., 1., 0., 0., 0., 1.];

fn av(name: &str, flags: u16, trans: [f32; 3], rot: &[f32; 9], scale: f32, props: &[i32]) -> Vec<u8> {
    let mut o = strb(name);
    o.extend_from_slice(&(-1i32).to_le_bytes()); // extra data
    o.extend_from_slice(&(-1i32).to_le_bytes()); // controller
    o.extend_from_slice(&flags.to_le_bytes());
    o.extend_from_slice(&f32s(&trans));
    o.extend_from_slice(&f32s(rot));
    o.extend_from_slice(&scale.to_le_bytes());
    o.extend_from_slice(&f32s(&[0.0, 0.0, 0.0])); // velocity
    o.extend_from_slice(&(props.len() as u32).to_le_bytes());
    for p in props {
        o.extend_from_slice(&p.to_le_bytes());
    }
    o.extend_from_slice(&0u32.to_le_bytes()); // has bounding volume
    o
}

fn node(ty: &str, name: &str, kids: &[i32]) -> Vec<u8> {
    let mut o = strb(ty);
    o.extend_from_slice(&av(name, 0x000e, [0.0; 3], &IDENT3, 1.0, &[]));
    o.extend_from_slice(&(kids.len() as u32).to_le_bytes());
    for k in kids {
        o.extend_from_slice(&k.to_le_bytes());
    }
    o.extend_from_slice(&0u32.to_le_bytes()); // effects
    o
}

/// A geometry node of either kind — the only difference between the two is the name.
fn shape_of(ty: &str, name: &str, data: i32) -> Vec<u8> {
    let mut o = strb(ty);
    o.extend_from_slice(&av(name, 0x000e, [0.0; 3], &IDENT3, 1.0, &[]));
    o.extend_from_slice(&data.to_le_bytes());
    o.extend_from_slice(&(-1i32).to_le_bytes()); // skin
    o
}

/// The part of a `NiTriBasedGeomData` both kinds share, so the two fixtures below can
/// only differ where the format does.
fn geom_head(verts: &[[f32; 3]]) -> Vec<u8> {
    let mut o = Vec::new();
    o.extend_from_slice(&(verts.len() as u16).to_le_bytes());
    o.extend_from_slice(&1u32.to_le_bytes()); // has vertices
    for v in verts {
        o.extend_from_slice(&f32s(v));
    }
    o.extend_from_slice(&0u32.to_le_bytes()); // no normals
    o.extend_from_slice(&f32s(&[0.0, 0.0, 0.0, 4000.0])); // bounding sphere
    o.extend_from_slice(&0u32.to_le_bytes()); // no vertex colours
    o.extend_from_slice(&0u16.to_le_bytes()); // no UV sets
    o.extend_from_slice(&0u32.to_le_bytes());
    o
}

fn shape_data(verts: &[[f32; 3]], tris: &[[u16; 3]]) -> Vec<u8> {
    let mut o = strb("NiTriShapeData");
    o.extend_from_slice(&geom_head(verts));
    o.extend_from_slice(&(tris.len() as u16).to_le_bytes());
    o.extend_from_slice(&((tris.len() * 3) as u32).to_le_bytes());
    for t in tris {
        for i in t {
            o.extend_from_slice(&i.to_le_bytes());
        }
    }
    o.extend_from_slice(&0u16.to_le_bytes()); // match groups
    o
}


fn mesh(text: &str, version: u32) -> Vec<u8> {
    let (v, t) = (vec![[0., 0., 0.], [10., 0., 0.], [0., 10., 0.]], vec![[0u16, 1, 2]]);
    let records = [
        node("NiNode", "Root", &[1]),
        node("RootCollisionNode", "collision", &[2]),
        shape_of("NiTriShape", "Tri Hull", 3),
        shape_data(&v, &t),
    ];
    let mut o = format!("NetImmerse File Format, Version {text}\n").into_bytes();
    o.extend_from_slice(&version.to_le_bytes());
    o.extend_from_slice(&(records.len() as u32).to_le_bytes());
    for r in &records {
        o.extend_from_slice(r);
    }
    o.extend_from_slice(&1u32.to_le_bytes());
    o.extend_from_slice(&0i32.to_le_bytes());
    o
}

#[test]
fn a_4_0_0_0_mesh_reads_the_way_a_4_0_0_2_one_does() {
    let two = nif::parse(&mesh("4.0.0.2", 0x0400_0002)).expect("4.0.0.2 parses");
    for (text, version) in [("4.0.0.0", 0x0400_0000u32), ("4.0.0.1", 0x0400_0001)] {
        let b = mesh(text, version);
        let g = nif::parse(&b).unwrap_or_else(|| panic!("{text} parses"));
        assert_eq!(g.tris, two.tris, "{text}: same triangles");
        assert_eq!(g.aabb_max, two.aabb_max, "{text}: same box");
        let s = Stream::parse(&b).expect("the model reads it");
        assert_eq!(s.version, version);
        assert_eq!(s.write().unwrap(), b, "written back as it came");
    }
}

#[test]
fn versions_outside_the_4_0_0_x_range_are_still_refused() {
    for (text, version) in [("3.3.0.13", 0x0303_000du32), ("4.0.0.3", 0x0400_0003), ("4.1.0.12", 0x0401_000c)] {
        let b = mesh(text, version);
        assert!(nif::parse(&b).is_none(), "{text}");
        assert!(Stream::parse(&b).is_err(), "{text}");
    }
    // The header line naming another version than the word is refused as it was (18gf).
    assert!(nif::parse(&mesh("4.0.0.3", 0x0400_0000)).is_none());
}
