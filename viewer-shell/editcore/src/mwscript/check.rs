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

/// GetPos, GetAngle and their kin. In an expression (`if`, `elseif`, `while`, `set`) the Construction Set
/// skips one or two characters after the name and then wants one letter, X, Y or Z (any case; only that
/// letter is read, so `GetPos Zoo` is axis Z). As a statement it takes the first letter of the word and
/// validates nothing: only `SetPos`/`SetAngle` with no axis at all are refused.
fn cs_axis(code: &str, first: &str, name: &str) -> Vec<String> {
    static AXIS: OnceLock<Regex> = OnceLock::new();
    let mut out = Vec::new();
    if matches!(first, "if" | "elseif" | "while" | "set") {
        let re = AXIS.get_or_init(|| Regex::new(r"(?i)\b(getpos|getangle|getstartingpos|getstartingangle)\b").expect("pattern"));
        let u = unquoted(code);
        let chars: Vec<char> = code.chars().collect();
        for m in re.find_iter(&u) {
            let at = u[..m.end()].chars().count();
            let skip = chars[at..].iter().take(2).take_while(|c| c.is_whitespace() || matches!(c, ',' | '"')).count();
            let word: String = chars[at + skip..].iter().take_while(|c| c.is_alphanumeric() || matches!(c, '_' | '.')).collect();
            if !chars.get(at + skip).is_some_and(|c| matches!(c.to_ascii_lowercase(), 'x' | 'y' | 'z')) {
                out.push(format!("{} {}: the Construction Set wants an axis, X, Y or Z", m.as_str(), if word.is_empty() { "with no axis" } else { &word }));
            }
        }
    } else if matches!(name, "setpos" | "setangle") && statement_words(code).is_empty() {
        out.push(format!("{name} with no axis: the Construction Set wants an axis, X, Y or Z"));
    }
    out.extend(cs_effect_number(code));
    out
}

/// GetEffect with a number: the Construction Set takes only the effect's name (sEffect...).
fn cs_effect_number(code: &str) -> Vec<String> {
    static EFFECT: OnceLock<Regex> = OnceLock::new();
    let re = EFFECT.get_or_init(|| Regex::new(r"(?i)\bgeteffect\b[\s,]*(-?\d+)\b").expect("pattern"));
    re.captures_iter(&unquoted(code))
        .map(|c| format!("GetEffect {}: the Construction Set takes the effect's name (sEffect...), not its number", &c[1]))
        .collect()
}

/// Where a name is a variable the Construction Set finds before anything else (its order: this script's
/// locals, a global, any other script's local; then a function, then a record id).
#[derive(Clone, Copy)]
struct Scope<'a> {
    local: &'a HashMap<String, usize>,
    globals: &'a HashSet<String>,
    others: &'a OtherLocals,
    own: &'a str,
}

impl Scope<'_> {
    /// What kind of variable `low` (lower case) is: `("local variable", None)`, `("global variable", None)`
    /// or `("local variable of script X", ...)`, in the Construction Set's order.
    fn variable(&self, low: &str) -> Option<String> {
        if self.local.contains_key(low) {
            Some("local variable here".to_string())
        } else if self.globals.contains(low) {
            Some("global variable".to_string())
        } else {
            self.others.get(low).filter(|from| from.to_lowercase() != self.own).map(|from| format!("local variable of script {from}"))
        }
    }
}

/// Functions whose next word the Construction Set does not look up as a term.
const NO_TERM_ARG: [&str; 7] = ["getpos", "getangle", "getstartingpos", "getstartingangle", "geteffect", "random", "getarmortype"];

/// In an expression (`if`, `elseif`, `while`, the right of `set`) the Construction Set resolves every word, quotes
/// stripped, as a variable first: this script's locals, a global, any other script's local; only then as a function
/// or a record id. So a word given to a function as a record id (`GetSoundPlaying "Drink"`, `GetItemCount gold_001`)
/// is read as the variable when one has that name, and a function's own name is never reached when a variable has it.
/// A statement is not affected: its word goes straight to the lookup the function wants.
fn cs_local_shadows(code: &str, first: &str, scope: Scope) -> Vec<String> {
    static TERM: OnceLock<Regex> = OnceLock::new();
    let expr = match first {
        "if" | "elseif" | "while" => &code[first.len().min(code.len())..],
        "set" => match set_re().find(code) {
            Some(m) => &code[m.end()..],
            None => return Vec::new(),
        },
        _ => return Vec::new(),
    };
    let term = re(&TERM, r#""([^"]*)"|->|[A-Za-z_]\w*(?:\.\w+)?|\d[\w.]*|."#);
    let mut out = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    let mut prev: Option<String> = None; // the function the previous term named
    for c in term.captures_iter(expr) {
        let whole = c.get(0).map_or("", |m| m.as_str());
        if whole.trim().is_empty() || whole == "," {
            continue;
        }
        let quoted = c.get(1).is_some();
        let word = c.get(1).map_or(whole, |m| m.as_str());
        let low = word.to_lowercase();
        let end = c.get(0).map_or(0, |m| m.end());
        let is_word = low.chars().next().is_some_and(|ch| ch.is_alphabetic() || ch == '_') && (quoted || low.chars().all(|ch| ch.is_alphanumeric() || ch == '_'));
        let before = prev.take();
        // `name.var`, `name->`: a reference, not a term.
        if !is_word || expr[end..].trim_start().starts_with("->") || (quoted && expr[end..].starts_with('.')) {
            continue;
        }
        if let Some(func) = before
            && !NO_TERM_ARG.contains(&func.as_str())
        {
            if let Some(kind) = scope.variable(&low)
                && seen.insert(low.clone())
            {
                out.push(format!("\"{word}\" is also a {kind}: the Construction Set reads the variable, not the record"));
            }
            continue;
        }
        if !quoted && known().contains(&low) && !KEYWORDS.contains(&low.as_str()) {
            if let Some(kind) = scope.variable(&low)
                && seen.insert(low.clone())
            {
                out.push(format!("{word} is also a {kind}: the Construction Set reads the variable, so the function {word} is never called"));
            }
            prev = Some(low);
        }
    }
    out
}

/// One argument of a statement as the Construction Set's word tokenizer reads it.
struct Word<'a> {
    text: &'a str,
    quoted: bool,
    /// The `,digits` that follow the word with nothing between (a comma ends a number).
    glued: Option<&'a str>,
}

