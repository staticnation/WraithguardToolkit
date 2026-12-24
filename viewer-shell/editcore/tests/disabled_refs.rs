//! References with `ZNAM` (`cs-ghidra/archive/r41_cs.md` 2, corrected): a save's disabled flag, one byte,
//! 0, after the reference's `TNAM` and before its `DATA` or `DELE`. The Construction Set has no
//! control that sets it, but a plugin can carry one, and both the CS and the game read the
//! subrecord's presence as "starts disabled". Our tes3 fork reads it into the reference's
//! `disabled` (`true`) and writes it back there; before that, a strict read refused the cell, and
//! with it the plugin. The Editor and the MCP cannot set it (`places::REF_FIELDS`); the raw
//! record round trip below can, as any record's JSON can.

use editcore::plugin;

fn sub(tag: &[u8; 4], data: &[u8]) -> Vec<u8> {
    [&tag[..], &u32::try_from(data.len()).unwrap().to_le_bytes(), data].concat()
}

fn rec(tag: &[u8; 4], body: &[u8]) -> Vec<u8> {
    [&tag[..], &u32::try_from(body.len()).unwrap().to_le_bytes(), &[0; 8], body].concat()
}

fn data(x: f32) -> Vec<u8> {
    [x, 0.0, 0.0, 0.0, 0.0, 0.0].iter().flat_map(|v| v.to_le_bytes()).collect()
}

/// A reference block: FRMR, NAME, [ZNAM], DATA.
fn reference(index: u32, id: &str, disabled: bool) -> Vec<u8> {
    let mut b = sub(b"FRMR", &index.to_le_bytes());
    b.extend(sub(b"NAME", format!("{id}\0").as_bytes()));
    if disabled {
        b.extend(sub(b"ZNAM", &[0]));
    }
    b.extend(sub(b"DATA", &data(index as f32)));
    b
}

/// An interior `Hall` with three references, the second with `ZNAM`.
fn hall(disabled: bool) -> Vec<u8> {
    let mut body = sub(b"NAME", b"Hall\0");
    body.extend(sub(b"DATA", &[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    body.extend(sub(b"WHGT", &0f32.to_le_bytes()));
    body.extend(sub(b"AMBI", &[0; 16]));
    body.extend(reference(1, "chair", false));
    body.extend(reference(2, "ghost", disabled));
    body.extend(reference(3, "table", false));
    rec(b"CELL", &body)
}

fn tags(record: &[u8]) -> Vec<String> {
    let mut out = Vec::new();
    let mut at = 16;
    while at + 8 <= record.len() {
        let n = u32::from_le_bytes(record[at + 4..at + 8].try_into().unwrap()) as usize;
        out.push(String::from_utf8_lossy(&record[at..at + 4]).to_string());
        at += 8 + n;
    }
    out
}

/// The cell's subrecords from the given reference's FRMR to its DATA.
fn run_of(record: &[u8], id: &str) -> Vec<String> {
    let t = tags(record);
    let names: Vec<usize> = t.iter().enumerate().filter(|(_, x)| *x == "FRMR").map(|(i, _)| i).collect();
    let mut at = 16;
    let mut spans = Vec::new();
    while at + 8 <= record.len() {
        let n = u32::from_le_bytes(record[at + 4..at + 8].try_into().unwrap()) as usize;
        spans.push(&record[at + 8..at + 8 + n]);
        at += 8 + n;
    }
    for &f in &names {
        if spans[f + 1].starts_with(id.as_bytes()) {
            let end = (f..t.len()).find(|&k| t[k] == "DATA" || t[k] == "DELE").unwrap();
            return t[f..=end].to_vec();
        }
    }
    panic!("no reference {id}");
}

fn refs(v: &serde_json::Value) -> Vec<(String, bool)> {
    v["references"]
        .as_array()
        .unwrap()
        .iter()
        .map(|r| (r["id"].as_str().unwrap().to_string(), r["disabled"] == true))
        .collect()
}

#[test]
fn a_reference_with_znam_reads_writes_back_and_survives_an_edit() {
    // Strict reading (the default) no longer refuses the cell, or the plugin.
    assert!(!plugin::lenient());
    let bytes = hall(true);
    let json = plugin::records_json(&bytes, None).unwrap();
    let v: Vec<serde_json::Value> = serde_json::from_str(&json).unwrap();
    assert_eq!(refs(&v[0]), [("chair".into(), false), ("ghost".into(), true), ("table".into(), false)], "{json}");
    assert!(plugin::read(&bytes).is_ok(), "the whole-plugin loader takes it too");
    assert_eq!(refs(&plugin::record_value(&bytes).unwrap()), refs(&v[0]));
    assert_eq!(refs(&plugin::values(&bytes, None, false).unwrap()[0]), refs(&v[0]));

    // Written back: the ZNAM is on the ghost, after its NAME and before its DATA, one byte.
    let out = plugin::records_bytes(&json).unwrap();
    assert_eq!(run_of(&out, "ghost"), ["FRMR", "NAME", "ZNAM", "DATA"]);
    assert_eq!(run_of(&out, "chair"), ["FRMR", "NAME", "DATA"]);
    assert_eq!(tags(&out).iter().filter(|t| *t == "ZNAM").count(), 1);
    assert_eq!(out, bytes, "the CS's own layout comes back byte for byte");

    // An edit that writes only the ghost (a patch's cell carries only what it changes) keeps it
    // disabled; one that writes only the chair gives the chair none.
    for (keep, want) in [("ghost", true), ("chair", false)] {
        let mut one = v[0].clone();
        one["references"].as_array_mut().unwrap().retain(|r| r["id"] == keep);
        one["references"][0]["translation"] = serde_json::json!([5.0, 6.0, 7.0]);
        let b = plugin::records_bytes(&serde_json::Value::Array(vec![one]).to_string()).unwrap();
        assert_eq!(tags(&b).contains(&"ZNAM".to_string()), want, "{keep}");
        let back: Vec<serde_json::Value> = serde_json::from_str(&plugin::records_json(&b, None).unwrap()).unwrap();
        assert_eq!(refs(&back[0]), [(keep.to_string(), want)]);
    }

    // Unmarked (only the record's JSON can do it), it is written with none.
    let mut clear = v[0].clone();
    clear["references"][1]["disabled"] = serde_json::Value::Bool(false);
    let b = plugin::records_bytes(&serde_json::Value::Array(vec![clear]).to_string()).unwrap();
    assert_eq!(b, hall(false));

    // A deleted reference with it: ZNAM before its DELE, as the CS writes it.
    let mut gone = v[0].clone();
    gone["references"][1]["deleted"] = serde_json::Value::Bool(true);
    let b = plugin::records_bytes(&serde_json::Value::Array(vec![gone]).to_string()).unwrap();
    assert_eq!(run_of(&b, "ghost"), ["FRMR", "NAME", "ZNAM", "DELE"]);

    // A cell with none is read and written exactly as before (no mark at all).
    let plain = plugin::records_json(&hall(false), None).unwrap();
    assert!(!plain.contains("\"disabled\""), "{plain}");
}
