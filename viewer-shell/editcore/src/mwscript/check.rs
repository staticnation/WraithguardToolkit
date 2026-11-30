//! Checks on a Morrowind script's source as it is typed (was `wraithguard/mwscript/check.py`,
//! which stays as the fallback and the reference this is held to).
//!
//! Not the compiler (`super::compiler`): the mistakes a line-by-line reading catches, some
//! the compiler lets through - the `begin`/`end` frame and a `begin` that names another
//! script, `if`/`while` blocks out of balance, a local declared twice, `set` on a name that
//! is neither a local, a global nor `object.variable`, a statement that is no function the
//! game (or MWSE, or MW-Enhanced) knows; and what the Construction Set compiles and the game
//! gets wrong (simania.nl's "Script quirks": a single `=` in a condition, `<>`, a stray `=`
//! after `set ... to`, `<id>->GetDeadCount`, an unquoted id with a hyphen, an apostrophe or
//! a leading digit, 20 or more `elseif`s in one chain). Each finding is `(line, level, message)`, lines
//! from 1, `level` `error` or `warning`; the messages are the Python module's, word for word.

use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

use regex::Regex;

use super::data::KNOWN_NAMES;

/// Words that open a statement without being functions.
pub const KEYWORDS: [&str; 13] =
    ["begin", "end", "short", "long", "float", "if", "elseif", "else", "endif", "while", "endwhile", "set", "return"];

/// One finding: line (from 1), `error` or `warning`, the message.
pub type Finding = (usize, &'static str, String);

fn decl_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"(?i)^(short|long|float)\s+([A-Za-z_][\w]*)").expect("pattern"))
}

fn set_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r#"(?i)^set\s+("[^"]*"\.\w+|[\w.]+)\s+to\b"#).expect("pattern"))
}

fn ref_word_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r#"^\s*(?:"[^"]*"|[\w.]+)\s*->\s*([A-Za-z_]\w*)"#).expect("pattern"))
}

fn word_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^\s*([A-Za-z_]\w*)").expect("pattern"))
}

fn re(cell: &'static OnceLock<Regex>, pattern: &str) -> &'static Regex {
    cell.get_or_init(|| Regex::new(pattern).expect("pattern"))
}

static NUMBER: OnceLock<Regex> = OnceLock::new();
static LEADING_DIGIT: OnceLock<Regex> = OnceLock::new();
static HYPHENATED: OnceLock<Regex> = OnceLock::new();
static TOKEN_SPLIT: OnceLock<Regex> = OnceLock::new();
static GETDEADCOUNT: OnceLock<Regex> = OnceLock::new();
static STRAY_TO: OnceLock<Regex> = OnceLock::new();

/// The Construction Set's own checks (its compiler, read 2026-11-30), where the Editor's compiler
/// (MWEdit's) lets a line through: a script the Editor saves that the Construction Set will not compile
/// when the plugin is opened there. Warnings: the game may run it; the Construction Set will not keep it.
pub const CS_MAX_NESTING: usize = 10;
/// The longest MessageBox text the Construction Set compiles, in bytes (it refuses 512 and over).
pub const CS_MAX_MESSAGE: usize = 511;

/// A statement's arguments after its function's name: quoted strings whole, commas and spaces apart.
fn args_after<'a>(code: &'a str, name: &str) -> Vec<&'a str> {
    let low = code.to_lowercase();
    let start = match low.find("->") { Some(i) => i + 2, None => 0 };
    let Some(at) = low[start..].find(name).map(|i| start + i + name.len()) else { return Vec::new() };
    let rest = &code[at..];
    let mut out = Vec::new();
    let bytes = rest.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        let c = bytes[i];
        if c == b'"' {
            let end = rest[i + 1..].find('"').map_or(rest.len(), |j| i + 1 + j + 1);
            out.push(&rest[i..end]);
            i = end;
        } else if c == b',' || c.is_ascii_whitespace() {
            i += 1;
        } else {
            let end = rest[i..].find(|ch: char| ch == ',' || ch.is_ascii_whitespace() || ch == '"').map_or(rest.len(), |j| i + j);
            out.push(&rest[i..end]);
            i = end;
        }
    }
    out
}

/// A literal number argument (a variable is not checked).
fn literal(arg: Option<&&str>) -> Option<f64> {
    arg.and_then(|a| a.parse::<f64>().ok())
}