/// A statement's arguments after its function's name, split as the Construction Set does: spaces, tabs and commas
/// between words, a word is letters, digits and `. - _`, a quoted word runs to its closing quote, any other character
/// is a word of its own. (Only the first `->` is a reference prefix.)
fn statement_words(code: &str) -> Vec<Word<'_>> {
    let body = code.find("->").map_or(code, |i| &code[i + 2..]).trim_start();
    let mut rest = body.trim_start_matches(|c: char| c.is_alphanumeric() || matches!(c, '.' | '-' | '_'));
    let mut out = Vec::new();
    loop {
        rest = rest.trim_start_matches([' ', '\t', ',']);
        let Some(c) = rest.chars().next() else { break };
        let len = if c == '"' {
            let close = rest[1..].find('"').map_or(rest.len(), |j| j + 2);
            close + rest[close..].find(|ch: char| !(ch.is_alphanumeric() || matches!(ch, '.' | '_'))).map_or(rest.len() - close, |j| if rest[close..].starts_with('.') { j } else { 0 })
        } else if c.is_alphanumeric() || matches!(c, '.' | '-' | '_') {
            rest.find(|ch: char| !(ch.is_alphanumeric() || matches!(ch, '.' | '-' | '_'))).unwrap_or(rest.len())
        } else {
            c.len_utf8()
        };
        let (text, tail) = rest.split_at(len);
        let glued = tail.strip_prefix(',').filter(|t| t.starts_with(|ch: char| ch.is_ascii_digit())).map(|t| {
            let n = t.find(|ch: char| !ch.is_ascii_digit()).unwrap_or(t.len());
            &tail[..n + 1]
        });
        out.push(Word { text, quoted: c == '"', glued });
        rest = tail;
    }
    out
}

/// The slots the Construction Set reads as numbers (`cs_slots`, from the signatures it was read from): `val` slots take
/// a literal or a local of this script and refuse anything else; the pure number slots read a variable's name as 0.
/// Statement form only. A comma glued to a number ends it: the digits after it become the next argument.
fn cs_slots(code: &str, name: &str, scope: Scope) -> Vec<String> {
    let Some(pattern) = super::cs_slots::slots_of(name) else { return Vec::new() };
    let words = statement_words(code);
    let unlimited = pattern.ends_with('*');
    let fixed = pattern.trim_end_matches('*');
    let mut out = Vec::new();
    for (i, w) in words.iter().enumerate() {
        let slot = fixed.as_bytes().get(i).copied().unwrap_or(if unlimited { b'n' } else { b'.' });
        if !matches!(slot, b'v' | b'n') {
            continue;
        }
        let low = w.text.to_lowercase();
        let identifier = !w.quoted && low.starts_with(|c: char| c.is_alphabetic() || c == '_');
        if slot == b'v' && identifier && !scope.local.contains_key(&low) {
            out.push(format!("{}: the Construction Set refuses this: Only local variables allowed (a literal or a local of this script)", w.text));
        } else if slot == b'n' && identifier && scope.variable(&low).is_some() {
            out.push(format!("{}: the Construction Set reads a variable here as 0", w.text));
        }
        let numeric = w.text.starts_with(|c: char| c.is_ascii_digit() || matches!(c, '-' | '+' | '.'));
        if let Some(g) = w.glued.filter(|_| numeric && !unlimited && words.len() > fixed.len()) {
            out.push(format!("the Construction Set reads {}{g} as {} (a comma ends a number)", w.text, w.text));
        }
    }
    out
}

/// What `AddToLevItem` and its kin refuse of an object the checker can see the record kind of (`kinds`).
fn cs_levlist(code: &str, name: &str, kinds: KindOf) -> Vec<String> {
    const REFUSED: [&[u8; 4]; 10] = [b"DOOR", b"ENCH", b"CREA", b"LEVC", b"ACTI", b"SPEL", b"BODY", b"STAT", b"CONT", b"NPC_"];
    let (want, label) = match name {
        "addtolevitem" | "removefromlevitem" => (b"LEVI", "a LeveledItem"),
        "addtolevcreature" | "removefromlevcreature" => (b"LEVC", "a LeveledCreature"),
        _ => return Vec::new(),
    };
    let words = statement_words(code);
    let kind_of = |w: &Word<'_>| -> Option<(String, [u8; 4])> {
        let id = w.text.trim_matches('"');
        kinds(id).map(|k| (id.to_string(), k))
    };
    let mut out = Vec::new();
    if let Some((id, kind)) = words.first().and_then(kind_of).filter(|(_, k)| k != want) {
        let said = if want == b"LEVC" { format!("refuses this: Object {id} must be a LeveledCreature") } else { "refuses it".to_string() };
        out.push(format!("{id} is a {} record, and {name} wants {label} first: the Construction Set {said}", String::from_utf8_lossy(&kind)));
    }
    if want == b"LEVI"
        && let Some((id, kind)) = words.get(1).and_then(kind_of).filter(|(_, k)| REFUSED.contains(&k))
    {
        out.push(format!("{id} is a {} record: the Construction Set refuses this: Object {id} is invalid type", String::from_utf8_lossy(&kind)));
    }
    out
}

/// The Set/Mod stat functions (opcodes 0x1024-0x10C8 less the player's crime level, and `ModCurrentHealth`): the game
/// runs them only on an NPC or creature that is loaded; on any other reference they do nothing (r10.md 5).
const ACTOR_ONLY: [&str; 107] = [
    "setstrength", "modstrength", "setintelligence", "modintelligence", "setwillpower", "modwillpower", "setagility",
    "modagility", "setspeed", "modspeed", "setendurance", "modendurance", "setpersonality", "modpersonality",
    "setluck", "modluck", "setblock", "modblock", "setarmorer", "modarmorer", "setmediumarmor", "modmediumarmor",
    "setheavyarmor", "modheavyarmor", "setbluntweapon", "modbluntweapon", "setlongblade", "modlongblade", "setaxe",
    "modaxe", "setspear", "modspear", "setathletics", "modathletics", "setenchant", "modenchant", "setdestruction",
    "moddestruction", "setalteration", "modalteration", "setillusion", "modillusion", "setconjuration",
    "modconjuration", "setmysticism", "modmysticism", "setrestoration", "modrestoration", "setalchemy", "modalchemy",
    "setunarmored", "modunarmored", "setsecurity", "modsecurity", "setsneak", "modsneak", "setacrobatics",
    "modacrobatics", "setlightarmor", "modlightarmor", "setshortblade", "modshortblade", "setmarksman", "modmarksman",
    "setmercantile", "modmercantile", "setspeechcraft", "modspeechcraft", "sethandtohand", "modhandtohand",
    "sethealth", "modhealth", "setmagicka", "modmagicka", "setfatigue", "modfatigue", "setreputation",
    "modreputation", "setdisposition", "moddisposition", "setattackbonus", "modattackbonus", "setdefendbonus",
    "moddefendbonus", "setresistmagicka", "modresistmagicka", "setresistfire", "modresistfire", "setresistfrost",
    "modresistfrost", "setresistshock", "modresistshock", "setresistdisease", "modresistdisease", "setresistblight",
    "modresistblight", "setresistcorprus", "modresistcorprus", "setresistpoison", "modresistpoison",
    "setresistparalysis", "modresistparalysis", "setchameleon", "modchameleon", "setresistnormalweapons",
    "modresistnormalweapons", "modcurrenthealth",
];

/// The record kinds whose base object can carry a script (`SCRI`).
const SCRIPTED: [&[u8; 4]; 17] = [
    b"ACTI", b"ALCH", b"APPA", b"ARMO", b"BOOK", b"CLOT", b"CONT", b"CREA", b"DOOR", b"INGR", b"LIGH", b"LOCK", b"MISC", b"NPC_", b"PROB", b"REPA", b"WEAP",
];

/// What the game does nothing with on a reference of a known record kind (`kinds`): an actor-only function through
/// `ref->` on a base that is not an NPC or creature (a leveled creature may spawn one: not judged).
fn cs_actor_only(code: &str, scope: Scope<'_>, kinds: KindOf) -> Vec<String> {
    static ARROW: OnceLock<Regex> = OnceLock::new();
    let blank = unquoted(code);
    let mut out: Vec<String> = Vec::new();
    for c in re(&ARROW, r#"("[^"]+"|[A-Za-z_]\w*)\s*(->)\s*([A-Za-z]\w*)"#).captures_iter(code) {
        let arrow = c.get(2).expect("arrow").start();
        if !blank.get(arrow..).is_some_and(|b| b.starts_with("->")) || !ACTOR_ONLY.contains(&c[3].to_lowercase().as_str()) {
            continue;
        }
        let id = c[1].trim_matches('"');
        let low = id.to_lowercase();
        let said = format!("the game does nothing here: {id} is not an NPC or creature");
        if low == "player" || scope.variable(&low).is_some() || out.contains(&said) {
            continue;
        }
        if kinds(id).is_some_and(|k| &k != b"NPC_" && &k != b"CREA" && &k != b"LEVC") {
            out.push(said);
        }
    }
    out
}

/// `ref.var` where the base record of `ref` is known to carry no script: the game skips a set, and a read finds
/// nothing. Once per reference on a line; a script's own variable, a script id and "Player" are not judged.
fn cs_remote_var(code: &str, scope: Scope<'_>, kinds: KindOf, has_script: HasScript<'_>) -> Vec<String> {
    static REMOTE: OnceLock<Regex> = OnceLock::new();
    let blank = unquoted(code);
    let mut out: Vec<String> = Vec::new();
    for c in re(&REMOTE, r"(?:^|[^\w.\-])([A-Za-z_]\w*)\.([A-Za-z_]\w*)").captures_iter(&blank) {
        let id = &c[1];
        let low = id.to_lowercase();
        if low == "player" || scope.variable(&low).is_some() || out.iter().any(|o| o.to_lowercase().contains(&format!(" {low} has no script"))) {
            continue;
        }
        if kinds(id).is_some_and(|k| SCRIPTED.contains(&&k)) && has_script(id) == Some(false) {
            out.push(format!("the game skips this: {id} has no script"));
        }
    }
    out
}