/// What the Construction Set's compiler refuses on this statement, if anything.
fn cs_refuses(code: &str, name: &str) -> Option<String> {
    let args = args_after(code, name);
    match name {
        "messagebox" => {
            let text = args.first().filter(|a| a.starts_with('"'))?;
            let len = text.trim_matches('"').len();
            (len > CS_MAX_MESSAGE).then(|| format!("the MessageBox text is {len} bytes: the Construction Set will not compile more than {CS_MAX_MESSAGE}"))
        }
        "playsoundvp" | "playsound3dvp" | "playloopsound3dvp" => {
            let v = literal(args.get(1))?;
            (!(0.0..=1.0).contains(&v)).then(|| format!("a volume of {v}: the Construction Set will not compile one outside 0 to 1"))
        }
        "fadein" | "fadeout" => {
            let t = literal(args.first())?;
            (!(t > 0.0 && t <= 10.0)).then(|| format!("a fade time of {t}: the Construction Set will not compile one that is not above 0 and at most 10"))
        }
        "fadeto" => {
            if let Some(a) = literal(args.first()).filter(|a| !(0.0..=100.0).contains(a)) {
                return Some(format!("a fade alpha of {a}: the Construction Set will not compile one outside 0 to 100"));
            }
            let t = literal(args.get(1))?;
            (!(t > 0.0 && t <= 10.0)).then(|| format!("a fade time of {t}: the Construction Set will not compile one that is not above 0 and at most 10"))
        }
        "placeatpc" | "placeatme" => {
            let d = literal(args.get(3))?;
            (!(0.0..=3.0).contains(&d) || d.fract() != 0.0).then(|| format!("a direction of {d}: the Construction Set takes 0, 1, 2 or 3 (front, back, left, right)"))
        }
        "modregion" => {
            let chances: Vec<f64> = args.iter().skip(1).filter_map(|a| a.parse::<f64>().ok()).collect();
            let all_literal = chances.len() + 1 == args.len() && !chances.is_empty();
            let total: f64 = chances.iter().sum();
            (all_literal && (total - 100.0).abs() > 1e-6).then(|| format!("the weather chances total {total}: the Construction Set will not compile them unless they total 100"))
        }
        _ => None,
    }
}

/// GetPos, GetAngle and their kin in an expression: the Construction Set wants an axis, x, y or z.
fn cs_axis(code: &str) -> Vec<String> {
    static AXIS: OnceLock<Regex> = OnceLock::new();
    let re = AXIS.get_or_init(|| Regex::new(r"(?i)\b(getpos|getangle|getstartingpos|getstartingangle)\b[\s,]*([A-Za-z0-9_.\x22]*)").expect("pattern"));
    re.captures_iter(&unquoted(code))
        .filter(|c| !matches!(c[2].to_ascii_lowercase().as_str(), "x" | "y" | "z"))
        .map(|c| format!("{} {}: the Construction Set wants an axis, X, Y or Z", &c[1], if c[2].is_empty() { "with no axis" } else { &c[2] }))
        .chain(cs_effect_number(code))
        .collect()
}

/// GetEffect with a number: the Construction Set takes only the effect's name (sEffect...).
fn cs_effect_number(code: &str) -> Vec<String> {
    static EFFECT: OnceLock<Regex> = OnceLock::new();
    let re = EFFECT.get_or_init(|| Regex::new(r"(?i)\bgeteffect\b[\s,]*(-?\d+)\b").expect("pattern"));
    re.captures_iter(&unquoted(code))
        .map(|c| format!("GetEffect {}: the Construction Set takes the effect's name (sEffect...), not its number", &c[1]))
        .collect()
}

/// A quoted id that is also one of this script's locals: the Construction Set reads the local first.
fn cs_local_shadows(code: &str, local: &HashMap<String, usize>) -> Vec<String> {
    static QUOTED: OnceLock<Regex> = OnceLock::new();
    let re = QUOTED.get_or_init(|| Regex::new(r#""([^"]+)""#).expect("pattern"));
    let first = code.split_whitespace().next().unwrap_or("").to_ascii_lowercase();
    if first == "messagebox" || first == "say" || first == "choice" {
        return Vec::new();
    }
    re.captures_iter(code)
        .filter(|c| local.contains_key(&c[1].to_lowercase()))
        .map(|c| format!("\"{}\" is also a local variable here: the Construction Set reads the local, not the record", &c[1]))
        .collect()
}

/// How many `elseif`s in one chain before the game may fail on a late branch.
pub const ELSEIF_CHAIN: usize = 20;

/// `code` with every quoted span (quotes included) blanked to spaces.
fn unquoted(code: &str) -> String {
    let mut quoted = false;
    code.chars()
        .map(|ch| {
            if ch == '"' {
                quoted = !quoted;
                ' '
            } else if quoted {
                ' '
            } else {
                ch
            }
        })
        .collect()
}

/// What the CS compiles and the game gets wrong, on one statement line (warnings).
fn quirks(code: &str, first: &str) -> Vec<String> {
    let mut out = Vec::new();
    let u = unquoted(code);
    let lu = u.to_lowercase();
    if matches!(first, "if" | "elseif" | "while") {
        let c: Vec<char> = u.chars().collect();
        for i in 0..c.len() {
            let before = if i > 0 { Some(c[i - 1]) } else { None };
            let after = c.get(i + 1).copied();
            if c[i] == '=' && !matches!(before, Some('=' | '!' | '<' | '>')) && after != Some('=') {
                out.push("a single '=' in a condition: the CS reads it as '==', MWEdit refuses it; write '=='".to_string());
                break;
            }
        }
    }
    if u.contains("<>") {
        out.push("'<>' is not 'not equal' (the game reads it as '<' or '>'): use '!='".to_string());
    }
    if first == "set"
        && let Some(m) = re(&STRAY_TO, r"\bto\s*=").find(&lu)
        && !lu[m.end()..].starts_with('=')
    {
        out.push("a stray '=' after 'to'".to_string());
    }
    if re(&GETDEADCOUNT, r"->\s*getdeadcount\b").is_match(&lu) {
        out.push("GetDeadCount takes the id after it ('GetDeadCount <id>'); with '<id>->' in front, the lines under it are ignored".to_string());
    }
    let mut seen: HashSet<&str> = HashSet::new();
    for tok in re(&TOKEN_SPLIT, r"->|[\s(),:]+").split(&u) {
        if tok.is_empty() || seen.contains(tok) {
            continue;
        }
        let bad = (tok.contains('\'') && tok.chars().any(char::is_alphanumeric))
            || (re(&LEADING_DIGIT, r"^\d+[A-Za-z_]").is_match(tok) && !re(&NUMBER, r"^\d+(\.\d*)?([eE][+-]?\d+)?$").is_match(tok))
            || (!matches!(first, "set" | "if" | "elseif" | "while") && re(&HYPHENATED, r"^[A-Za-z_]\w*-[A-Za-z_][\w-]*$").is_match(tok));
        if bad {
            seen.insert(tok);
            out.push(format!("{tok} needs quotes: an id with a hyphen, an apostrophe or a leading digit is misread without them"));
        }
    }
    out
}

fn known() -> &'static HashSet<String> {
    static SET: OnceLock<HashSet<String>> = OnceLock::new();
    SET.get_or_init(|| KNOWN_NAMES.iter().map(|n| String::from_utf8_lossy(n).into_owned()).collect())
}

/// A line without its comment (`;` outside quotes), trimmed.
fn code_of(line: &str) -> &str {
    let mut quoted = false;
    for (i, ch) in line.char_indices() {
        if ch == '"' {
            quoted = !quoted;
        } else if ch == ';' && !quoted {
            return line[..i].trim();
        }
    }
    line.trim()
}

/// Python's `str.splitlines()` count, for "the last line".
fn line_count(text: &str) -> usize {
    let mut n = 0;
    let mut chars = text.chars().peekable();
    let mut open = false;
    while let Some(c) = chars.next() {
        open = true;
        match c {
            '\r' => {
                if chars.peek() == Some(&'\n') {
                    chars.next();
                }
                n += 1;
                open = false;
            }
            '\n' | '\x0b' | '\x0c' | '\x1c' | '\x1d' | '\x1e' | '\u{85}' | '\u{2028}' | '\u{2029}' => {
                n += 1;
                open = false;
            }
            _ => {}
        }
    }
    n + usize::from(open)
}

/// Whether a script has an `end` line (comments aside).
pub fn found_end(text: &str) -> bool {
    text.lines().any(|raw| {
        let low = code_of(raw).to_lowercase();
        let words: Vec<&str> = low.split_whitespace().collect();
        words.first() == Some(&"end") && words.len() <= 2
    })
}

/// Checks a script's source: `script_id` is the record's id (`begin` should name it),
/// `globals` the load order's global variables (`set` may name one).
pub fn check_script(text: &str, script_id: &str, globals: &[String]) -> Vec<Finding> {
    let mut found: Vec<Finding> = Vec::new();
    let known_globals: HashSet<String> = globals.iter().map(|g| g.to_lowercase()).collect();
    let mut local: HashMap<String, usize> = HashMap::new();
    // (block, line, seen else, elseifs)
    let mut stack: Vec<(&'static str, usize, bool, usize)> = Vec::new();
    let (mut began, mut ended) = (false, false);
    let normal = text.replace("\r\n", "\n");
    for (i, raw) in normal.split('\n').enumerate() {
        let n = i + 1;
        let code = code_of(raw);
        if code.is_empty() {
            continue;
        }
        let low = code.to_lowercase();
        let words: Vec<&str> = low.split_whitespace().collect();
        let first = words.first().map_or("", |w| w.trim_end_matches(','));
        if ended {
            found.push((n, "warning", "text after 'end' is never run".into()));
            ended = false;
        }
        if !began {
            if first != "begin" {
                found.push((n, "error", "a script starts with 'begin <name>'".into()));
            } else {
                let name = code.split_whitespace().nth(1).unwrap_or("");
                if name.is_empty() {
                    found.push((n, "error", "'begin' needs the script's name".into()));
                } else if !script_id.is_empty() && name.trim_matches('"').to_lowercase() != script_id.to_lowercase() {
                    found.push((n, "warning", format!("'begin {name}' does not name this script ({script_id})")));
                }
            }
            began = true;
            continue;
        }
        if first == "begin" {
            found.push((n, "error", "a second 'begin'".into()));
            continue;
        }
        if first == "end" && words.len() <= 2 && !low.contains("->") {
            for (block, at, _, _) in stack.drain(..) {
                found.push((at, "error", format!("'{block}' is never closed")));
            }
            ended = true;
            continue;
        }
        if let Some(d) = decl_re().captures(code) {
            let var = d[2].to_lowercase();
            if let Some(&first_at) = local.get(&var) {
                found.push((n, "warning", format!("{} is declared again (first on line {first_at})", &d[2])));
            } else {
                local.insert(var, n);
            }
            continue;
        }
        for message in quirks(code, first) {
            found.push((n, "warning", message));
        }
        for message in cs_axis(code) {
            found.push((n, "warning", message));
        }
        for message in cs_local_shadows(code, &local) {
            found.push((n, "warning", message));
        }
        match first {
            "if" | "while" => {
                let kind = if first == "if" { "if" } else { "while" };
                // The Construction Set refuses a tenth level of either (its "Max nesting of 10").
                if stack.iter().filter(|b| b.0 == kind).count() + 1 >= CS_MAX_NESTING {
                    found.push((n, "warning", format!("'{kind}' {CS_MAX_NESTING} deep: the Construction Set will not compile more than {} nested", CS_MAX_NESTING - 1)));
                }
                stack.push((kind, n, false, 0));
                continue;
            }
            "elseif" | "else" => {
                match stack.last_mut() {
                    Some(top) if top.0 == "if" => {
                        if top.2 {
                            found.push((n, "error", format!("'{first}' after 'else'")));
                        } else if first == "else" {
                            top.2 = true;
                        } else {
                            top.3 += 1;
                            if top.3 == ELSEIF_CHAIN {
                                found.push((n, "warning", format!("{ELSEIF_CHAIN} 'elseif's in one chain: the game can fail on a late branch (RightEval/LeftEval); split it")));
                            }
                        }
                    }
                    _ => found.push((n, "error", format!("'{first}' without an 'if'"))),
                }
                continue;
            }
            "endif" | "endwhile" => {
                let want = if first == "endif" { "if" } else { "while" };
                if stack.last().is_some_and(|top| top.0 == want) {
                    stack.pop();
                } else {
                    found.push((n, "error", format!("'{first}' without a '{want}'")));
                }
                continue;
            }
            "set" => {
                match set_re().captures(code) {
                    None => found.push((n, "error", "'set' is 'set <variable> to <value>'".into())),
                    Some(m) => {
                        let var = m[1].to_lowercase();
                        if !var.contains('.') && !local.contains_key(&var) && !known_globals.contains(&var) {
                            found.push((n, "warning", format!("{} is not a local variable or a global", &m[1])));
                        }
                    }
                }
                continue;
            }
            "return" => continue,
            _ => {}
        }
        let name = ref_word_re()
            .captures(code)
            .or_else(|| word_re().captures(code))
            .map(|c| c[1].to_lowercase())
            .unwrap_or_default();
        if !name.is_empty() && !known().contains(&name) && !KEYWORDS.contains(&name.as_str()) && !local.contains_key(&name) {
            found.push((n, "warning", format!("{name} is not a function the game knows")));
        }
        if let Some(message) = cs_refuses(code, &name) {
            found.push((n, "warning", message));
        }
    }
    if !began {
        found.push((1, "error", "the script is empty".into()));
    } else if !ended && !found_end(text) {
        for (block, at, _, _) in stack.drain(..) {
            found.push((at, "error", format!("'{block}' is never closed")));
        }
        found.push((line_count(text).max(1), "error", "the script has no 'end'".into()));
    }
    found.sort_by_key(|f| f.0);
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    fn msgs(text: &str) -> Vec<(usize, String, String)> {
        check_script(text, "", &[]).into_iter().map(|(n, l, m)| (n, l.to_string(), m)).collect()
    }

    #[test]
    fn what_the_construction_set_refuses() {
        let w = |body: &str| -> Vec<String> {
            msgs(&format!("begin x\nshort a\n{body}\nend")).into_iter().filter(|f| f.2.contains("Construction Set")).map(|f| f.2).collect()
        };
        // Nesting: nine of each is fine, a tenth is not; ifs and whiles are counted apart.
        let nest = |kind: &str, end: &str, n: usize| format!("{}{}", format!("{kind} ( a == 0 )\n").repeat(n), format!("{end}\n").repeat(n));
        assert!(w(&nest("if", "endif", 9)).is_empty());
        assert_eq!(w(&nest("if", "endif", 10)), vec!["'if' 10 deep: the Construction Set will not compile more than 9 nested".to_string()]);
        assert!(w(&format!("{}{}", nest("if", "endif", 9).replace("endif\n", ""), "while ( a == 0 )\nendwhile\n".to_string() + &"endif\n".repeat(9))).is_empty());
        assert_eq!(w(&nest("while", "endwhile", 10)).len(), 1);
        // MessageBox text: 511 bytes compile, 512 do not.
        assert!(w(&format!("MessageBox \"{}\"", "x".repeat(511))).is_empty());
        assert_eq!(w(&format!("MessageBox \"{}\" \"OK\"", "x".repeat(512))).len(), 1);
        // Volume, fades, weather; variables are not checked.
        assert!(w("PlaySoundVP \"Door\", 1.0, 1.5").is_empty());
        assert_eq!(w("PlaySound3DVP \"Door\" 1.5 1.0").len(), 1);
        assert_eq!(w("player->PlayLoopSound3DVP, \"Door\", -0.5, 1").len(), 1);
        assert!(w("PlaySoundVP \"Door\" a 1").is_empty());
        assert!(w("FadeOut 2").is_empty() && w("FadeIn 10").is_empty());
        assert_eq!(w("FadeOut 0").len(), 1);
        assert_eq!(w("FadeIn 11").len(), 1);
        assert!(w("FadeTo 50 2").is_empty());
        assert_eq!(w("FadeTo 150 2"), vec!["a fade alpha of 150: the Construction Set will not compile one outside 0 to 100".to_string()]);
        assert_eq!(w("FadeTo 50 20").len(), 1);
        assert!(w("ModRegion \"Bitter Coast Region\" 10 10 10 10 10 10 10 10 10 10").is_empty());
        assert_eq!(w("ModRegion, \"Bitter Coast Region\", 10, 10, 10, 10, 10, 10, 10, 10, 10, 20").len(), 1);
        assert!(w("ModRegion \"Bitter Coast Region\" a 10 10 10 10 10 10 10 10 10").is_empty());
        assert!(w("PlaceAtPC \"gold_001\" 1 128 0").is_empty());
        assert_eq!(w("PlaceAtPC \"gold_001\" 1 128 4").len(), 1);
        assert!(w("if ( GetEffect sEffectWaterWalking == 1 )\nendif").is_empty());
        assert_eq!(w("if ( GetEffect 27 == 1 )\nendif").len(), 1);
        assert!(w("if ( GetPos z > 10 )\nendif").is_empty());
        assert_eq!(w("if ( GetPos w > 10 )\nendif").len(), 1);
        assert_eq!(w("set a to GetAngle").len(), 1);
        let shadow = msgs("begin x\nshort drink\nif ( GetSoundPlaying \"Drink\" == 1 )\nendif\nMessageBox \"drink\"\nend");
        assert_eq!(shadow.iter().filter(|f| f.2.contains("is also a local variable")).count(), 1, "{shadow:?}");
    }

    #[test]
    fn the_python_modules_findings() {
        let m = msgs("begin x\nshort a\nlong A\nset b to 1\nset a 2\nFlyToTheMoon\nend");
        assert!(m.contains(&(3, "warning".into(), "A is declared again (first on line 2)".into())));
        assert!(m.contains(&(4, "warning".into(), "b is not a local variable or a global".into())));
        assert!(m.contains(&(5, "error".into(), "'set' is 'set <variable> to <value>'".into())));
        assert!(m.contains(&(6, "warning".into(), "flytothemoon is not a function the game knows".into())));
        assert!(!msgs("begin x\nshort a\nset a to 1\nend").iter().any(|f| f.0 == 4));
    }

    #[test]
    fn blocks_and_the_frame() {
        let m = msgs("begin x\nif ( 1 )\nelse\nelse\nwhile ( 1 )\nend");
        assert!(m.contains(&(4, "error".into(), "'else' after 'else'".into())));
        assert!(m.contains(&(2, "error".into(), "'if' is never closed".into())));
        assert!(m.contains(&(5, "error".into(), "'while' is never closed".into())));
        let bare = msgs("set a to 1");
        assert_eq!(bare.len(), 2);
        assert_eq!(bare[0].2, "a script starts with 'begin <name>'");
        assert_eq!(bare[1].2, "the script has no 'end'");
        assert!(check_script("begin x\nplayer->AddItem gold_001 1\nend", "y", &[]).iter().any(|f| f.2.contains("does not name this script (y)")));
    }

    /// The Python module's `test_what_the_cs_compiles_and_the_game_gets_wrong`, word for word.
    #[test]
    fn what_the_cs_compiles_and_the_game_gets_wrong() {
        let text = "begin x\nshort a\nif ( a = 1 )\n    set a to = ( a + 1 )\nelseif ( a <> 2 )\n    yakov->GetDeadCount\n    PositionCell 0 0 0 0 Ald-ruhn\n    AddTopic S'Bakha\n    Player->AddItem 1gr_comp2_wb 1\nendif\nif ( a == 1 )\n    set a to a-1\n    set a to 1.5e3\n    AddItem \"Zurgim_gro-Burug\" 2\nendif\nend\n";
        let m = msgs(text);
        assert!(m.contains(&(3, "warning".into(), "a single '=' in a condition: the CS reads it as '==', MWEdit refuses it; write '=='".into())));
        assert!(m.contains(&(4, "warning".into(), "a stray '=' after 'to'".into())));
        assert!(m.contains(&(5, "warning".into(), "'<>' is not 'not equal' (the game reads it as '<' or '>'): use '!='".into())));
        assert!(m.iter().any(|f| f.0 == 6 && f.2.starts_with("GetDeadCount takes the id after it")));
        let tail = "needs quotes: an id with a hyphen, an apostrophe or a leading digit is misread without them";
        assert!(m.contains(&(7, "warning".into(), format!("Ald-ruhn {tail}"))));
        assert!(m.contains(&(8, "warning".into(), format!("S'Bakha {tail}"))));
        assert!(m.contains(&(9, "warning".into(), format!("1gr_comp2_wb {tail}"))));
        assert!(!m.iter().any(|f| f.0 >= 11), "{m:?}");
        let body: String = (1..=20).map(|i| format!("elseif ( a == {i} )\n")).collect();
        let chain: Vec<_> = msgs(&format!("begin x\nshort a\nif ( a == 0 )\n{body}endif\nend")).into_iter().filter(|f| f.2.contains("'elseif's in one chain")).collect();
        assert_eq!(chain, vec![(23, "warning".to_string(), "20 'elseif's in one chain: the game can fail on a late branch (RightEval/LeftEval); split it".to_string())]);
    }
}