/// A `Choice` line carries more than its buttons: the game reads everything after `Choice` as labels and numbers
/// (r10.md 4), so a function on the same line is not run. Only a word that is a function (and not a local) is named.
fn cs_choice(code: &str, first: &str, scope: Scope<'_>) -> Vec<String> {
    if first != "choice" {
        return Vec::new();
    }
    let blank = unquoted(code);
    for word in blank.split(|c: char| c.is_whitespace() || c == ',').skip(1) {
        let name = word.rsplit("->").next().unwrap_or(word).to_lowercase();
        if !name.is_empty() && !name.starts_with(|c: char| c.is_ascii_digit()) && scope.variable(&name).is_none() && known().contains(&name) {
            return vec![format!("the game takes the rest of a Choice line as its buttons: {} is not run", word.rsplit("->").next().unwrap_or(word))];
        }
    }
    Vec::new()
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

/// Advice from morromod.htm's list that the compiler lets through (warnings), on one statement line:
/// `StopScript` naming the script it is in, and a bare name that is another script's local.
///
/// Not checked here, and why: `set x to x + 1` without parentheses (this compiler, MWEdit's, reads `x + 1`,
/// `GetPos x + 1` and their parenthesized forms into the same bytes, operators by their usual precedence,
/// left to right); a companion's missing `mycompanion.`, `RemoteLocalVar`, and a region name given to
/// `PositionCell` need what a script alone does not say (the cell and region lists). The actor-only
/// functions on a reference, `ref.var` without a script and a function after `Choice` are `cs_actor_only`,
/// `cs_remote_var` and `cs_choice`.
fn advice(code: &str, first: &str, own: &str, local: &HashMap<String, usize>, globals: &HashSet<String>, others: &OtherLocals) -> Vec<String> {
    static STOP: OnceLock<Regex> = OnceLock::new();
    static OPERAND: OnceLock<Regex> = OnceLock::new();
    let mut out = Vec::new();
    let stop = re(&STOP, r#"(?i)^(?:[\w."]+\s*->\s*)?stopscript[\s,]+("[^"]*"|[\w.]+)"#);
    if let Some(c) = stop.captures(code) {
        let name = c[1].trim_matches('"');
        if !own.is_empty() && name.to_lowercase() == own {
            out.push(format!("StopScript {name} names this script itself: it only keeps the script from running again (the rest of this run still happens); to stop a run use 'return', to stop another script name that one"));
        }
    }
    if others.is_empty() || !matches!(first, "set" | "if" | "elseif" | "while") {
        return out;
    }
    let u = unquoted(code);
    let tokens: Vec<&str> = re(&OPERAND, r"->|==|!=|<=|>=|[<>+\-*/()]|[\w.]+").find_iter(&u).map(|m| m.as_str()).collect();
    let mut seen: HashSet<String> = HashSet::new();
    for (i, tok) in tokens.iter().enumerate() {
        let low = tok.to_lowercase();
        let word = low.chars().next().is_some_and(|c| c.is_alphabetic() || c == '_') && !low.contains('.');
        let operand = i > 0 && (matches!(tokens[i - 1], "(" | "==" | "!=" | "<=" | ">=" | "<" | ">" | "+" | "-" | "*" | "/") || tokens[i - 1].eq_ignore_ascii_case("to") || tokens[i - 1].eq_ignore_ascii_case("set"));
        if !word || !operand || tokens.get(i + 1) == Some(&"->") || seen.contains(&low) {
            continue;
        }
        if local.contains_key(&low) || globals.contains(&low) || known().contains(&low) || KEYWORDS.contains(&low.as_str()) {
            continue;
        }
        if let Some(from) = others.get(&low).filter(|from| from.to_lowercase() != own) {
            seen.insert(low);
            out.push(format!("{tok} is not declared in this script, another script ({from}) declares it: declare it here, or write {from}.{tok}"));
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
    check_script_with(text, script_id, globals, &HashMap::new())
}

/// Locals other scripts declare: the name (lower case) to one script that declares it.
pub type OtherLocals = HashMap<String, String>;

/// The record type (`LEVI`, `NPC_`...) of the record an id names in the load order, if there is one.
pub type KindOf<'a> = &'a dyn Fn(&str) -> Option<[u8; 4]>;

/// `check_script`, knowing the locals the load order's other scripts declare (`others`), for the
/// advice on a name that is another script's local and not this one's.
pub fn check_script_with(text: &str, script_id: &str, globals: &[String], others: &OtherLocals) -> Vec<Finding> {
    check_script_full(text, script_id, globals, others, &|_| None)
}

/// Whether the load order (and the patch) places an id in the world: `Some(true)` when at least one reference
/// names it, `Some(false)` when none does, `None` when the caller cannot tell (no index, a scan too slow, an id
/// that is no record). Only `Some(false)` is warned of.
pub type PlacedIn<'a> = &'a dyn Fn(&str) -> Option<bool>;

/// `check_script_with`, also knowing the record kind of an id (`kinds`), for what the Construction Set refuses by kind.
pub fn check_script_full(text: &str, script_id: &str, globals: &[String], others: &OtherLocals, kinds: KindOf) -> Vec<Finding> {
    check_script_placed(text, script_id, globals, others, kinds, &|_| None)
}

/// Whether the base record an id names carries a script: `Some(false)` when the record is known and has none,
/// `None` when the caller cannot tell. Only `Some(false)` is warned of.
pub type HasScript<'a> = &'a dyn Fn(&str) -> Option<bool>;

/// The functions whose first argument is a reference: the Construction Set takes "Player" or an object with a
/// placed reference there ("NPC/Creature %s was not found").
const REFID_FUNCTIONS: [&str; 11] =
    ["startcombat", "getlineofsight", "getlos", "getdetected", "gettarget", "getdistance", "aiactivate", "aiescort", "aifollow", "aiescortcell", "aifollowcell"];

/// The ids on a line the Construction Set wants a placed reference of: a reference argument of one of
/// [`REFID_FUNCTIONS`], and the id before every `->`. In order, once each (any case); "Player" and the script's
/// own variables are not ids.
fn refid_words(code: &str, scope: Scope<'_>) -> Vec<String> {
    static FUNCTION: OnceLock<Regex> = OnceLock::new();
    let blank = unquoted(code);
    let chars: Vec<char> = code.chars().collect();
    let blank_chars: Vec<char> = blank.chars().collect();
    let word = |c: &char| c.is_alphanumeric() || *c == '_';
    let mut at: Vec<(usize, String)> = Vec::new();
    // The id before an arrow: a quoted span or a word, just behind it.
    for i in 0..blank_chars.len().saturating_sub(1) {
        if blank_chars[i] != '-' || blank_chars[i + 1] != '>' {
            continue;
        }
        let mut end = i;
        while end > 0 && chars[end - 1].is_whitespace() {
            end -= 1;
        }
        if end > 0 && chars[end - 1] == '"' {
            if let Some(open) = chars[..end - 1].iter().rposition(|c| *c == '"') {
                at.push((open, chars[open + 1..end - 1].iter().collect()));
            }
        } else {
            let start = chars[..end].iter().rposition(|c| !word(c)).map_or(0, |p| p + 1);
            if start < end {
                at.push((start, chars[start..end].iter().collect()));
            }
        }
    }
    let function = FUNCTION.get_or_init(|| Regex::new(&format!(r"(?i)\b({})\b", REFID_FUNCTIONS.join("|"))).expect("pattern"));
    for m in function.find_iter(&blank) {
        let mut i = blank[..m.end()].chars().count();
        while chars.get(i).is_some_and(|c| c.is_whitespace() || *c == ',') {
            i += 1;
        }
        if chars.get(i) == Some(&'"') {
            if let Some(close) = chars[i + 1..].iter().position(|c| *c == '"') {
                at.push((i, chars[i + 1..i + 1 + close].iter().collect()));
            }
        } else {
            let word: String = chars[i..].iter().take_while(|c| word(c)).collect();
            if !word.is_empty() {
                at.push((i, word));
            }
        }
    }
    at.sort_by_key(|(i, _)| *i);
    let mut out: Vec<String> = Vec::new();
    for (_, id) in at {
        let low = id.to_lowercase();
        let numeric = low.starts_with(|c: char| c.is_ascii_digit() || matches!(c, '-' | '+' | '.'));
        if low.is_empty() || low == "player" || numeric || scope.variable(&low).is_some() || out.iter().any(|o| o.to_lowercase() == low) {
            continue;
        }
        out.push(id);
    }
    out
}

/// What the Construction Set refuses of a reference nothing places: "NPC/Creature %s was not found", "Line %d
/// function reference object "%s" not found" (its lookup finds only "Player" and objects with a placed reference).
fn cs_placed(code: &str, scope: Scope<'_>, placed: PlacedIn<'_>) -> Vec<String> {
    refid_words(code, scope)
        .into_iter()
        .filter(|id| placed(id) == Some(false))
        .map(|id| format!("the Construction Set refuses this: {id} has no reference placed in the world"))
        .collect()
}

/// `check_script_full`, also knowing whether an id has a reference placed (`placed`).
pub fn check_script_placed(text: &str, script_id: &str, globals: &[String], others: &OtherLocals, kinds: KindOf, placed: PlacedIn<'_>) -> Vec<Finding> {
    check_script_refs(text, script_id, globals, others, kinds, placed, &|_| None)
}

/// `check_script_placed`, also knowing whether the base record of an id has a script (`has_script`), for `ref.var`.
pub fn check_script_refs(text: &str, script_id: &str, globals: &[String], others: &OtherLocals, kinds: KindOf, placed: PlacedIn<'_>, has_script: HasScript<'_>) -> Vec<Finding> {
    let mut found: Vec<Finding> = Vec::new();
    let known_globals: HashSet<String> = globals.iter().map(|g| g.to_lowercase()).collect();
    let mut local: HashMap<String, usize> = HashMap::new();
    // (block, line, seen else, elseifs)
    let mut stack: Vec<(&'static str, usize, bool, usize)> = Vec::new();
    let (mut began, mut ended) = (false, false);
    let mut own = script_id.to_lowercase();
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
                if own.is_empty() {
                    own = name.trim_matches('"').to_lowercase();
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
        let name = ref_word_re()
            .captures(code)
            .or_else(|| word_re().captures(code))
            .map(|c| c[1].to_lowercase())
            .unwrap_or_default();
        for message in cs_axis(code, first, &name) {
            found.push((n, "warning", message));
        }
        for message in advice(code, first, &own, &local, &known_globals, others) {
            found.push((n, "warning", message));
        }
        for message in cs_local_shadows(code, first, Scope { local: &local, globals: &known_globals, others, own: &own }) {
            found.push((n, "warning", message));
        }
        for message in cs_placed(code, Scope { local: &local, globals: &known_globals, others, own: &own }, placed) {
            found.push((n, "warning", message));
        }
        let ref_scope = Scope { local: &local, globals: &known_globals, others, own: &own };
        for message in cs_actor_only(code, ref_scope, kinds).into_iter().chain(cs_remote_var(code, ref_scope, kinds, has_script)).chain(cs_choice(code, first, ref_scope)) {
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
        if !name.is_empty() && !known().contains(&name) && !KEYWORDS.contains(&name.as_str()) && !local.contains_key(&name) {
            found.push((n, "warning", format!("{name} is not a function the game knows")));
        }
        if let Some(message) = cs_refuses(code, &name) {
            found.push((n, "warning", message));
        }
        let scope = Scope { local: &local, globals: &known_globals, others, own: &own };
        for message in cs_slots(code, &name, scope).into_iter().chain(cs_levlist(code, &name, kinds)) {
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
        assert!(w("PlaySoundVP \"Door\" a 1").iter().all(|m| !m.contains("will not compile")), "a variable's range is not checked (it is warned of as 0)");
        assert!(w("FadeOut 2").is_empty() && w("FadeIn 10").is_empty());
        assert_eq!(w("FadeOut 0").len(), 1);
        assert_eq!(w("FadeIn 11").len(), 1);
        assert!(w("FadeTo 50 2").is_empty());
        assert_eq!(w("FadeTo 150 2"), vec!["a fade alpha of 150: the Construction Set will not compile one outside 0 to 100".to_string()]);
        assert_eq!(w("FadeTo 50 20").len(), 1);
        assert!(w("ModRegion \"Bitter Coast Region\" 10 10 10 10 10 10 10 10 10 10").is_empty());
        assert_eq!(w("ModRegion, \"Bitter Coast Region\", 10, 10, 10, 10, 10, 10, 10, 10, 10, 20").len(), 1);
        assert!(w("ModRegion \"Bitter Coast Region\" a 10 10 10 10 10 10 10 10 10").iter().all(|m| !m.contains("will not compile")));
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

    /// morromod.htm's advice: `StopScript` on the script itself, a name another script declares.
    #[test]
    fn what_morromod_advises() {
        let w = |body: &str, others: &OtherLocals| -> Vec<String> {
            check_script_with(&format!("begin my_script\nshort a\n{body}\nend"), "my_script", &[], others).into_iter().map(|f| f.2).collect()
        };
        let none = OtherLocals::new();
        let stop = w("StopScript my_script", &none);
        assert_eq!(stop.len(), 1, "{stop:?}");
        assert!(stop[0].starts_with("StopScript my_script names this script itself"), "{stop:?}");
        assert_eq!(w("StopScript \"My_Script\"", &none).len(), 1);
        assert!(w("StopScript other_script", &none).is_empty());
        assert!(w("return", &none).is_empty());
        // A name another script declares, read here without a declaration.
        let theirs = OtherLocals::from([("state".to_string(), "their_script".to_string()), ("a".to_string(), "their_script".to_string())]);
        let m = w("if ( state == 1 )\nendif", &theirs);
        assert_eq!(m, vec!["state is not declared in this script, another script (their_script) declares it: declare it here, or write their_script.state".to_string()]);
        assert_eq!(w("set a to state + 1", &theirs).iter().filter(|x| x.starts_with("state is not declared")).count(), 1);
        assert!(w("if ( a == 1 )\nendif", &theirs).is_empty(), "declared here");
        assert!(w("if ( their_script.state == 1 )\nendif", &theirs).is_empty(), "written out");
        assert!(w("if ( state == 1 )\nendif", &none).is_empty(), "no other scripts known");
        assert!(w("player->AddItem state 1", &theirs).is_empty(), "an id argument is not a variable");
    }

    /// The Script Edit findings of `src` (a body between `begin`/`end`, `short a`, `short drink` declared).
    fn body(src: &str, globals: &[&str], others: &OtherLocals, kinds: KindOf) -> Vec<String> {
        let globals: Vec<String> = globals.iter().map(ToString::to_string).collect();
        check_script_full(&format!("begin my_script\nshort a\nshort drink\nfloat f\n{src}\nend"), "my_script", &globals, others, kinds).into_iter().map(|f| f.2).collect()
    }

    fn plain(src: &str) -> Vec<String> {
        body(src, &["gdrink"], &OtherLocals::from([("theirs".to_string(), "their_script".to_string())]), &|_| None)
    }

    /// Q4: a word in an expression is a variable before it is a function or a record id.
    #[test]
    fn a_variable_hides_the_record_and_the_function() {
        let shadows = |m: Vec<String>| m.into_iter().filter(|x| x.contains("is also a")).collect::<Vec<_>>();
        // This script's local, quoted or not.
        assert_eq!(shadows(plain("if ( GetSoundPlaying \"Drink\" == 1 )\nendif")).len(), 1);
        assert_eq!(shadows(plain("if ( GetItemCount drink > 0 )\nendif")).len(), 1);
        // A global, and another script's local, named as such.
        let g = shadows(plain("if ( GetItemCount gdrink > 0 )\nendif"));
        assert_eq!(g.len(), 1);
        assert!(g[0].contains("global variable"), "{g:?}");
        let o = shadows(plain("elseif ( GetSoundPlaying \"Theirs\" )\nendif"));
        assert!(plain("if ( 1 )\nelseif ( GetSoundPlaying \"Theirs\" )\nendif").iter().any(|x| x.contains("local variable of script their_script")), "{o:?}");
        assert_eq!(shadows(plain("while ( GetItemCount theirs > 0 )\nendwhile")).len(), 1);
        assert_eq!(shadows(plain("set a to GetItemCount gdrink")).len(), 1);
        // No: a statement is not an expression; no variable of that name; the variable used as a variable.
        assert!(shadows(plain("PlaySound \"Drink\"\nAddItem gdrink 1\nMessageBox \"drink\"")).is_empty());
        assert!(shadows(plain("if ( GetItemCount gold_001 > 0 )\nendif")).is_empty());
        assert!(shadows(plain("if ( drink == 1 )\nendif\nset a to drink + gdrink")).is_empty());
        assert!(shadows(plain("if ( GetPos drink > 1 )\nendif")).is_empty(), "an axis is not looked up");
        // A variable named like a function: the function is never reached.
        let f = body("if ( Random 10 > 3 )\nendif", &["random"], &OtherLocals::new(), &|_| None);
        assert!(f.iter().any(|x| x.starts_with("Random is also a global variable") && x.contains("never called")), "{f:?}");
        assert!(body("if ( Random 10 > 3 )\nendif", &[], &OtherLocals::new(), &|_| None).is_empty());
        let l = body("if ( GetDisabled == 1 )\nendif", &[], &OtherLocals::from([("getdisabled".to_string(), "x".to_string())]), &|_| None);
        assert!(l.iter().any(|x| x.contains("local variable of script x")), "{l:?}");
        assert!(body("if ( GetDisabled == 1 )\nendif", &[], &OtherLocals::new(), &|_| None).is_empty());
    }

    /// Q3: a literal-or-local slot refuses a global; a number slot reads a variable as 0; statements only.
    #[test]
    fn literal_slots() {
        let refuses = |src: &str| plain(src).into_iter().filter(|x| x.contains("Only local variables allowed")).count();
        let zero = |src: &str| plain(src).into_iter().filter(|x| x.contains("reads a variable here as 0")).count();
        assert_eq!(refuses("player->SetStrength gdrink"), 1);
        assert_eq!(refuses("SetPos z theirs"), 1);
        assert_eq!(refuses("Journal \"a\" gdrink"), 1);
        assert_eq!(refuses("PlaceItem \"x\" 1 2 f somewhere"), 1);
        assert_eq!(refuses("set a to GetSquareRoot gdrink"), 0, "an expression differs");
        assert_eq!(refuses("player->SetStrength a"), 0);
        assert_eq!(refuses("SetPos z 100"), 0);
        assert_eq!(refuses("SetPos z -1.5"), 0);
        assert_eq!(refuses("Journal \"a\" 10\nPlaceItem \"x\" 1 2 f 4"), 0);
        assert_eq!(refuses("MessageBox \"gdrink\""), 0);
        // Pure numbers.
        assert_eq!(zero("AddItem gold_001 a"), 1);
        assert_eq!(zero("AddItem gold_001 gdrink"), 1);
        assert_eq!(zero("Move X theirs"), 1);
        assert_eq!(zero("PlaySoundVP \"s\" 1 drink"), 1);
        assert_eq!(zero("Position 1 2 a 4"), 1);
        assert_eq!(zero("AddItem gold_001 5\nMove X 2\nPlaySoundVP \"s\" 1 1"), 0);
        assert_eq!(zero("AddItem a 5"), 0, "the id slot is not a number");
        assert_eq!(zero("if ( a == 1 )\nendif\nset a to f"), 0);
        assert_eq!(zero("AddItem gold_001 unknown_name"), 0, "no variable of that name");
    }

    /// Q5: a comma ends a number, and the digits after it are the next argument.
    #[test]
    fn a_comma_inside_a_number() {
        let comma = |src: &str| plain(src).into_iter().filter(|x| x.contains("a comma ends a number")).collect::<Vec<_>>();
        assert_eq!(comma("AddItem gold_001, 1,000"), vec!["the Construction Set reads 1,000 as 1 (a comma ends a number)".to_string()]);
        assert_eq!(comma("PlaySoundVP \"s\", 0,5, 1"), vec!["the Construction Set reads 0,5 as 0 (a comma ends a number)".to_string()]);
        assert_eq!(comma("Move X, 1,5").len(), 1);
        assert!(comma("AddItem gold_001, 1").is_empty());
        assert!(comma("Position 1,2,3,4").is_empty(), "a list of exactly the arguments");
        assert!(comma("AddItem gold_001 1, 000").is_empty());
        assert!(comma("PlaySoundVP \"s\", 0.5, 1").is_empty());
    }

    /// The record kind of an id, as the load order says.
    fn kinds(id: &str) -> Option<[u8; 4]> {
        match id.to_lowercase().as_str() {
            "levi_a" => Some(*b"LEVI"),
            "levc_a" => Some(*b"LEVC"),
            "door_a" => Some(*b"DOOR"),
            "npc_a" => Some(*b"NPC_"),
            "levi_b" => Some(*b"LEVI"),
            "sword_a" => Some(*b"WEAP"),
            "chest_a" | "chest_b" => Some(*b"CONT"),
            "wolf_a" => Some(*b"CREA"),
            "scr_a" => Some(*b"SCPT"),
            _ => None,
        }
    }

    /// Which ids the world places: `placed_npc` and `placed_door` have a reference, `lonely_npc` has none, `ghost` is no record.
    fn placed(id: &str) -> Option<bool> {
        match id.to_lowercase().as_str() {
            "placed_npc" | "placed_door" => Some(true),
            "lonely_npc" | "lonely npc" => Some(false),
            _ => None,
        }
    }

    #[test]
    fn a_reference_nothing_places() {
        let w = |src: &str| -> Vec<String> {
            let text = format!("begin my_script\nshort a\n{src}\nend");
            check_script_placed(&text, "my_script", &[], &OtherLocals::new(), &|_| None, &placed).into_iter().map(|f| f.2).filter(|m| m.contains("placed in the world")).collect()
        };
        let said = |id: &str| format!("the Construction Set refuses this: {id} has no reference placed in the world");
        assert!(w("StartCombat placed_npc").is_empty(), "an id with a placed reference");
        assert_eq!(w("StartCombat lonely_npc"), vec![said("lonely_npc")]);
        assert_eq!(w("StartCombat \"lonely npc\""), vec![said("lonely npc")]);
        assert!(w("StartCombat Player").is_empty());
        assert!(w("player->StartCombat placed_npc").is_empty());
        assert!(w("AIFollow ghost 10 0 0 0").is_empty(), "an id that is no record is not judged here");
        assert_eq!(w("AIFollow lonely_npc 10 0 0 0"), vec![said("lonely_npc")]);
        assert_eq!(w("if ( GetDistance lonely_npc < 100 )\nendif"), vec![said("lonely_npc")]);
        assert_eq!(w("AIEscortCell lonely_npc \"Balmora\" 1 0 0 0"), vec![said("lonely_npc")]);
        // The id before `->`, both ways.
        assert_eq!(w("lonely_npc->Disable"), vec![said("lonely_npc")]);
        assert_eq!(w("\"lonely_npc\"->Disable"), vec![said("lonely_npc")]);
        assert!(w("placed_npc->Disable").is_empty());
        assert!(w("Player->Disable").is_empty());
        assert_eq!(w("lonely_npc->StartCombat placed_npc"), vec![said("lonely_npc")]);
        assert_eq!(w("lonely_npc->StartCombat lonely_npc").len(), 1, "once for a line");
        // A word a variable names is a variable, and a message that holds an arrow is not code.
        assert!(w("MessageBox \"lonely_npc->go\"").is_empty());
        assert!(w("StartCombat 1").is_empty());
    }

    /// Whether the base record has a script: `chest_a` has none, `chest_b` has one, `npc_a` has none.
    fn scripted(id: &str) -> Option<bool> {
        match id.to_lowercase().as_str() {
            "chest_a" | "npc_a" | "scr_a" => Some(false),
            "chest_b" => Some(true),
            _ => None,
        }
    }

    fn refs(src: &str, needle: &str) -> Vec<String> {
        let text = format!("begin my_script\nshort a\nshort chest_local\n{src}\nend");
        check_script_refs(&text, "my_script", &[], &OtherLocals::new(), &kinds, &|_| None, &scripted).into_iter().map(|f| f.2).filter(|m| m.contains(needle)).collect()
    }

    #[test]
    fn actor_functions_on_other_records() {
        let w = |src: &str| refs(src, "does nothing here");
        let said = |id: &str| format!("the game does nothing here: {id} is not an NPC or creature");
        assert_eq!(w("chest_a->SetHealth 10"), vec![said("chest_a")]);
        assert_eq!(w("\"chest_a\"->ModStrength 5"), vec![said("chest_a")]);
        assert_eq!(w("sword_a->SetFatigue 5\nsword_a->ModMagicka 1").len(), 2, "one for each line");
        assert_eq!(w("if ( chest_a->GetHealth > 0 )\n chest_a->SetHealth 1\n chest_a->ModHealth 1\nendif").len(), 2);
        assert_eq!(w("sword_a->ModCurrentHealth 1"), vec![said("sword_a")]);
        assert!(w("npc_a->SetHealth 10").is_empty());
        assert!(w("wolf_a->SetHealth 10").is_empty());
        assert!(w("levc_a->SetHealth 10").is_empty(), "a leveled creature may spawn an actor");
        assert!(w("unknown_id->SetHealth 10").is_empty(), "an unknown kind is not judged");
        assert!(w("Player->SetHealth 10").is_empty());
        assert!(w("chest_local->SetHealth 10").is_empty(), "a variable is not a record");
        assert!(w("chest_a->Disable").is_empty(), "not an actor-only function");
        assert!(w("SetHealth 10").is_empty());
        assert!(w("MessageBox \"chest_a->SetHealth\"").is_empty());
    }

    #[test]
    fn a_remote_variable_of_a_record_without_a_script() {
        let w = |src: &str| refs(src, "has no script");
        let said = |id: &str| format!("the game skips this: {id} has no script");
        assert_eq!(w("set chest_a.state to 1"), vec![said("chest_a")]);
        assert_eq!(w("if ( chest_a.state == 1 )\nendif"), vec![said("chest_a")]);
        assert_eq!(w("set a to chest_a.x + chest_a.y").len(), 1, "once for a reference on a line");
        assert_eq!(w("set a to npc_a.x"), vec![said("npc_a")]);
        assert!(w("set chest_b.state to 1").is_empty(), "a record with a script");
        assert!(w("set unknown_id.state to 1").is_empty(), "an unknown record is not judged");
        assert!(w("set scr_a.state to 1").is_empty(), "a script id is not a base object");
        assert!(w("set Player.state to 1").is_empty());
        assert!(w("set chest_local.x to 1").is_empty());
        assert!(w("set a to 1.5").is_empty());
        assert!(w("MessageBox \"chest_a.state\"").is_empty());
        assert!(w("PlaySound \"chest_a.wav\"").is_empty());
    }

    #[test]
    fn a_function_after_choice() {
        let w = |src: &str| refs(src, "rest of a Choice line");
        let said = |f: &str| format!("the game takes the rest of a Choice line as its buttons: {f} is not run");
        assert_eq!(w("Choice \"Yes\" 1 \"No\" 2 AddItem gold_001 5"), vec![said("AddItem")]);
        assert_eq!(w("Choice \"Yes\" 1 Player->AddItem gold_001 5"), vec![said("AddItem")]);
        assert_eq!(w("Choice \"Yes\" 1 , \"No\" 2 , Journal x 1"), vec![said("Journal")]);
        assert!(w("Choice \"Yes\" 1 \"No\" 2").is_empty());
        assert!(w("Choice \"Yes\" 1 \"No\" 2 ; AddItem gold_001 5").is_empty(), "a comment");
        assert!(w("Choice \"Remove Item\" 1 \"AddItem\" 2").is_empty(), "text in quotes is a label");
        assert!(w("Choice \"Yes\" 1\nAddItem gold_001 5").is_empty(), "a function on the next line runs");
        assert!(w("Choice \"Yes\" a").is_empty(), "a variable is not a function");
        assert!(w("AddItem gold_001 5").is_empty());
    }

    #[test]
    fn leveled_lists_by_kind() {
        let w = |src: &str| body(src, &[], &OtherLocals::new(), &kinds).into_iter().filter(|x| x.contains("Construction Set")).collect::<Vec<_>>();
        assert_eq!(w("AddToLevItem levi_a door_a 1").len(), 1);
        assert_eq!(w("RemoveFromLevItem levi_a \"npc_a\" 1").len(), 1);
        assert_eq!(w("AddToLevItem levc_a sword_a 1").len(), 1, "the list must be a LEVI");
        assert_eq!(w("AddToLevCreature npc_a npc_a 1").len(), 1, "the list must be a LEVC");
        assert!(w("AddToLevItem levi_a sword_a 1").is_empty());
        assert!(w("AddToLevItem levi_a levi_b 1").is_empty(), "a list in a list passes");
        assert!(w("AddToLevCreature levc_a npc_a 1").is_empty());
        assert!(w("AddToLevItem levi_a unknown_id 1\nAddToLevItem nothing door_a").len() == 1, "an unknown id is not judged");
    }

    /// Recommendation 6: an expression wants one X, Y or Z letter; a statement takes the first letter unchecked.
    #[test]
    fn the_axis_rule() {
        let axis = |src: &str| plain(src).into_iter().filter(|x| x.contains("wants an axis")).count();
        assert_eq!(axis("if ( GetPos Zoo > 1 )\nendif"), 0, "only the first letter is read");
        assert_eq!(axis("if ( GetPos  z > 1 )\nendif"), 0);
        assert_eq!(axis("if ( GetAngle \"X\" > 1 )\nendif"), 0);
        assert_eq!(axis("if ( GetPos w > 1 )\nendif"), 1);
        assert_eq!(axis("if ( GetPos 5 > 1 )\nendif"), 1);
        assert_eq!(axis("set a to GetStartingPos"), 1);
        assert_eq!(axis("GetPos Zoo\nGetAngle w\nSetPos Xray 5\nSetAngle zeta 5\nMove Up 5"), 0, "a statement does not validate");
        assert_eq!(axis("SetPos"), 1);
    }
}
