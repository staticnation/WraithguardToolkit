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
//! from 1, `level` `error`, `warning` or `info`; the messages are the Python module's, word for word.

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
static PAREN_GLUED: OnceLock<Regex> = OnceLock::new();
static GETDEADCOUNT: OnceLock<Regex> = OnceLock::new();
static STRAY_TO: OnceLock<Regex> = OnceLock::new();
static PLUS_WORD: OnceLock<Regex> = OnceLock::new();

/// The Construction Set's own checks (its compiler, read 2026-11-30), where the Editor's compiler
/// (MWEdit's) lets a line through: a script the Editor saves that the Construction Set will not compile
/// when the plugin is opened there. Warnings: the game may run it; the Construction Set will not keep it.
pub const CS_MAX_NESTING: usize = 10;
/// The most bytes of local names the Construction Set keeps for a script (each name and its NUL).
pub const CS_MAX_NAMES: usize = 4096;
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

/// More the Construction Set (and the game) refuse on a statement: the MessageBox `%` count, a Say text of 512 bytes or
/// more, a PlaceAtPC/PlaceAtMe count of 0 or less.
fn cs_more(code: &str, name: &str) -> Vec<String> {
    let args = args_after(code, name);
    let mut out = Vec::new();
    match name {
        "messagebox" => {
            // Every `%` in the line is one variable; the words after the text, up to the first button, are the variables.
            let percents = code.matches('%').count();
            let variables = args.iter().skip(1).take_while(|a| !a.starts_with('"')).count();
            if percents >= 10 {
                out.push(format!("{percents} '%' in a MessageBox: the CS reads one variable for each and refuses 10 or more (Max variables of 10 exceeded)"));
            } else if percents != variables {
                out.push(format!("{percents} '%' but {variables} variable(s) after the text: the CS reads one variable word for each '%' (a literal '%' needs none, and takes the next word as one)"));
            }
        }
        "say" => {
            if let Some(text) = args.get(1).filter(|a| a.starts_with('"')) {
                let len = text.trim_matches('"').len();
                if len > CS_MAX_MESSAGE {
                    out.push(format!("the Say text is {len} bytes: the Construction Set will not compile more than {CS_MAX_MESSAGE} (Your text message is too big)"));
                }
            }
        }
        "placeatpc" | "placeatme" => {
            if let Some(count) = literal(args.get(1)).filter(|c| *c <= 0.0) {
                out.push(format!("a count of {count}: the game places nothing for a count of 0 or less"));
            }
        }
        _ => {}
    }
    out
}

/// The checks every line gets, before it is read as a statement: what the Construction Set's line reader does
/// (cs-ghidra/archive/r11.md rows 2, 3, 4, 22). A second `->` (row 23) is `quirks`' (`second_arrow`): r108 §2 found
/// that it compiles.
fn line_checks(code: &str) -> Vec<String> {
    let mut out = Vec::new();
    if code.contains(';') {
        // `code_of` kept it: it sits inside quotes. The Construction Set has no quote tracking, `;` starts a comment anywhere.
        out.push("a ';' inside a string: the CS ends the line there (the rest of the text is lost, and an open quote is 'Miss matched quotes')".to_string());
    }
    let length = code.chars().count();
    if length >= 512 {
        out.push(format!("a line of {length} characters: the CS reports 'Line too long' from 512 on (the whole line counts, text included); split it"));
    }
    if let Some(c) = code.chars().next().filter(|c| !c.is_ascii_alphanumeric() && *c != '"') {
        out.push(format!("'{c}' at the start of the line: the CS drops leading symbols (a line must start with a letter, a digit or a quote)"));
    }
    let blank = unquoted(code);
    if code.matches("->").count() > blank.matches("->").count() {
        out.push("a '->' inside a string: the CS reads it as a reference ('function reference object not found') and cuts the line there".to_string());
    }
    out
}

/// Whether a literal survives being stored in a 32-bit float (the game keeps a float variable as one and reads the
/// literal as a double).
fn float_exact(text: &str) -> bool {
    text.parse::<f64>().is_ok_and(|v| f64::from(v as f32) == v)
}

/// A comma in an expression that stops the script (cs-ghidra/archive/r108_compiler_leftovers.md §4): the CS copies every
/// comma of an expression into the compiled form in silence. One after a function's name and before a space is harmless
/// (`GetDistance, Player < 512`; 300 vanilla lines have one). One glued to the next word (`GetDistance,Player`) or inside a
/// number (`1,000`) makes the game fail the expression (error 5 or 6) and stop the script for good. `expr` is the text
/// after the statement's first word and `u` the same text with its quoted parts blanked (char for char). The first such
/// comma of the line only.
fn breaking_comma(expr: &str, u: &str, first: &str) -> Option<String> {
    let text: Vec<char> = expr.chars().collect();
    let blank: Vec<char> = u.chars().collect();
    // TODO.md "A comma in an expression": a comma at the end of an expression, before an operator or a parenthesis
    // (`a ,< 5`, `,(`) and a spaced comma after a variable or a number rather than a function's name were not read:
    // guessed harmless, no warning.
    let word = |c: char| c.is_ascii_alphanumeric() || c == '_' || c == '"';
    let at = blank.iter().enumerate().find(|&(i, c)| *c == ',' && text.get(i + 1).is_some_and(|n| word(*n)))?.0;
    let next = text[at + 1];
    let statement = if first == "set" { "set's value" } else { "condition" };
    let stops = format!("the CS copies it into the compiled expression in silence, and the game fails this {statement} (error 5 or 6) and stops the script for good");
    if next.is_ascii_digit() && at > 0 && text[at - 1].is_ascii_digit() {
        let start = text[..at].iter().rposition(|c| !(c.is_ascii_digit() || *c == '.')).map_or(0, |p| p + 1);
        let end = text[at + 1..].iter().position(|c| !(c.is_ascii_digit() || *c == '.')).map_or(text.len(), |p| at + 1 + p);
        let number: String = text[start..end].iter().collect();
        return Some(format!("a comma inside a number ({number}): {stops}; write the number without it"));
    }
    let end = text[at + 1..].iter().position(|c| !word(*c) && *c != '.').map_or(text.len(), |p| at + 1 + p);
    let glued: String = text[at..end].iter().collect();
    Some(format!("a comma glued to the next word ('{glued}'): {stops}; put a space after the comma or drop it"))
}

/// The checks on an expression line (`if`, `elseif`, `while`, `set`): the Construction Set's compiler (cs-ghidra/archive/r11.md) and
/// the game's evaluator (cs-ghidra/archive/r12.md). `types` maps a local to `short`, `long` or `float`.
fn cs_expression(code: &str, first: &str, types: &HashMap<String, &'static str>, scope: Scope<'_>) -> Vec<String> {
    static GLUED: OnceLock<Regex> = OnceLock::new();
    static FLOAT_LEFT: OnceLock<Regex> = OnceLock::new();
    static FLOAT_RIGHT: OnceLock<Regex> = OnceLock::new();
    static COMPARATOR: OnceLock<Regex> = OnceLock::new();
    static SHORT_LITERAL: OnceLock<Regex> = OnceLock::new();
    let mut out = Vec::new();
    let (expr, target) = match first {
        "if" | "elseif" | "while" => (&code[first.len().min(code.len())..], None),
        "set" => {
            if let Some(glued) = re(&GLUED, r#"(?i)^set\s+(?:"[^"]*"\.\w+|[\w.]+)\s+(to[-.][\w.\-]*)"#).captures(code) {
                out.push(format!("'{}' is read as one word: the CS then compiles an empty expression (InfixToPostfix Error); write 'to' and a space", &glued[1]));
                return out;
            }
            match set_re().captures(code) {
                Some(m) => (&code[m.get(0).map_or(0, |g| g.end())..], Some(m[1].to_lowercase())),
                None => return out,
            }
        }
        _ => return out,
    };
    let u = unquoted(expr);
    if u.chars().all(|c| c.is_whitespace() || matches!(c, '(' | ')')) {
        out.push(format!("'{first}' with nothing to evaluate: the CS fails with 'InfixToPostfix Error'"));
        return out;
    }
    let (open, close) = (code.matches('(').count(), code.matches(')').count());
    if open != close && unquoted(code).matches('(').count() == unquoted(code).matches(')').count() {
        out.push("a parenthesis inside a string on this line: the CS counts every '(' and ')' of the line, quoted text too ('Miss mached parenthesis')".to_string());
    }
    if let Some(found) = breaking_comma(expr, &u, first) {
        out.push(found);
    }
    // Random and GetArmorType: a literal integer within two characters of the name.
    let chars: Vec<char> = expr.chars().collect();
    // r11 row 34: Random's maximum must be non-zero; GetArmorType's part may be 0 (the helmet).
    for (word, wants, zero_ok) in [("random", "a literal non-zero integer (the maximum)", false), ("getarmortype", "a literal integer (the armor part)", true)] {
        if scope.variable(word).is_some() {
            continue;
        }
        let pattern = Regex::new(&format!(r"(?i)\b{word}\b")).expect("pattern");
        for m in pattern.find_iter(&u) {
            let at = u[..m.end()].chars().count();
            let skip = chars[at..].iter().take(2).take_while(|c| c.is_whitespace() || matches!(c, ',' | '"')).count();
            let rest: String = chars[at + skip..].iter().take_while(|c| c.is_ascii_digit() || **c == '-').collect();
            if rest.trim_start_matches('-').parse::<u64>().map_or(true, |n| n == 0 && !zero_ok) {
                let refused = if zero_ok { "a variable or a parenthesis" } else { "a variable, a zero or a parenthesis" };
                out.push(format!("{} needs {wants} right after it: the CS refuses {refused}", m.as_str()));
                break;
            }
        }
    }
    // Journal inside a condition or an expression.
    if scope.variable("journal").is_none() && re(&TOKEN_SPLIT, r"->|[\s(),:]+").split(&u.to_lowercase()).any(|t| t == "journal") {
        out.push("Journal in an expression: the game prints \"Don't use Journal in an if statement\" and the expression fails (the script stops working)".to_string());
    }
    // A literal zero divisor.
    for (i, ch) in u.char_indices() {
        if ch != '/' {
            continue;
        }
        let tail = u[i + 1..].trim_start();
        let lit: String = tail.chars().take_while(|c| c.is_ascii_digit() || *c == '.').collect();
        if !lit.is_empty() && lit.parse::<f64>().is_ok_and(|v| v == 0.0) {
            out.push("a division by a literal 0: the game fails the expression and stops the whole script (DIVIDEBYZERO)".to_string());
            break;
        }
    }
    if first != "set" {
        let without_arrows = u.replace("->", "  ");
        let comparators = re(&COMPARATOR, r"==|!=|<=|>=|<>|<|>|=").find_iter(&without_arrows).count();
        if comparators >= 2 {
            out.push("a second comparator in one condition: the game reads one and drops the other (a < b < c is not chained)".to_string());
        }
        // A float variable against a literal the 32-bit float cannot hold.
        let is_float = |name: &str| types.get(&name.to_lowercase()) == Some(&"float");
        let left = re(&FLOAT_LEFT, r"([A-Za-z_]\w*)\s*(==|!=)\s*(-?\d*\.\d+)");
        let right = re(&FLOAT_RIGHT, r"(-?\d*\.\d+)\s*(==|!=)\s*([A-Za-z_]\w*)");
        let hit = left.captures_iter(&u).find(|c| is_float(&c[1]) && !float_exact(&c[3])).map(|c| (c[1].to_string(), c[2].to_string(), c[3].to_string()))
            .or_else(|| right.captures_iter(&u).find(|c| is_float(&c[3]) && !float_exact(&c[1])).map(|c| (c[3].to_string(), c[2].to_string(), c[1].to_string())));
        if let Some((var, op, lit)) = hit {
            out.push(format!("{var} {op} {lit}: a float variable is stored as a 32-bit float and {lit} is read as a double, so this is false in the game; compare with >= and <="));
        }
    } else if let Some(var) = target {
        // A short or a long set to a literal that does not fit.
        if let Some(c) = re(&SHORT_LITERAL, r"^[\s(]*([-+]?\d+(?:\.\d*)?)[\s)]*$").captures(&u)
            && let (Some(kind), Ok(v)) = (types.get(&var), c[1].parse::<f64>())
        {
            let v = v.trunc();
            let (low, high) = if *kind == "short" { (-32768.0, 32767.0) } else { (-2147483648.0, 2147483647.0) };
            if *kind != "float" && !(low..=high).contains(&v) {
                let kept = if *kind == "short" { format!("{}", v as i64 as i16) } else { "-2147483648".to_string() };
                out.push(format!("set {var} to {}: a {kind} holds {low} to {high}; the game stores {kept}", &c[1]));
            }
        }
    }
    out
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
            if !chars.get(at + skip).is_some_and(|c| matches!(c.to_ascii_lowercase(), 'x'..='z')) {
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
/// a literal or a local of this script and refuse anything else; the integer (`i`) and float (`f`) slots read a
/// variable's name as 0, and an integer slot cuts a decimal, an exponent or hex short (atoi); a `b` slot (SetDelete)
/// takes only a literal 0 or 1. Statement form only. A comma glued to a number ends it: the digits after it become
/// the next argument.
fn cs_slots(code: &str, name: &str, scope: Scope) -> Vec<String> {
    let Some(pattern) = super::cs_slots::slots_of(name) else { return Vec::new() };
    let words = statement_words(code);
    let unlimited = pattern.ends_with('*');
    let fixed = pattern.trim_end_matches('*');
    let mut out = Vec::new();
    for (i, w) in words.iter().enumerate() {
        let slot = fixed.as_bytes().get(i).copied().unwrap_or(if unlimited { b'i' } else { b'.' });
        if !matches!(slot, b'v' | b'i' | b'f' | b'b') {
            continue;
        }
        let low = w.text.to_lowercase();
        let identifier = !w.quoted && low.starts_with(|c: char| c.is_alphabetic() || c == '_');
        if slot == b'v' && identifier && !scope.local.contains_key(&low) {
            out.push(format!("{}: the Construction Set refuses this: Only local variables allowed (a literal or a local of this script)", w.text));
        } else if slot == b'b' {
            if !matches!(w.text.parse::<f64>(), Ok(v) if v == 0.0 || v == 1.0) || w.quoted {
                out.push(format!("{}: the Construction Set refuses this: You need to enter a 1 or 0 (a literal; a variable reads as 0 and is refused too)", w.text));
            }
        } else if matches!(slot, b'i' | b'f') && identifier && scope.variable(&low).is_some() {
            out.push(format!("{}: the Construction Set reads a variable here as 0", w.text));
        }
        let numeric = w.text.starts_with(|c: char| c.is_ascii_digit() || matches!(c, '-' | '+' | '.'));
        if matches!(slot, b'i' | b'f') && !w.quoted && numeric {
            out.extend(literal_cut(w.text, slot == b'i'));
        }
        if let Some(g) = w.glued.filter(|_| numeric && !unlimited && words.len() > fixed.len()) {
            out.push(format!("the Construction Set reads {}{g} as {} (a comma ends a number)", w.text, w.text));
        }
    }
    out
}

/// What atoi / atof make of a number word that is not a plain integer: an integer slot cuts `2.5`, `1e3` and `0x10`
/// short (to 2, 1 and 0); a float slot does not read hex (0).
fn literal_cut(text: &str, int: bool) -> Option<String> {
    let body = text.trim_start_matches(['-', '+']);
    if body.len() > 1 && (body.starts_with("0x") || body.starts_with("0X")) {
        return Some(format!("{text}: the Construction Set reads hex as 0 (use a decimal number)"));
    }
    if !int {
        return None;
    }
    let value: f64 = text.parse().ok()?;
    let digits = text.find(|c: char| !(c.is_ascii_digit() || matches!(c, '-' | '+'))).unwrap_or(text.len());
    let read: f64 = text[..digits].parse().unwrap_or(0.0);
    (read != value).then(|| format!("{text}: this takes a whole number, and the Construction Set reads {text} as {read}"))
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
/// runs them only on an NPC or creature that is loaded; on any other reference they do nothing (cs-ghidra/archive/r10.md 5).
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

/// What a value of a condition's side is to the game's second conversion of it (cs-ghidra/archive/r110_condition_reconversion.md §1):
/// a number is a plain character for the sign rule, a local is written out glued to the value before it, and a function,
/// a global or `ref->Function` is neither.
#[derive(Clone, Copy, PartialEq)]
enum Kind {
    Number,
    Local,
    Other,
}

/// A value of a side: its text as written, its kind, three test values and whether it is a whole number on the
/// evaluator's stack.
#[derive(Clone)]
struct Value {
    text: String,
    kind: Kind,
    test: [f64; 3],
    whole: bool,
}

/// A token of a condition as written.
#[derive(Clone)]
enum Tok {
    Value(Value),
    Op(char),
    Open,
    Close,
    Compare,
}

/// A side as written.
enum Expr {
    Value(Value),
    Neg(Box<Expr>),
    Bin(char, Box<Expr>, Box<Expr>),
}

/// A token of a side operands first (the CS's form), or of the game's second conversion of it.
#[derive(Clone)]
enum Post {
    Value(Value),
    Op(char),
    Sign,
}

fn precedence(op: char) -> u8 {
    if matches!(op, '*' | '/') { 2 } else { 1 }
}

/// One side's infix tokens as an expression: `*` and `/` before `+` and `-`, left to right, parentheses, a unary minus.
/// `None` where they do not read as one.
fn parse_side(tokens: &[Tok]) -> Option<Expr> {
    fn binary(t: &[Tok], at: &mut usize, min: u8) -> Option<Expr> {
        let mut left = unary(t, at)?;
        while let Some(Tok::Op(op)) = t.get(*at) {
            let p = precedence(*op);
            if p < min {
                break;
            }
            *at += 1;
            let right = binary(t, at, p + 1)?;
            left = Expr::Bin(*op, Box::new(left), Box::new(right));
        }
        Some(left)
    }
    fn unary(t: &[Tok], at: &mut usize) -> Option<Expr> {
        let tok = t.get(*at)?;
        *at += 1;
        match tok {
            Tok::Op('-') => Some(Expr::Neg(Box::new(unary(t, at)?))),
            Tok::Open => {
                let inner = binary(t, at, 1)?;
                if !matches!(t.get(*at), Some(Tok::Close)) {
                    return None;
                }
                *at += 1;
                Some(inner)
            }
            Tok::Value(v) => Some(Expr::Value(v.clone())),
            _ => None,
        }
    }
    let mut at = 0;
    let e = binary(tokens, &mut at, 1)?;
    (at == tokens.len()).then_some(e)
}

/// The CS's operands-first form of a side; a unary minus is `-1 *` (cs-ghidra/script_runtime.md, r12 row 3).
/// TODO.md "Condition arithmetic": that the CS compiles a condition's unary minus so too is a guess.
fn postfix(e: &Expr, out: &mut Vec<Post>) {
    match e {
        Expr::Value(v) => out.push(Post::Value(v.clone())),
        Expr::Neg(x) => {
            out.push(Post::Value(Value { text: "-1".into(), kind: Kind::Number, test: [-1.0; 3], whole: true }));
            postfix(x, out);
            out.push(Post::Op('*'));
        }
        Expr::Bin(op, l, r) => {
            postfix(l, out);
            postfix(r, out);
            out.push(Post::Op(*op));
        }
    }
}

/// The condition reader's second pass of the infix converter over the operands-first side (call at 0x4fffcc; 0x478620,
/// r110 §1): the operators are ordered again with no parentheses (an operator waits behind one of the same level), a minus
/// is a sign when the last plain character before it is an operator or there is none (0x4787f3-0x478892: a variable or
/// a function leaves that character alone), and a local is written out with no space before it (0x478c95), so the
/// reader joins it to what was written before it and it is lost.
fn reconvert(input: &[Post]) -> Vec<Post> {
    fn level(p: &Post) -> u8 {
        match p {
            Post::Sign => 3,
            Post::Op(op) => precedence(*op),
            Post::Value(_) => 0,
        }
    }
    let mut out: Vec<Post> = Vec::new();
    let mut ops: Vec<Post> = Vec::new();
    let mut plain_is_op = true;
    for t in input {
        match t {
            Post::Value(v) => {
                if v.kind == Kind::Number {
                    plain_is_op = false;
                }
                // TODO.md "Condition arithmetic": a local written after an operator is taken as lost too.
                if v.kind != Kind::Local || out.is_empty() {
                    out.push(t.clone());
                }
            }
            Post::Op('-') if plain_is_op => {
                ops.push(Post::Sign);
            }
            _ => {
                while ops.last().is_some_and(|top| level(top) > level(t)) {
                    out.extend(ops.pop());
                }
                ops.push(t.clone());
                plain_is_op = true;
            }
        }
    }
    while let Some(op) = ops.pop() {
        out.push(op);
    }
    out
}

/// Works out an operands-first side under the three sets of test values, whole numbers staying whole (int / int
/// truncates; a function or anything with a float is a float: cs-ghidra/script_runtime.md, r12 rows 1 and 2), with how it
/// reads. `None` where its values and operators do not fit: an expression error, which stops the script.
fn evaluate(post: &[Post]) -> Option<([f64; 3], String)> {
    // (values, whole, text, compound)
    let mut stack: Vec<([f64; 3], bool, String, bool)> = Vec::new();
    let wrap = |s: String, compound: bool| if compound { format!("( {s} )") } else { s };
    for t in post {
        match t {
            Post::Value(v) => stack.push((v.test, v.whole, v.text.clone(), false)),
            Post::Sign => {
                let (v, w, s, c) = stack.pop()?;
                stack.push((v.map(|x| -x), w, format!("-{}", wrap(s, c)), false));
            }
            Post::Op(op) => {
                let (rv, rw, rs, rc) = stack.pop()?;
                let (lv, lw, ls, lc) = stack.pop()?;
                let whole = lw && rw;
                let mut v = [0.0; 3];
                for (i, x) in v.iter_mut().enumerate() {
                    *x = match op {
                        '+' => lv[i] + rv[i],
                        '-' => lv[i] - rv[i],
                        '*' => lv[i] * rv[i],
                        _ if whole => (lv[i] / rv[i]).trunc(),
                        _ => lv[i] / rv[i],
                    };
                }
                stack.push((v, whole, format!("{} {op} {}", wrap(ls, lc), wrap(rs, rc)), true));
            }
        }
    }
    if stack.len() != 1 {
        return None;
    }
    stack.pop().map(|(v, _, s, _)| (v, s))
}

/// A condition's tokens, or `None` where the line has what this check does not judge: a minus glued to a word (a sign
/// between two values is `quirks`' warning, `glued_sign`), `<>`, a character outside an expression.
fn condition_tokens(body: &str, types: &HashMap<String, &'static str>) -> Option<Vec<Tok>> {
    let c: Vec<char> = body.chars().collect();
    let word_char = |ch: char| ch.is_alphanumeric() || ch == '_' || ch == '.';
    let mut toks: Vec<Tok> = Vec::new();
    let mut tests: HashMap<String, [f64; 3]> = HashMap::new();
    let mut test_of = |key: String, whole: bool| -> [f64; 3] {
        const BASE: [f64; 9] = [7.0, 3.0, 12.0, 5.0, 11.0, 2.0, 9.0, 4.0, 13.0];
        let n = tests.len();
        let half = if whole { 0.0 } else { 0.5 };
        *tests.entry(key).or_insert([BASE[(n * 3) % 9] + half, BASE[(n * 3 + 1) % 9] + half, BASE[(n * 3 + 2) % 9] + half])
    };
    let mut i = 0;
    while i < c.len() {
        let ch = c[i];
        let next = c.get(i + 1).copied();
        // The value a word or a quoted id joins: `ref->` waiting for its function, or a function's arguments.
        let joins = |toks: &[Tok]| match toks.last() {
            Some(Tok::Value(v)) if v.kind == Kind::Other => {
                let head = v.text.rsplit("->").next().unwrap_or("").split(' ').next().unwrap_or("").to_lowercase();
                v.text.ends_with("->") || known().contains(&head)
            }
            _ => false,
        };
        if ch.is_whitespace() || ch == ',' {
            i += 1;
        } else if ch == '"' {
            let end = c[i + 1..].iter().position(|&q| q == '"').map_or(c.len(), |p| i + 1 + p);
            let text: String = c[i..(end + 1).min(c.len())].iter().collect();
            if joins(&toks) {
                if let Some(Tok::Value(v)) = toks.last_mut() {
                    v.text = if v.text.ends_with("->") { format!("{}{text}", v.text) } else { format!("{} {text}", v.text) };
                }
            } else {
                toks.push(Tok::Value(Value { text, kind: Kind::Other, test: [0.0; 3], whole: false }));
            }
            i = end + 1;
        } else if ch == '-' && next == Some('>') {
            match toks.last_mut() {
                Some(Tok::Value(v)) => {
                    v.text.push_str("->");
                    v.kind = Kind::Other;
                }
                _ => return None,
            }
            i += 2;
        } else if matches!(ch, '=' | '!' | '<' | '>') {
            if ch == '<' && next == Some('>') {
                return None;
            }
            i += if next == Some('=') { 2 } else { 1 };
            toks.push(Tok::Compare);
        } else if ch == '(' || ch == ')' {
            toks.push(if ch == '(' { Tok::Open } else { Tok::Close });
            i += 1;
        } else if matches!(ch, '+' | '-' | '*' | '/') {
            // A minus glued to the value after it where it would be an operator between two values (`a-1`, `a -1`,
            // `(a)-1`, `1-a`) is that value's sign to the CS, two values and no operator, which stops the script: `quirks`
            // warns of it (`glued_sign`; cs-ghidra/script_compiler.md §7.2, r108 §2), so not judged here. One glued to the
            // word before it alone (`a- 1`) is an operator (r108 §2) but is not judged either, as Play's `rcJudged` does
            // not. A sign glued on (`-a`) is taken as a sign (TODO.md "Condition arithmetic").
            let after_value = matches!(toks.last(), Some(Tok::Value(_) | Tok::Close));
            if ch == '-' && (i.checked_sub(1).is_some_and(|b| word_char(c[b])) || (after_value && next.is_some_and(word_char))) {
                return None;
            }
            toks.push(Tok::Op(ch));
            i += 1;
        } else if word_char(ch) {
            let end = c[i..].iter().position(|&w| !word_char(w)).map_or(c.len(), |p| i + p);
            let word: String = c[i..end].iter().collect();
            i = end;
            let low = word.to_lowercase();
            if joins(&toks) {
                if let Some(Tok::Value(v)) = toks.last_mut() {
                    v.text = if v.text.ends_with("->") { format!("{}{word}", v.text) } else { format!("{} {word}", v.text) };
                }
            } else if low.starts_with(|d: char| d.is_ascii_digit() || d == '.') {
                let v = word.parse::<f64>().ok()?;
                toks.push(Tok::Value(Value { text: word.clone(), kind: Kind::Number, test: [v; 3], whole: !word.contains('.') }));
            } else if let Some(t) = types.get(&low).filter(|_| !low.contains('.')) {
                let whole = *t != "float";
                toks.push(Tok::Value(Value { text: word, kind: Kind::Local, test: test_of(low, whole), whole }));
            } else {
                toks.push(Tok::Value(Value { text: word, kind: Kind::Other, test: [0.0; 3], whole: false }));
            }
        } else {
            return None;
        }
    }
    // A function, a global or `ref->Function`: a float on the evaluator's stack (r12 row 2; a global taken as one:
    // TODO.md "Condition arithmetic").
    for t in &mut toks {
        if let Tok::Value(v) = t
            && v.kind == Kind::Other
        {
            v.test = test_of(v.text.to_lowercase(), false);
        }
    }
    Some(toks)
}

/// Arithmetic in an `if`, `elseif` or `while` that the game gets wrong (cs-ghidra/archive/r110_condition_reconversion.md §1, H).
/// The CS stores each side operands first and the condition reader puts it through the infix converter once more, so
/// most shapes come out silently wrong or as an expression error that stops the script; one operator with a number on
/// the right (`a - 1`), `a + f`, `f + g`, `1 + f`, `-f` and the like come through right. A side is judged by running
/// that second conversion on it and comparing what it works out with what is written; a reordering that gives the same
/// answer (`a * 2 / 2`) is not warned of. A side with a Random is left to the Random notes in `game_bugs`, and one with
/// `ref.var` is not judged. `types` maps a local to `short`, `long` or `float`.
fn condition_arithmetic(code: &str, first: &str, types: &HashMap<String, &'static str>) -> Vec<String> {
    if !matches!(first, "if" | "elseif" | "while") {
        return Vec::new();
    }
    // A second `->` on the line is read wrongly for its own reason, and `quirks`' `second_arrow` warns of it
    // (cs-ghidra/script_compiler.md §9, r108 §2): not judged.
    if code.matches("->").count() > 1 {
        return Vec::new();
    }
    let Some(toks) = condition_tokens(code.get(first.len()..).unwrap_or(""), types) else { return Vec::new() };
    let sides: Vec<&[Tok]> = toks.split(|t| matches!(t, Tok::Compare)).collect();
    if sides.len() > 2 {
        return Vec::new();
    }
    let place = match first {
        "if" => "an if",
        "elseif" => "an elseif",
        _ => "a while",
    };
    let tail = "work it out with a set on the line before and test that variable (the Morrowind Code Patch does not change this; what OpenMW does was not checked)";
    let mut out = Vec::new();
    for side in sides {
        // The parentheses round a whole condition fall to its two sides: take off those that do not pair.
        let mut s = side;
        let mut depth: i32 = s.iter().map(|t| match t {
            Tok::Open => 1,
            Tok::Close => -1,
            _ => 0,
        }).sum();
        while depth > 0 && matches!(s.first(), Some(Tok::Open)) {
            s = &s[1..];
            depth -= 1;
        }
        while depth < 0 && matches!(s.last(), Some(Tok::Close)) {
            s = &s[..s.len() - 1];
            depth += 1;
        }
        let has_random = s.iter().any(|t| matches!(t, Tok::Value(v) if v.text.to_lowercase().split(|ch: char| !ch.is_alphanumeric()).any(|w| w == "random")));
        let remote = s.iter().any(|t| matches!(t, Tok::Value(v) if v.kind == Kind::Other && !v.text.starts_with('"') && v.text.split("->").next().is_some_and(|w| w.contains('.'))));
        if depth != 0 || has_random || remote || !s.iter().any(|t| matches!(t, Tok::Op(_))) {
            continue;
        }
        let Some(expr) = parse_side(s) else { continue };
        let mut compiled = Vec::new();
        postfix(&expr, &mut compiled);
        let Some((meant, _)) = evaluate(&compiled) else { continue };
        let written = s
            .iter()
            .map(|t| match t {
                Tok::Value(v) => v.text.clone(),
                Tok::Op(op) => op.to_string(),
                Tok::Open => "(".into(),
                Tok::Close => ")".into(),
                Tok::Compare => String::new(),
            })
            .collect::<Vec<_>>()
            .join(" ");
        match evaluate(&reconvert(&compiled)) {
            None => out.push(format!("{written} in {place}: the game converts a condition's arithmetic a second time, and this one is left with values and operators that do not fit, an expression error that stops the script for good; {tail}")),
            Some((got, reading)) => {
                let differs = got.iter().zip(meant.iter()).any(|(g, m)| if g.is_finite() && m.is_finite() { (g - m).abs() > 1e-9 * m.abs().max(1.0) } else { g.is_finite() != m.is_finite() });
                if differs {
                    out.push(format!("{written} in {place}: the game converts a condition's arithmetic a second time and works out {reading} instead, a wrong answer with no error; {tail}"));
                }
            }
        }
    }
    out
}

/// Faction functions the game cannot read inside an expression, an `if`, `elseif` or `while` condition or a `set`'s value
/// (cs-ghidra/archive/r108_compiler_leftovers.md §3, H; the evaluator 0x4790e0, cases 0x508edc and 0x50b49e). The CS
/// compiles all of them in silence. GetFactionReaction gets no factions there and its operand is expression error 5, so
/// it never works (it may crash the game first, M); GetPCFacRep reads the expression's own text as its faction (a crash
/// is likely, M, else the script is stopped); GetPCRank and PCExpelled with no faction are expression error 6, which
/// stops the script, and work with one. None was found in a plugin, and the Morrowind Code Patch changes none of it.
/// Guessed: a word or a quoted text right after GetPCRank or PCExpelled (a comma between allowed) is taken as its
/// faction, whatever the CS resolves it to (TODO.md "Faction reads in an expression"). A local of the same name is the
/// local, not the function, and is left alone.
fn faction_reads(code: &str, first: &str, types: &HashMap<String, &'static str>) -> Vec<String> {
    static SET_TO: OnceLock<Regex> = OnceLock::new();
    static NAMES: OnceLock<Regex> = OnceLock::new();
    let (place, text) = match first {
        "if" => ("an if", code.get(2..).unwrap_or("")),
        "elseif" => ("an elseif", code.get(6..).unwrap_or("")),
        "while" => ("a while", code.get(5..).unwrap_or("")),
        "set" => match re(&SET_TO, r"(?i)^\s*set\s+.+?\s+to\b").find(code) {
            Some(m) => ("a set's value", &code[m.end()..]),
            None => return Vec::new(),
        },
        _ => return Vec::new(),
    };
    let tail = "the Morrowind Code Patch does not change this";
    let mut out = Vec::new();
    let mut told: HashSet<String> = HashSet::new();
    // A quoted text is skipped whole (its group 1 is empty); group 2 is what follows the name and an optional comma: a
    // quoted text whole, else one character.
    for c in re(&NAMES, r#"(?i)"[^"]*"?|\b(getfactionreaction|getpcfacrep|getpcrank|pcexpelled)\b\s*(?:,\s*)?("[^"]*"?|.)?"#).captures_iter(text) {
        let Some(found) = c.get(1) else { continue };
        let low = found.as_str().to_lowercase();
        if types.contains_key(&low) || told.contains(&low) {
            continue;
        }
        let next = c.get(2).map_or("", |m| m.as_str());
        let named = next.starts_with('"') || next.chars().next().is_some_and(|ch| ch.is_alphanumeric() || ch == '_');
        let message = match low.as_str() {
            "getfactionreaction" => format!("GetFactionReaction in {place}: the CS compiles it, but inside an expression the game reads no factions for it and its operand is an expression error that stops the script for good (it may crash the game first), so it can never work there; {tail}"),
            "getpcfacrep" => format!("GetPCFacRep in {place}: the CS compiles it, but inside an expression the game reads the expression's own text as its faction, which is likely to crash the game and otherwise stops the script for good, with a faction named or not; {tail}"),
            _ if named => continue,
            _ => {
                let what = if low == "getpcrank" { "GetPCRank" } else { "PCExpelled" };
                format!("{what} with no faction in {place}: the CS compiles it, but inside an expression with no faction given the game stops the script for good (expression error 6); name the faction ({what} \"Fighters Guild\"), which works; {tail}")
            }
        };
        told.insert(low);
        out.push(message);
    }
    out
}

/// GetSquareRoot inside an expression, an `if`, `elseif` or `while` condition or a `set`'s value, on anything but a local
/// (cs-ghidra/archive/r108_compiler_leftovers.md §3, H; script_runtime.md §3.1; the evaluator 0x4790e0, case 0x11ac). The
/// CS compiles any operand in silence; the game takes only a short, long or float local of this script, of 0 or more, and
/// anything else (a number, a global, another script's variable, `ref.var`, a function, a signed value, nothing) is
/// expression error 5, which stops the script for good. With a parenthesis (`GetSquareRoot ( ( luck / 10 ) + 1 )`, seen in
/// Tamriel Rebuilt) the game takes the root of the first value in it alone and works the rest out on that root; that
/// value is judged as a bare operand is. A negative local is found only when the script runs (Play's Runner stops there).
/// The Code Patch changes none of it. Guessed: the rest of a parenthesis is worked out on the root (`sqrt(luck) / 10 + 1`),
/// from the stored order of the values (TODO.md "GetSquareRoot with a parenthesis").
fn square_root_reads(code: &str, first: &str, types: &HashMap<String, &'static str>, globals: &HashSet<String>) -> Vec<String> {
    static SET_TO: OnceLock<Regex> = OnceLock::new();
    static NAME: OnceLock<Regex> = OnceLock::new();
    static OPERAND: OnceLock<Regex> = OnceLock::new();
    let (place, text) = match first {
        "if" => ("an if", code.get(2..).unwrap_or("")),
        "elseif" => ("an elseif", code.get(6..).unwrap_or("")),
        "while" => ("a while", code.get(5..).unwrap_or("")),
        "set" => match re(&SET_TO, r"(?i)^\s*set\s+.+?\s+to\b").find(code) {
            Some(m) => ("a set's value", &code[m.end()..]),
            None => return Vec::new(),
        },
        _ => return Vec::new(),
    };
    if types.contains_key("getsquareroot") {
        return Vec::new();
    }
    let u = unquoted(text);
    let tail = "an expression error that stops the script for good; set a local to the value first and take the root of the local (the Morrowind Code Patch does not change this)";
    let mut out = Vec::new();
    for m in re(&NAME, r"(?i)\bgetsquareroot\b").find_iter(&u) {
        let after = &u[m.end()..];
        let rest = after.trim_start_matches([' ', '\t', ',']);
        let paren = rest.starts_with('(');
        let inner = if paren { rest.trim_start_matches(|c: char| c == '(' || c.is_whitespace()) } else { rest };
        // The operand as the game meets it: a word (with a `.var` or `->` after it), a number, a sign, or nothing.
        let c = re(&OPERAND, r"^(?:([A-Za-z_]\w*)(\s*\.\s*\w*|\s*->\s*\w*)?|(-)|([0-9.]))").captures(inner);
        let word = c.as_ref().and_then(|c| c.get(1)).map(|w| w.as_str());
        let dotted = c.as_ref().and_then(|c| c.get(2)).map(|d| d.as_str());
        let local = word.is_some_and(|w| types.contains_key(&w.to_lowercase())) && dotted.is_none();
        let what = match (word, dotted) {
            _ if local => String::new(),
            (Some(w), Some(d)) => {
                let whole: String = format!("{w}{d}").chars().filter(|ch| !ch.is_whitespace()).collect();
                if d.contains("->") { format!("{whole} is a reference's function") } else { format!("{whole} is another record's variable") }
            }
            (Some(w), None) if globals.contains(&w.to_lowercase()) => format!("{w} is a global"),
            (Some(w), None) if known().contains(&w.to_lowercase()) => format!("{w} is a function"),
            (Some(w), None) => format!("{w} is no local of this script"),
            (None, _) if c.as_ref().is_some_and(|c| c.get(3).is_some()) => "a signed value is not a plain local".to_string(),
            (None, _) if c.is_some() => "a number is not a local".to_string(),
            (None, _) => "there is no value after it".to_string(),
        };
        let shown = word.unwrap_or("");
        let message = if paren {
            let on = if shown.is_empty() { "the first value in it".to_string() } else { format!("the first value in it, {shown},") };
            if local {
                format!("GetSquareRoot with a parenthesis in {place}: the CS compiles it, but the game takes the root of {on} alone and works the rest of the parenthesis out on that root, not the root of the whole; set a local to the value first and take the root of the local (the Morrowind Code Patch does not change this)")
            } else {
                format!("GetSquareRoot with a parenthesis in {place}: the CS compiles it, but the game takes the root of {on} alone, and only a short, long or float local of 0 or more: {what}, {tail}")
            }
        } else if local {
            continue;
        } else {
            format!("GetSquareRoot in {place}: the CS compiles it, but the game takes only a short, long or float local of 0 or more here: {what}, {tail}")
        };
        out.push(message);
        break;
    }
    out
}

/// Bugs of the unpatched game that a line runs into, from the Morrowind Code Patch's list of what it fixes (its
/// numbers 103, 120, 132, 141, 143, 158, 164, 174, 175; cs-ghidra/archive/r32.md, cs-ghidra/archive/r33.md, cs-ghidra/archive/r34.md, cs-ghidra/archive/r37.md). The script compiles and the CS is silent; the game then goes wrong
/// unless the player has the Code Patch, so these are warnings when the game may crash, infos otherwise. Not
/// checked: an expression whose compiled text is 65 to 84 bytes long (the same patch: it needs the compiled length).
fn game_bugs(code: &str, first: &str, name: &str, place: &HashMap<String, usize>, types: &HashMap<String, &'static str>, globals: &HashSet<String>, kinds: KindOf) -> Vec<(&'static str, String)> {
    static RANDOM: OnceLock<Regex> = OnceLock::new();
    static SET: OnceLock<Regex> = OnceLock::new();
    let mut out = Vec::new();
    let u = unquoted(code);
    // Random's maximum a multiple of 256: the game crashes (patch 141).
    for c in re(&RANDOM, r"(?i)\brandom\s*,?\s*(\d+)").captures_iter(&u) {
        if c[1].parse::<u64>().is_ok_and(|v| v > 0 && v % 256 == 0) {
            out.push(("warning", format!("Random {}: a multiple of 256, which crashes the game unless the player has the Morrowind Code Patch (fix 141)", &c[1])));
            break;
        }
    }
    // Random whose maximum's low byte is one of the tag letters A B D F G L M O R S T the expression reader scans
    // (cs-ghidra/code_patch.md 3.1) and whose high byte is under 0x20 (a maximum up to 8191): the unpatched game's copier
    // (0x478e90) replaces the high byte by 4, so it rolls 0 to 1023 + the low byte (Random 70 gives 0 to 1093, Random 321
    // = 0x141 gives 0 to 1088), not 0 to N - 1 (cs-ghidra/archive/r69_open_rows.md §Random; r74_todo_guesses.md §2 5, H).
    // C (67) is copied unchanged. A high byte of 0x20 or more (8192 up) is left alone, and one of 4 already rolls right.
    // The Code Patch's fix 141 copies Random's maximum whole (r74 §2 6, H).
    const WIDE: [u64; 11] = [65, 66, 68, 70, 71, 76, 77, 79, 82, 83, 84];
    for c in re(&RANDOM, r"(?i)\brandom\s*,?\s*(\d+)").captures_iter(&u) {
        if let Ok(v) = c[1].parse::<u64>()
            && v < 0x2000
            && v >> 8 != 4
            && WIDE.contains(&(v & 0xff))
        {
            let top = 1023 + (v & 0xff);
            out.push(("warning", format!("Random {v}: the game without the Morrowind Code Patch (fix 141) rolls 0 to {top} for this maximum, not 0 to {}; use another maximum", v - 1)));
            break;
        }
    }
    // Random under 256 in a set that is not the expression's first value (`5 + Random 10`, `-Random 10`): the CS stores the
    // operands first and the operator after them, so the zero byte that ends the expression leaves the values before the
    // Random and the Random on the stack, an expression error that stops the script (r69 §Random, H). A letter maximum's
    // high byte becomes 4, so nothing ends there. Play does the same (73_wg_scripts.js `gameRead`).
    static AFTER: OnceLock<Regex> = OnceLock::new();
    let not_first = first == "set"
        && re(&AFTER, r"(?i)^\s*set\s+.+?\s+to\s+(.*?)\brandom\s*,?\s*(\d+)\b").captures(&u).is_some_and(|c| {
            c[1].chars().any(|ch| !ch.is_whitespace() && ch != '(') && c[2].parse::<u64>().is_ok_and(|v| v > 0 && v < 256 && !WIDE.contains(&v)) && {
                out.push(("warning", format!("Random {}: under 256 in a set and not its first value, the game drops everything after it and is left with two values, an error that stops the script; set a local to the Random first and work on it on the next line", &c[2])));
                true
            }
        });
    // Random under 256 in a condition or a set: its reader copies the maximum's two bytes as text, and the high one, 0,
    // ends the expression, so what follows is lost (cs-ghidra/archive/r58_open.md 30 for if and while; r69 §Random for
    // set). Only where something but parentheses follows. In a set a letter maximum (above) does not end it (r69 §Random).
    static SMALL: OnceLock<Regex> = OnceLock::new();
    if !not_first
        && matches!(first, "if" | "elseif" | "while" | "set")
        && let Some(c) = re(&SMALL, r"(?i)\brandom\s*,?\s*(\d+)\b[\s)]*[^\s)]").captures(&u)
        && c[1].parse::<u64>().is_ok_and(|v| v > 0 && v < 256 && !(first == "set" && WIDE.contains(&v)))
    {
        out.push(if first == "set" {
            ("warning", format!("Random {}: under 256 in a set, the game drops everything after it, so the variable gets the roll alone; set a local to the Random first and work on it on the next line", &c[1]))
        } else {
            ("warning", format!("Random {}: under 256 in an if or while, the game drops everything after it, the comparison included, so the test is true whenever the roll is not 0; set a local to the Random first and test that", &c[1]))
        });
    }
    // A set of the 65th to 84th local of its type to an expression naming a global, an object or an actor (patch 141).
    if first == "set"
        && let Some(c) = re(&SET, r"(?i)^\s*set\s+([A-Za-z_]\w*)\s+to\s+(.+)$").captures(&u)
        && let Some(&at) = place.get(&c[1].to_lowercase())
        && (65..=84).contains(&at)
    {
        let names_global = re(&TOKEN_SPLIT, r"->|[\s(),:]+").split(&c[2]).any(|t| {
            let t = t.trim_matches('"').to_lowercase();
            !t.is_empty() && !place.contains_key(&t) && (globals.contains(&t) || kinds(&t).is_some())
        });
        if names_global {
            out.push(("info", format!("{} is local number {at} of its type, set to an expression with a global or an object id in it: the game evaluates that wrongly (locals 65 to 84) unless the player has the Morrowind Code Patch; set a lower-numbered local first and copy it (Code Patch fix 141)", &c[1])));
        }
    }
    // `script.var` read through a global script's id (no reference): the unpatched game reads the reading script's own local of
    // the same type and number (cs-ghidra/archive/r33.md); writing works (patch 164).
    static REMOTE_READ: OnceLock<Regex> = OnceLock::new();
    // What the line reads: a `set`'s value (its target is a write), any other line whole.
    static SET_ANY: OnceLock<Regex> = OnceLock::new();
    let read_part = if first == "set" { re(&SET_ANY, r"(?i)^\s*set\s+\S+\s+to\s+(.+)$").captures(&u).map_or(String::new(), |c| c[1].to_string()) } else { u.clone() };
    for c in re(&REMOTE_READ, r"(?:^|[^\w.\-])([A-Za-z_]\w*)\.([A-Za-z_]\w*)").captures_iter(&read_part) {
        if kinds(&c[1]) == Some(*b"SCPT") {
            out.push(("info", format!("{}.{} reads a global script's local through its id: the unpatched game reads this script's own local of the same type and number instead (writing works); it needs the Morrowind Code Patch, or a reference with the script (fix 164)", &c[1], &c[2])));
            break;
        }
    }
    // AddItem of a levelled list: the unpatched game adds the list itself, not an item from it (patch 174; cs-ghidra/archive/r33.md).
    if name == "additem"
        && let Some(id) = statement_words(code).first().map(|w| w.text.trim_matches('"').to_string())
        && kinds(&id) == Some(*b"LEVI")
    {
        out.push(("info", format!("AddItem {id}: a levelled list; the unpatched game adds the list itself (not an item from it) unless the player has the Morrowind Code Patch (fix 174)")));
    }
    // PlaySoundVP and PlaySound3DVP: the game ignores the volume (patch 103).
    if matches!(name, "playsoundvp" | "playsound3dvp") && literal(args_after(code, name).get(1)).is_none_or(|v| v != 1.0) {
        out.push(("info", format!("{name}: the game plays at full volume whatever the volume given (only the pitch is used) unless the player has the Morrowind Code Patch (fix 103)")));
    }
    // MoveWorld on Z: the unpatched game adds the frame time to the speed instead of scaling (patch 175; cs-ghidra/archive/r34.md).
    if name == "moveworld" && statement_words(code).first().is_some_and(|w| w.text.eq_ignore_ascii_case("z")) {
        out.push(("info", "MoveWorld Z: the unpatched game moves the speed plus the frame time every frame (so faster at a higher frame rate), not the speed per second, unless the player has the Morrowind Code Patch (fix 175)".to_string()));
    }
    // PlayGroup and LoopGroup: the unpatched game plays the group on the lower body alone (its first animation slot; the
    // Code Patch's improved animations ask for all three; cs-ghidra/archive/r37.md 1). Only where it can show: on an NPC's Biped skeleton.
    if matches!(name, "playgroup" | "loopgroup") {
        out.push(("info", format!("{name}: on an NPC the unpatched game plays the group on the lower body only (the legs and hips; the upper body and arms keep what they were doing) unless the player has the Morrowind Code Patch (fix 132); a creature or an object plays it whole")));
    }
    // GetWeaponType with a lockpick or a probe in hand: the unpatched game reads the weapon's type byte from a lockpick's
    // or probe's record too, where it is the 25th character of the item's name (cs-ghidra/archive/r37.md 1, cs-ghidra/archive/r39_settle.md 9 c; patch 158).
    static WEAPON_TYPE: OnceLock<Regex> = OnceLock::new();
    if re(&WEAPON_TYPE, r"(?i)\bgetweapontype\b").is_match(&u) {
        out.push(("info", "GetWeaponType: with a lockpick or a probe in hand, the unpatched game answers a byte of the item's name, not a weapon type: 0 (short blade) for any name of 24 characters or fewer, unless the player has the Morrowind Code Patch (fix 158)".to_string()));
    }
    // GetLevel on a door or a container: the unpatched game answers an actor's level only; the lock's level is the
    // Code Patch's (cs-ghidra/archive/r37.md 1; patch 120). Only where the line names the reference and it is a door or a container.
    static ON_LOCK: OnceLock<Regex> = OnceLock::new();
    if let Some(c) = re(&ON_LOCK, r#"(?i)("[^"]+"|[A-Za-z_]\w*)\s*->\s*getlevel\b"#).captures(code)
        && let Some(kind) = kinds(c[1].trim_matches('"')).filter(|k| matches!(k, b"DOOR" | b"CONT"))
    {
        out.push(("info", format!("{}->GetLevel: {} is a {}; the unpatched game answers an actor's level only, and a lock's level needs the Morrowind Code Patch (fix 120)", &c[1], c[1].trim_matches('"'), if &kind == b"DOOR" { "door" } else { "container" })));
    }
    // RaiseRank and LowerRank: the unpatched game changes the rank in the NPC's base record and marks only the
    // reference changed, and a reference's save carries no rank, so the change is lost when a save is loaded and, until
    // then, reaches every copy of that NPC (cs-ghidra/archive/r52_followups.md 5). The Code Patch changes these (fix 173, cs-ghidra/archive/r34.md).
    if matches!(name, "raiserank" | "lowerrank") {
        let what = if name == "raiserank" { "RaiseRank" } else { "LowerRank" };
        out.push(("info", format!("{what}: the unpatched game changes the rank on the NPC's base record, not on this reference, and does not save it: the change is lost when a save is loaded and, until then, applies to every copy of that NPC; the Morrowind Code Patch changes this function (fix 173). PCRaiseRank and PCLowerRank are the player's own and are kept")));
    }
    for message in faction_reads(code, first, types) {
        out.push(("warning", message));
    }
    for message in square_root_reads(code, first, types, globals) {
        out.push(("warning", message));
    }
    // Arithmetic in an if, elseif or while: converted a second time by the condition reader (r110 §1); the Code Patch
    // does not change it.
    for message in condition_arithmetic(code, first, types) {
        out.push(("warning", message));
    }
    // SetAngle U, V, W: axes the Code Patch adds (patch 143).
    if name == "setangle"
        && let Some(axis) = statement_words(code).first().map(|w| w.text.to_lowercase())
        && matches!(axis.chars().next(), Some('u'..='w'))
    {
        out.push(("info", format!("SetAngle {}: the U, V and W axes come from the Morrowind Code Patch (fix 143); the unpatched game does not turn the object", axis.to_uppercase())));
    }
    out
}

/// A `Choice` line carries more than its buttons: the game reads everything after `Choice` as labels and numbers
/// (cs-ghidra/archive/r10.md 4), so a function on the same line is not run. Only a word that is a function (and not a local) is named.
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

/// How many `elseif`s in one chain before the warning that a very long chain is fragile (no limit was found).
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

/// The first minus in an `if`, `elseif` or `while` condition or a `set`'s value that the CS reads as a sign between two
/// values, as written (`a-1`, `a -1`, `(a)-1`, `1-a`), on `u` (the line with its quoted text blanked). The infix
/// converter's tokenizer (0x401221) ends a word before a `-`, and a `-` glued to the value after it is that value's sign,
/// so such a form compiles in silence to two values and no operator, and the game stops the script with error 5
/// (cs-ghidra/script_compiler.md §7.2; r108_compiler_leftovers §2, over r15 §4). `a - 1` and `a- 1` are right. A minus
/// after a Random is left to the Random notes in `game_bugs` (an expression error or a lost rest of the line).
fn glued_sign(u: &str, first: &str) -> Option<String> {
    static SET_TO: OnceLock<Regex> = OnceLock::new();
    let text = match first {
        // `set x to-1` is `line_checks`' (an empty expression): `to` needs a space after it here.
        "set" => &u[re(&SET_TO, r"(?i)^\s*set\s+.+?\s+to\s").find(u)?.end()..],
        "if" | "elseif" | "while" => u.trim_start().get(first.len()..)?,
        _ => return None,
    };
    let c: Vec<char> = text.replace("->", "  ").chars().collect();
    let word_char = |ch: char| ch.is_alphanumeric() || ch == '_' || ch == '.';
    for i in 0..c.len() {
        if c[i] != '-' || !c.get(i + 1).copied().is_some_and(word_char) {
            continue;
        }
        let Some(j) = c[..i].iter().rposition(|&ch| !ch.is_whitespace() && ch != ',') else { continue };
        // Where the value before the minus starts: its word, or the `(` that pairs with its `)`.
        let start = if c[j] == ')' {
            let mut depth = 0;
            let mut at = j;
            loop {
                match c[at] {
                    ')' => depth += 1,
                    '(' => depth -= 1,
                    _ => {}
                }
                if depth == 0 || at == 0 {
                    break at;
                }
                at -= 1;
            }
        } else if word_char(c[j]) {
            c[..=j].iter().rposition(|&ch| !word_char(ch)).map_or(0, |p| p + 1)
        } else {
            continue;
        };
        let before: String = c[start..=j].iter().collect();
        // A number's exponent (`1e-3`) is not this.
        // TODO.md "A minus glued to a value": how the CS reads `1e-3` in an expression was not read.
        if before.starts_with(|d: char| d.is_ascii_digit()) && before.ends_with(['e', 'E']) {
            continue;
        }
        let lead: String = c[..i].iter().collect();
        if lead.to_lowercase().split(|ch: char| !ch.is_alphanumeric()).any(|w| w == "random") {
            return None;
        }
        let end = c[i + 1..].iter().position(|&ch| !word_char(ch)).map_or(c.len(), |p| i + 1 + p);
        return Some(c[start..end].iter().collect());
    }
    None
}

/// A second `->` on one line, outside quotes (an arrow inside quotes is `line_checks`' warning). The Construction Set
/// splits off only the first as the line's reference; in an `if`, `elseif`, `while` or `set` the infix converter splits
/// the second `b->Fn` into the id as a value of its own and `->Fn`, and that compiles with no message
/// (cs-ghidra/script_compiler.md §9; r108_compiler_leftovers §2, over r11 row 23). In a condition whose comparator
/// comes before the second arrow the game drops the `>`, skips the id and reads the `-` as a sign: the value is negative
/// and read on the line's first reference. In a `set` it is an expression error (5) and the script stops for good.
/// `code` is the line, `u` the same with its quoted text blanked (as many characters).
fn second_arrow(code: &str, u: &str, first: &str) -> Option<String> {
    let c: Vec<char> = code.chars().collect();
    let b: Vec<char> = u.chars().collect();
    let arrows: Vec<usize> = (0..b.len().saturating_sub(1)).filter(|&i| b[i] == '-' && b[i + 1] == '>').collect();
    let (&one, &two) = (arrows.first()?, arrows.get(1)?);
    let word_char = |ch: char| ch.is_alphanumeric() || matches!(ch, '_' | '.' | '-');
    // The id just before an arrow: a quoted span or a run of word characters, as written.
    let id_before = |at: usize| -> String {
        let end = c[..at].iter().rposition(|ch| !ch.is_whitespace()).map_or(0, |p| p + 1);
        let start = if end > 0 && c[end - 1] == '"' {
            c[..end - 1].iter().rposition(|&ch| ch == '"').unwrap_or(0)
        } else {
            c[..end].iter().rposition(|&ch| !word_char(ch)).map_or(0, |p| p + 1)
        };
        c[start..end].iter().collect()
    };
    let id = id_before(two);
    let after = two + 2 + c[two + 2..].iter().take_while(|ch| ch.is_whitespace()).count();
    let function: String = c[after..].iter().take_while(|&&ch| ch.is_alphanumeric() || ch == '_').collect();
    let form = format!("{id}->{function}");
    match first {
        "if" | "elseif" | "while" => {
            let lead: String = b[first.len().min(two)..two].iter().collect::<String>().replace("->", "  ");
            if lead.contains(['=', '<', '>']) {
                Some(format!(
                    "'{form}': a second '->' in a condition: the Construction Set compiles it, but the game skips {id} and reads {function} as a negative value, on the line's first reference ({}): 'player->GetShortBlade > player->GetBluntWeapon' is true for any normal skill; get the value with a set on the line before and compare that variable",
                    id_before(one)
                ))
            } else {
                // TODO.md "A second arrow in a condition": the game's reading of a second arrow before the comparator (or
                // with none) was not read; r108 §2 read one after it.
                Some(format!("'{form}': a second '->' in a condition, before its comparator: the Construction Set compiles it (the id becomes a value of its own), and what the game reads there was not checked; get the value with a set on the line before and compare that variable"))
            }
        }
        "set" => Some(format!("'{form}': a second '->' in a set: the Construction Set compiles it, but the game finds an expression error and stops the script for good; get the value with a set of its own on the line before")),
        // TODO.md "A second arrow in a condition": what the CS does with a second arrow on a statement line was not read.
        _ => Some("a second '->' on one line: the Construction Set splits off only the first as the line's reference (what it does with the second on a line that is not an if, elseif, while or set was not read); put each reference on a line of its own".to_string()),
    }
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
    if let Some(message) = second_arrow(code, &u, first) {
        out.push(message);
    }
    if let Some(form) = glued_sign(&u, first) {
        out.push(format!("'{form}': a minus glued to the value after it, with a value before it, is read as that value's sign, so the Construction Set compiles two values with no operator between them and says nothing; the game finds a value left over (an expression error) and stops the script for good; write a space after the minus, 'a - 1' (and quote an id with a hyphen)"));
    }
    // cs-ghidra/archive/r15.md 4: `->` takes the character before the id without testing it; a '(' there leaves the word empty.
    if let Some(m) = re(&PAREN_GLUED, r"\([A-Za-z_][\w.]*\s*->").find(&u) {
        let id = m.as_str().trim_start_matches('(').trim_end_matches("->").trim();
        out.push(format!("'(' glued to {id} before '->': the Construction Set mis-reads the reference (a stale word is used); write '( {id}->'"));
    }
    let mut seen: HashSet<&str> = HashSet::new();
    for tok in re(&TOKEN_SPLIT, r"->|[\s(),:]+").split(&u) {
        if tok.is_empty() || seen.contains(tok) {
            continue;
        }
        let outside_a_word = !matches!(first, "set" | "if" | "elseif" | "while") && (tok.contains('#') || re(&PLUS_WORD, r"[A-Za-z]\+|\+[A-Za-z]").is_match(tok));
        let bad = outside_a_word
            || tok.chars().any(|c| !c.is_ascii() && c.is_alphabetic())
            || (tok.contains('\'') && tok.chars().any(char::is_alphanumeric))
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
/// `StopScript` naming the script it is in, and a bare name that is another script's local (with what the game does
/// with it: a condition stops the script, a `set` to it stores nothing; cs-ghidra/archive/r108_compiler_leftovers.md 1).
///
/// Not checked here, and why: `set x to x + 1` without parentheses (this compiler, MWEdit's, reads `x + 1`,
/// `GetPos x + 1` and their parenthesized forms into the same bytes, operators by their usual precedence,
/// left to right). That holds for `set` only: the game converts each side of an `if`, `elseif` or `while` a
/// second time, without the parentheses, and those are `condition_arithmetic`'s (cs-ghidra/archive/r110_condition_reconversion.md 1).
/// `mycompanion.` and `RemoteLocalVar` are modder conventions with no engine string (cs-ghidra/archive/r15.md 1a, 1b):
/// the first is covered by the other-script-local warning below, the second by `cs_remote_var`. A region name given
/// to `PositionCell` is `cs_cell_name`, which is told the cell and region lists. The actor-only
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
            // The CS compiles such a name to `V 01 00`, a variable of no script (CS 0x560650); the game's evaluator
            // (0x4790e0) fails a condition on it (error 5) and stops the script, and a `set` to it stores nowhere
            // (0x50554c) (cs-ghidra/archive/r108_compiler_leftovers.md 1). A `set`'s value is not read: a guess
            // (TODO.md "A bare name that is only another script's local").
            let game = if first != "set" {
                "the game stops the script for good when it reads the condition"
            } else if tokens[i - 1].eq_ignore_ascii_case("set") {
                "the game works out the value and stores it nowhere"
            } else {
                "the game probably stops the script for good, as in a condition"
            };
            out.push(format!("{tok} is not declared in this script, another script ({from}) declares it: the CS compiles it as a variable of no script, and {game}; declare it here, or write {from}.{tok}"));
        }
    }
    out
}

fn known() -> &'static HashSet<String> {
    static SET: OnceLock<HashSet<String>> = OnceLock::new();
    SET.get_or_init(|| KNOWN_NAMES.iter().map(|n| String::from_utf8_lossy(n).into_owned()).collect())
}

/// A line without its comment (`;` outside quotes), trimmed.
pub(crate) fn code_of(line: &str) -> &str {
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

/// The unpatched game's script bugs (`game_bugs`) in a dialogue response's result: `locals` the speaker's script's
/// shorts, longs and floats in declaration order (a result reads and sets them by bare name, so their numbers count),
/// `globals` the load order's. The game compiles a result when the line is said, the same as a script, and runs it the
/// same way (cs-ghidra/archive/r37.md 2), so the same bugs bite; a cell's name that no cell has too (`cs_cell_name`, `cells`). Lines
/// are the result's own.
pub fn result_game_bugs(text: &str, locals: &[Vec<String>; 3], globals: &[String], kinds: KindOf, cells: CellNamed<'_>) -> Vec<Finding> {
    let mut place: HashMap<String, usize> = HashMap::new();
    let mut types: HashMap<String, &'static str> = HashMap::new();
    for (names, kind) in locals.iter().zip(["short", "long", "float"]) {
        for (i, n) in names.iter().enumerate() {
            place.entry(n.to_lowercase()).or_insert(i + 1);
            types.entry(n.to_lowercase()).or_insert(kind);
        }
    }
    let known: HashSet<String> = globals.iter().map(|g| g.to_lowercase()).collect();
    let mut found = Vec::new();
    for (i, raw) in text.replace("\r\n", "\n").replace('\r', "\n").split('\n').enumerate() {
        let code = code_of(raw);
        if code.is_empty() {
            continue;
        }
        let low = code.to_lowercase();
        let first = low.split_whitespace().next().map_or("", |w| w.trim_end_matches(','));
        let name = ref_word_re().captures(code).or_else(|| word_re().captures(code)).map(|c| c[1].to_lowercase()).unwrap_or_default();
        for (severity, message) in game_bugs(code, first, &name, &place, &types, &known, kinds) {
            found.push((i + 1, severity, message));
        }
        for message in cs_cell_name(code, &name, cells) {
            found.push((i + 1, "warning", message));
        }
    }
    found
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
    static DOTTED: OnceLock<Regex> = OnceLock::new();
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
    // The id before a `.` in `ref.var` (a script id and the script's own name are filtered by the caller).
    for c in re(&DOTTED, r"(?:^|[^\w.\-])([A-Za-z_]\w*)\.[A-Za-z_]\w*").captures_iter(&blank) {
        let m = c.get(1).expect("id");
        at.push((blank[..m.start()].chars().count(), m.as_str().to_string()));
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
fn cs_placed(code: &str, scope: Scope<'_>, placed: PlacedIn<'_>, kinds: KindOf) -> Vec<String> {
    refid_words(code, scope)
        .into_iter()
        .filter(|id| id.to_lowercase() != scope.own && kinds(id).as_ref() != Some(b"SCPT"))
        .filter(|id| placed(id) == Some(false))
        .map(|id| format!("the Construction Set refuses this: {id} has no reference placed in the world (in the game the whole script stops working when a reference it names is not there)"))
        .collect()
}

/// What a name names in the load order where a function wants a cell's name (`CellNamed`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CellName {
    /// A cell has that name (any case), whatever else does.
    Cell,
    /// No cell has it; a region does.
    Region,
    /// Neither a cell nor a region has it.
    Neither,
}

/// What a cell's name argument names: `None` when the caller cannot tell (no load order). Only `Region` and `Neither`
/// are warned of.
pub type CellNamed<'a> = &'a dyn Fn(&str) -> Option<CellName>;

/// The functions with a cell's name and its place among their arguments: `data.rs`'s `cellid` arguments that are not
/// `cellstring` (GetPCCell and ShowMap take part of a name), less the console's CenterOnCell (COC).
const CELL_ARGUMENTS: [(&str, usize); 4] = [("positioncell", 4), ("placeitemcell", 1), ("aiescortcell", 1), ("aifollowcell", 1)];

/// A cell's name that no cell has (`cells`). `PositionCell`: the Construction Set compiles it, and the game looks for a
/// cell of exactly that name (any case) and does nothing when there is none (cs-ghidra/archive/r15.md 1c, cs-ghidra/archive/r1_compiler.md g14); a region's
/// name works only when a cell has it too. `PlaceItemCell`, `AIEscortCell`, `AIFollowCell`: the Construction Set wants
/// the cell ("Cell %s was not found", cs-ghidra/archive/r1_compiler.md g33, g56). A warning: the compiled bytes are the compiler's.
fn cs_cell_name(code: &str, name: &str, cells: CellNamed<'_>) -> Vec<String> {
    let Some(&(_, at)) = CELL_ARGUMENTS.iter().find(|(f, _)| *f == name) else { return Vec::new() };
    let args = args_after(code, name);
    let Some(cell) = args.get(at).map(|a| a.trim_matches('"')).filter(|c| !c.is_empty()) else { return Vec::new() };
    let what = match cells(cell) {
        Some(CellName::Region) => format!("no cell is named {cell}, it is a region's name"),
        Some(CellName::Neither) => format!("no cell is named {cell}"),
        _ => return Vec::new(),
    };
    if name == "positioncell" {
        vec![format!("{what}: the game ignores this line (it looks for a cell of exactly that name)")]
    } else {
        vec![format!("{what}: the Construction Set refuses this (\"Cell {cell} was not found\")")]
    }
}

/// `check_script_full`, also knowing whether an id has a reference placed (`placed`).
pub fn check_script_placed(text: &str, script_id: &str, globals: &[String], others: &OtherLocals, kinds: KindOf, placed: PlacedIn<'_>) -> Vec<Finding> {
    check_script_refs(text, script_id, globals, others, kinds, placed, &|_| None)
}

/// `check_script_placed`, also knowing whether the base record of an id has a script (`has_script`), for `ref.var`.
pub fn check_script_refs(text: &str, script_id: &str, globals: &[String], others: &OtherLocals, kinds: KindOf, placed: PlacedIn<'_>, has_script: HasScript<'_>) -> Vec<Finding> {
    check_script_start(text, script_id, globals, others, kinds, placed, has_script, &|| false)
}

/// The functions that need an executing reference: a start (global) script has none, and the game does nothing and
/// returns 0 unless the call goes through `ref->` (cs-ghidra/archive/r12.md row 22).
const REF_NEEDING: [&str; 26] = [
    "getdistance", "enable", "disable", "getdisabled", "onactivate", "activate", "lock", "unlock", "getlocked", "additem",
    "removeitem", "drop", "getitemcount", "equip", "setpos", "getpos", "setangle", "getangle", "move", "moveworld", "rotate",
    "rotateworld", "placeatme", "getstartingpos", "getstartingangle", "playgroup",
];

/// What a `while` holds while its body is read: its condition's variables and what the body sets.
struct WhileInfo {
    line: usize,
    vars: HashSet<String>,
    opaque: bool,
    assigned: HashSet<String>,
    returns: bool,
}

/// `check_script_refs`, also knowing whether this script is a start (global) script (`is_start`, asked only when a
/// line calls a function that needs a reference).
#[allow(clippy::too_many_arguments)]
pub fn check_script_start(
    text: &str,
    script_id: &str,
    globals: &[String],
    others: &OtherLocals,
    kinds: KindOf,
    placed: PlacedIn<'_>,
    has_script: HasScript<'_>,
    is_start: &dyn Fn() -> bool,
) -> Vec<Finding> {
    check_script_cells(text, script_id, globals, others, kinds, placed, has_script, is_start, &|_| None)
}

/// `check_script_start`, also knowing what a cell's name argument names (`cells`).
#[allow(clippy::too_many_arguments)]
pub fn check_script_cells(
    text: &str,
    script_id: &str,
    globals: &[String],
    others: &OtherLocals,
    kinds: KindOf,
    placed: PlacedIn<'_>,
    has_script: HasScript<'_>,
    is_start: &dyn Fn() -> bool,
    cells: CellNamed<'_>,
) -> Vec<Finding> {
    static NAMEWORD: OnceLock<Regex> = OnceLock::new();
    static WHILE_WORD: OnceLock<Regex> = OnceLock::new();
    let mut found: Vec<Finding> = Vec::new();
    let mut types: HashMap<String, &'static str> = HashMap::new();
    // Each local's 1-based place among the locals of its type, in declaration order (`game_bugs`).
    let mut place: HashMap<String, usize> = HashMap::new();
    let mut per_kind: HashMap<&'static str, usize> = HashMap::new();
    let mut names_size = 0usize;
    let mut names_warned = false;
    let mut whiles: Vec<WhileInfo> = Vec::new();
    let mut first_return: Option<usize> = None;
    let mut activate_warned = false;
    let mut start: Option<bool> = None;
    let mut told: HashSet<String> = HashSet::new();
    let known_globals: HashSet<String> = globals.iter().map(|g| g.to_lowercase()).collect();
    let mut local: HashMap<String, usize> = HashMap::new();
    // (block, line, seen else, elseifs)
    let mut stack: Vec<(&'static str, usize, bool, usize)> = Vec::new();
    let (mut began, mut ended) = (false, false);
    let mut own = script_id.to_lowercase();
    let normal = text.replace("\r\n", "\n");
    // A lone CR: the Construction Set ends a line at a CR (and a script with LF alone is the case `bare_lf_finding` reports).
    if let Some(at) = normal.find('\r') {
        found.push((normal[..at].matches('\n').count() + 1, "warning", "a lone CR (not followed by LF) in the script text: the CS ends a line at a CR, this checker at an LF; use CRLF".into()));
    }
    // cs-ghidra/archive/r15.md 3: the CS ends a comment at an LF, so a ';' on a CR-only line swallows the CR lines after it.
    if let Some(at) = normal.split('\n').position(|l| l.contains('\r') && l.split('\r').rev().skip(1).any(|part| part.contains(';'))) {
        found.push((at + 1, "warning", "a ';' comment before a CR that is not followed by LF: the CS ends a comment at an LF, so it swallows the lines after it up to the next LF; use CRLF".into()));
    }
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
        for message in line_checks(code) {
            found.push((n, "warning", message));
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
            whiles.clear();
            ended = true;
            continue;
        }
        if let Some(d) = decl_re().captures(code) {
            let var = d[2].to_lowercase();
            if d[1].contains(&d[2]) {
                found.push((n, "warning", format!("{} is part of the word '{}': the CS looks the name up in the line and finds it there, so the variable can never be found (write it with other letters)", &d[2], &d[1])));
            }
            names_size += d[2].len() + 1;
            if names_size >= CS_MAX_NAMES && !names_warned {
                names_warned = true;
                found.push((n, "warning", format!("the local names total {names_size} bytes: the CS keeps {CS_MAX_NAMES} and says 'MAX_VAR_NAMES_SIZE too small'")));
            }
            let kind: &'static str = match d[1].to_lowercase().as_str() {
                "short" => "short",
                "long" => "long",
                _ => "float",
            };
            types.entry(var.clone()).or_insert(kind);
            if !place.contains_key(&var) {
                let k = per_kind.entry(kind).or_insert(0);
                *k += 1;
                place.insert(var.clone(), *k);
            }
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
        for message in cs_expression(code, first, &types, Scope { local: &local, globals: &known_globals, others, own: &own }) {
            found.push((n, "warning", message));
        }
        let lowered = unquoted(code).to_lowercase();
        if let Some(r) = first_return.filter(|r| *r < n)
            && !activate_warned
            && re(&NAMEWORD, r"\bonactivate\b").is_match(&lowered)
        {
            activate_warned = true;
            found.push((n, "info", format!("OnActivate after a possible early 'return' (line {r}): the game keeps the activation until a script reads it, so a run that returns first gets it on a later run")));
        }
        if !matches!(first, "begin" | "end") {
            let in_scope = Scope { local: &local, globals: &known_globals, others, own: &own };
            for word in re(&TOKEN_SPLIT, r"->|[\s(),:]+").split(&lowered) {
                let called = REF_NEEDING.contains(&word) && in_scope.variable(word).is_none();
                let at = lowered.find(word).unwrap_or(0);
                let through_ref = lowered[..at].trim_end().ends_with("->");
                if called && !through_ref && !told.contains(word) && *start.get_or_insert_with(is_start) {
                    told.insert(word.to_string());
                    found.push((n, "info", format!("{word} in a start script with no 'ref->' in front: a global script has no reference of its own, so the game does nothing and it returns 0")));
                }
            }
        }
        let name = ref_word_re()
            .captures(code)
            .or_else(|| word_re().captures(code))
            .map(|c| c[1].to_lowercase())
            .unwrap_or_default();
        for message in cs_axis(code, first, &name) {
            found.push((n, "warning", message));
        }
        for (severity, message) in game_bugs(code, first, &name, &place, &types, &known_globals, kinds) {
            found.push((n, severity, message));
        }
        for message in advice(code, first, &own, &local, &known_globals, others) {
            found.push((n, "warning", message));
        }
        for message in cs_local_shadows(code, first, Scope { local: &local, globals: &known_globals, others, own: &own }) {
            found.push((n, "warning", message));
        }
        for message in cs_placed(code, Scope { local: &local, globals: &known_globals, others, own: &own }, placed, kinds) {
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
                let open = stack.iter().filter(|b| b.0 == kind).count();
                if open >= CS_MAX_NESTING {
                    found.push((n, "warning", format!("'{kind}' {} deep: the Construction Set will not compile more than {CS_MAX_NESTING} nested", open + 1)));
                }
                if kind == "while" {
                    let mut vars = HashSet::new();
                    let mut opaque = false;
                    for m in re(&WHILE_WORD, r"\d[\w.]*|[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?").find_iter(&unquoted(&code[first.len().min(code.len())..])) {
                        let w = m.as_str().to_lowercase();
                        if w.starts_with(|c: char| c.is_ascii_digit()) {
                            continue;
                        }
                        if local.contains_key(&w) || known_globals.contains(&w) || w.contains('.') {
                            vars.insert(w);
                        } else {
                            opaque = true;
                        }
                    }
                    whiles.push(WhileInfo { line: n, vars, opaque, assigned: HashSet::new(), returns: false });
                }
                stack.push((kind, n, false, 0));
                continue;
            }
            "elseif" | "else" => {
                match stack.last_mut() {
                    Some(top) if top.0 == "if" => {
                        if first == "else" && words.len() > 1 {
                            found.push((n, "warning", "'else' with more on the line: the CS reads 'else if (...)' as plain 'else', so the condition is ignored and the branch always runs (and the 'endif' written for it is one too many); write 'elseif'".into()));
                        }
                        if top.2 {
                            found.push((n, "error", format!("'{first}' after 'else'")));
                        } else if first == "else" {
                            top.2 = true;
                        } else {
                            top.3 += 1;
                            if top.3 == ELSEIF_CHAIN {
                                found.push((n, "warning", format!("{ELSEIF_CHAIN} 'elseif's in one chain: very long chains are fragile and hard to read; consider splitting it")));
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
                    if want == "while"
                        && let Some(w) = whiles.pop()
                        && !w.opaque
                        && !w.returns
                        && w.assigned.is_disjoint(&w.vars)
                    {
                        found.push((w.line, "info", "this 'while' body sets none of its condition's variables: a loop runs inside one frame with no limit, so unless it leaves with 'return' the game hangs".into()));
                    }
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
                        for w in &mut whiles {
                            w.assigned.insert(var.clone());
                        }
                        if !var.contains('.') && !local.contains_key(&var) && !known_globals.contains(&var) {
                            found.push((n, "warning", format!("{} is not a local variable or a global", &m[1])));
                        }
                    }
                }
                continue;
            }
            "return" => {
                first_return.get_or_insert(n);
                for w in &mut whiles {
                    w.returns = true;
                }
                continue;
            }
            _ => {}
        }
        if !name.is_empty() && !known().contains(&name) && !KEYWORDS.contains(&name.as_str()) && !local.contains_key(&name) {
            found.push((n, "warning", format!("{name} is not a function the game knows")));
        }
        if let Some(message) = cs_refuses(code, &name) {
            found.push((n, "warning", message));
        }
        for message in cs_more(code, &name) {
            found.push((n, "warning", message));
        }
        let scope = Scope { local: &local, globals: &known_globals, others, own: &own };
        for message in cs_slots(code, &name, scope).into_iter().chain(cs_levlist(code, &name, kinds)).chain(cs_cell_name(code, &name, cells)) {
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
        // Nesting: ten of each is fine, an eleventh is not; ifs and whiles are counted apart.
        let nest = |kind: &str, end: &str, n: usize| format!("{}{}", format!("{kind} ( a == 0 )\n").repeat(n), format!("{end}\n").repeat(n));
        assert!(w(&nest("if", "endif", 10)).is_empty());
        assert_eq!(w(&nest("if", "endif", 11)), vec!["'if' 11 deep: the Construction Set will not compile more than 10 nested".to_string()]);
        assert!(w(&format!("{}{}", nest("if", "endif", 10).replace("endif\n", ""), "while ( a == 0 )\nendwhile\n".to_string() + &"endif\n".repeat(10))).is_empty());
        assert_eq!(w(&nest("while", "endwhile", 11)).len(), 1);
        assert!(w(&nest("while", "endwhile", 10)).is_empty());
        // MessageBox text: 511 bytes compile, 512 do not (the whole line is held to 511 as well: `a_line_of_512`).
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
        assert!(m.iter().any(|f| f.0 == 12 && f.1 == "warning" && f.2.starts_with("'a-1': a minus glued to the value after it")), "{m:?}");
        assert!(!m.iter().any(|f| f.0 >= 13), "{m:?}");
        let body: String = (1..=20).map(|i| format!("elseif ( a == {i} )\n")).collect();
        let chain: Vec<_> = msgs(&format!("begin x\nshort a\nif ( a == 0 )\n{body}endif\nend")).into_iter().filter(|f| f.2.contains("'elseif's in one chain")).collect();
        assert_eq!(chain, vec![(23, "warning".to_string(), "20 'elseif's in one chain: very long chains are fragile and hard to read; consider splitting it".to_string())]);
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
        assert_eq!(m, vec!["state is not declared in this script, another script (their_script) declares it: the CS compiles it as a variable of no script, and the game stops the script for good when it reads the condition; declare it here, or write their_script.state".to_string()]);
        // What the game does with it (r108 1): a condition stops the script, a `set` to it stores nothing.
        for cond in ["if ( 1 )\nelseif ( 1 < state )\nendif", "while ( state )\nendwhile"] {
            let m = w(cond, &theirs);
            assert!(m.iter().any(|x| x.starts_with("state is not declared") && x.contains("stops the script for good when it reads the condition")), "{cond}: {m:?}");
        }
        let target: Vec<_> = w("set state to 1", &theirs).into_iter().filter(|x| x.starts_with("state is not declared")).collect();
        assert_eq!(target, vec!["state is not declared in this script, another script (their_script) declares it: the CS compiles it as a variable of no script, and the game works out the value and stores it nowhere; declare it here, or write their_script.state".to_string()]);
        let value: Vec<_> = w("set a to state + 1", &theirs).into_iter().filter(|x| x.starts_with("state is not declared")).collect();
        assert_eq!(value.len(), 1, "{value:?}");
        assert!(value[0].contains("probably stops the script for good, as in a condition"), "{value:?}");
        let both: Vec<_> = w("set state to state + 1", &theirs).into_iter().filter(|x| x.starts_with("state is not declared")).collect();
        assert_eq!(both.len(), 1, "once a line, as the target: {both:?}");
        assert!(both[0].contains("stores it nowhere"), "{both:?}");
        assert!(w("if ( a == 1 )\nendif", &theirs).is_empty(), "declared here");
        assert!(w("if ( their_script.state == 1 )\nendif", &theirs).is_empty(), "written out");
        assert!(w("if ( state == 1 )\nendif", &none).is_empty(), "no other scripts known");
        assert!(w("player->AddItem state 1", &theirs).is_empty(), "an id argument is not a variable");
    }

    /// The Script Edit findings of `src` (a body between `begin`/`end`, `short a`, `short drink` declared).
    fn body(src: &str, globals: &[&str], others: &OtherLocals, kinds: KindOf) -> Vec<String> {
        let globals: Vec<String> = globals.iter().map(ToString::to_string).collect();
        check_script_full(&format!("begin my_script\nshort a\nshort drink\nfloat fx\n{src}\nend"), "my_script", &globals, others, kinds).into_iter().map(|f| f.2).collect()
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
        assert!(body("if ( Random 300 > 3 )\nendif", &[], &OtherLocals::new(), &|_| None).is_empty());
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
        assert_eq!(refuses("PlaceItem \"x\" 1 2 fx somewhere"), 1);
        assert_eq!(refuses("set a to GetSquareRoot gdrink"), 0, "an expression differs");
        assert_eq!(refuses("player->SetStrength a"), 0);
        assert_eq!(refuses("SetPos z 100"), 0);
        assert_eq!(refuses("SetPos z -1.5"), 0);
        assert_eq!(refuses("Journal \"a\" 10\nPlaceItem \"x\" 1 2 fx 4"), 0);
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
        let said = |id: &str| format!("the Construction Set refuses this: {id} has no reference placed in the world (in the game the whole script stops working when a reference it names is not there)");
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
        // `ref.var`: the id before the dot is looked up too; the script's own name, a script id and Player are not ids.
        assert_eq!(w("set lonely_npc.state to 1"), vec![said("lonely_npc")]);
        assert_eq!(w("if ( lonely_npc.state == 1 )\nendif"), vec![said("lonely_npc")]);
        assert!(w("set placed_npc.state to 1").is_empty());
        assert!(w("set my_script.state to 1").is_empty());
        assert!(w("set Player.state to 1").is_empty());
        assert!(w("MessageBox \"lonely_npc.state\"").is_empty());
        let scripted_id = |src: &str| {
            let text = format!("begin my_script\nshort a\n{src}\nend");
            let kind = |id: &str| (id == "lonely_npc").then_some(*b"SCPT");
            check_script_placed(&text, "my_script", &[], &OtherLocals::new(), &kind, &placed).into_iter().filter(|f| f.2.contains("placed in the world")).count()
        };
        assert_eq!(scripted_id("set lonely_npc.state to 1"), 0, "a script id is not an object");
    }

    /// What a cell's name names: Balmora a cell, the West Gash a region, Ebonheart both, anything else neither.
    fn cell_named(name: &str) -> Option<CellName> {
        Some(match name.to_lowercase().as_str() {
            "balmora" | "ebonheart" => CellName::Cell,
            "west gash" => CellName::Region,
            _ => CellName::Neither,
        })
    }

    #[test]
    fn a_cell_name_no_cell_has() {
        let w = |src: &str| -> Vec<String> {
            let text = format!("begin my_script\nshort a\n{src}\nend");
            check_script_cells(&text, "my_script", &[], &OtherLocals::new(), &|_| None, &|_| None, &|_| None, &|| false, &cell_named)
                .into_iter()
                .filter(|f| f.2.contains("no cell is named"))
                .map(|f| f.2)
                .collect()
        };
        let ignored = |what: &str| format!("{what}: the game ignores this line (it looks for a cell of exactly that name)");
        assert!(w("player->PositionCell 0 0 0 0 \"BALMORA\"").is_empty(), "a cell's name in another case");
        assert_eq!(w("player->PositionCell, 10, 20, 30, 0, \"West Gash\""), vec![ignored("no cell is named West Gash, it is a region's name")]);
        assert_eq!(w("PositionCell 0 0 0 0 Nowhere"), vec![ignored("no cell is named Nowhere")]);
        assert!(w("PositionCell 0 0 0 0 \"Ebonheart\"").is_empty(), "a cell's name and a region's: the cell");
        assert_eq!(
            w("PlaceItemCell gold_001 \"West Gash\" 0 0 0 0"),
            vec!["no cell is named West Gash, it is a region's name: the Construction Set refuses this (\"Cell West Gash was not found\")".to_string()]
        );
        assert_eq!(w("fargoth->AIEscortCell player Nowhere 0 0 0 0").len(), 1);
        assert_eq!(w("AIFollowCell, player, \"West Gash\", 0, 0, 0, 0").len(), 1);
        assert!(w("if ( GetPCCell \"West Gash\" )\nendif\nShowMap \"West Gash\"\nCOC \"West Gash\"").is_empty(), "part of a name, and the console's");
        // No load order: nothing.
        let unknown = check_script("begin my_script\nPositionCell 0 0 0 0 \"West Gash\"\nend", "my_script", &[]);
        assert!(unknown.iter().all(|f| !f.2.contains("no cell is named")), "{unknown:?}");
        // A dialogue result: the same warning, on the result's own line.
        let result = result_game_bugs("Goodbye\r\nplayer->PositionCell 0 0 0 0 \"West Gash\"", &[Vec::new(), Vec::new(), Vec::new()], &[], &|_| None, &cell_named);
        assert_eq!(result, vec![(2, "warning", ignored("no cell is named West Gash, it is a region's name"))]);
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

    /// The findings of `src` (a body, `short a`, `short drink`, `float fx` declared) that hold `needle`.
    fn with(src: &str, needle: &str) -> Vec<String> {
        plain(src).into_iter().filter(|m| m.contains(needle)).collect()
    }

    /// cs-ghidra/archive/r11.md rows 2, 3, 4, 22, 23: what the Construction Set's line reader does to a line.
    #[test]
    fn the_line_reader() {
        let n = |src: &str, needle: &str| with(src, needle).len();
        // Row 2: `;` inside a string.
        assert_eq!(n("MessageBox \"a; b\" \"OK\"", "a ';' inside a string"), 1);
        assert_eq!(n("MessageBox \"a\" \"OK\" ; a note; more", "a ';' inside a string"), 0);
        assert_eq!(n("; \"x;y\"", "a ';' inside a string"), 0);
        // Row 3: a line of 511 characters compiles, 512 does not.
        let line = |text: usize| format!("MessageBox \"{}\" \"OK\"", "x".repeat(text));
        assert_eq!(line(493).len(), 511);
        assert_eq!(n(&line(493), "Line too long"), 0);
        assert_eq!(n(&line(494), "Line too long"), 1);
        // Row 4: leading symbols are dropped.
        assert_eq!(n("_Enable", "at the start of the line"), 1);
        assert_eq!(n("(if ( a == 1 )\nendif", "at the start of the line"), 1);
        assert_eq!(n("\"lonely_npc\"->Disable\n   Disable", "at the start of the line"), 0);
        // Row 22: `->` in a string; row 23: a second `->`.
        assert_eq!(n("MessageBox \"Mark -> Recall\" \"OK\"", "a '->' inside a string"), 1);
        assert_eq!(n("Say \"x.wav\" \"a->b\"", "a '->' inside a string"), 1);
        assert_eq!(n("Player->AddItem gold_001 1", "'->'"), 0);
        assert_eq!(n("if ( a->GetX == b->GetX )\nendif", "a second '->'"), 1);
        assert_eq!(n("if ( a->GetX == 1 )\nendif", "a second '->'"), 0);
        assert_eq!(n("MessageBox \"a->b\" \"OK\"", "a second '->'"), 0, "an arrow in a string is the other warning");
    }

    /// cs-ghidra/archive/r108_compiler_leftovers.md §2 (over r11 row 23): a second `->` compiles; in a condition with the
    /// comparator first the game reads the value as negative on the first reference, in a `set` it stops the script.
    #[test]
    fn a_second_arrow() {
        let all = |src: &str| with(src, "a second '->'");
        let one = |src: &str| {
            let found = all(src);
            assert_eq!(found.len(), 1, "{src}: {found:?}");
            found[0].clone()
        };
        let m = one("if ( player->GetShortBlade > player->GetBluntWeapon )\nendif");
        assert!(m.starts_with("'player->GetBluntWeapon': a second '->' in a condition"), "{m}");
        assert!(m.contains("compiles it") && m.contains("skips player and reads GetBluntWeapon as a negative value, on the line's first reference (player)"), "{m}");
        assert!(!m.contains("fails"), "the old reading (r11 row 23) is gone: {m}");
        for src in ["elseif ( a->GetX == \"b c\"->GetX )", "while ( a->GetX >= 1 + b -> GetX )"] {
            let m = one(&format!("if ( a == 1 )\n{src}\nendif\nif ( a == 1 )\nendif"));
            assert!(m.contains("reads GetX as a negative value, on the line's first reference (a)"), "{m}");
        }
        assert!(one("elseif ( a->GetX == \"b c\"->GetX )").starts_with("'\"b c\"->GetX'"));
        let m = one("if ( a->GetX + b->GetX > 1 )\nendif");
        assert!(m.contains("before its comparator") && m.contains("was not checked") && !m.contains("negative"), "{m}");
        let m = one("set a to player->GetStrength + player->GetAgility");
        assert!(m.starts_with("'player->GetAgility': a second '->' in a set") && m.contains("stops the script for good"), "{m}");
        let m = one("a->StartCombat b->GetX");
        assert!(m.contains("was not read") && !m.contains("stops"), "{m}");
        // One arrow, or the second in quotes, is not this; three arrows give one warning.
        assert!(all("if ( a->GetX == 1 )\nendif").is_empty());
        assert!(all("set a to player->GetStrength").is_empty());
        assert!(all("a->MessageBox \"x->y\" \"OK\"").is_empty());
        assert_eq!(all("if ( a->GetX == b->GetX + c->GetX )\nendif").len(), 1);
        // No double warnings: the condition arithmetic and the glued minus leave the arrows' own minus alone.
        for src in ["if ( player->GetHealth - a > player->GetFatigue )\nendif", "set a to b->GetX - c->GetX", "if ( a->GetX > b->GetX )\nendif"] {
            let found = plain(src);
            assert_eq!(found.iter().filter(|f| f.contains("second '->'")).count(), 1, "{src}: {found:?}");
            assert!(!found.iter().any(|f| f.contains("glued") || f.contains("a second time")), "{src}: {found:?}");
        }
    }

    /// cs-ghidra/archive/r108_compiler_leftovers.md §2 (over r15 4): a minus glued to the value after it between two values;
    /// r15 4: a `(` glued to an id before `->`; and 3: a comment before a lone CR.
    #[test]
    fn r15_glued_words() {
        let n = |body: &str, part: &str| check_script(&format!("begin x\nshort a\n{body}\nend"), "x", &[]).into_iter().filter(|f| f.2.contains(part)).count();
        let hy = "a minus glued to the value after it";
        let form = |body: &str| check_script(&format!("begin x\nshort a\n{body}\nend"), "x", &[]).into_iter().find(|f| f.2.contains(hy)).map(|f| f.2.split('\'').nth(1).unwrap_or("").to_string());
        for (body, shown) in [
            ("set a to a-1", "a-1"),
            ("set a to a -1", "a -1"),
            ("set a to (a)-1", "(a)-1"),
            ("set a to 1-a", "1-a"),
            ("if ( a-1 > 0 )\nendif", "a-1"),
            ("elseif ( a -1 > 0 )", "a -1"),
            ("while ( ( a )-1 > 0 )\nendwhile", "( a )-1"),
            ("if ( 1-a == 0 )\nendif", "1-a"),
            ("if ( saveState -30 )\nendif", "saveState -30"),
            ("if ( KS_Julan->GetAlteration -14 > 0 )\nendif", "GetAlteration -14"),
        ] {
            assert_eq!(form(body).as_deref(), Some(shown), "{body}");
        }
        assert_eq!(n("set a to a-1\nif ( a -1 > 0 )\nendif", hy), 2, "one each line");
        for body in [
            "set a to a - 1",
            "set a to a- 1",
            "set a to -1",
            "set a to a * -1",
            "set a to ( -a )",
            "set a to-1",
            "set a to player->GetItemCount \"a-b\"",
            "set a to 1e-3",
            "if ( a > -1 )\nendif",
            "if ( a- 1 > 0 )\nendif",
            "if ( a == 1 )\nendif",
            "a-1",
        ] {
            assert_eq!(n(body, hy), 0, "{body}");
        }
        // A Random's own notes take a minus after it (`game_bugs`).
        assert_eq!(n("set a to Random 10 -1", hy), 0);
        // No second warning on the same form: the condition arithmetic check does not judge it.
        for body in ["if ( a-1 > 0 )\nendif", "if ( a -1 > 0 )\nendif", "if ( (a)-1 > 0 )\nendif", "if ( 1-a > 0 )\nendif"] {
            assert_eq!(n(body, "converts a condition's arithmetic a second time"), 0, "{body}");
        }
        let paren = "glued to";
        assert_eq!(n("if ( (player->GetItemCount \"x\" > 0) )\nendif", paren), 1);
        assert_eq!(n("if ( ( player->GetItemCount \"x\" > 0) )\nendif", paren), 0);
        assert_eq!(n("if ( player->GetItemCount \"x\" > 0 )\nendif", paren), 0);
        let cr = |text: &str| check_script(text, "", &[]).into_iter().filter(|f| f.2.contains("comment before a CR")).count();
        assert_eq!(cr("begin x\r\nshort a\r; c\rset a to 1\r\nend\r\n"), 1);
        assert_eq!(cr("begin x\r\nshort a\rset a to 1 ; c\r\nend\r\n"), 0, "the comment ends at the CRLF");
        assert_eq!(cr("begin x\r\n; c\r\nend\r\n"), 0);
    }

    /// cs-ghidra/archive/r11.md row 1: a lone CR is seen; the lone LF is `scripts::bare_lf_finding`'s (the checker is also given typed text, which is all LF).
    #[test]
    fn a_lone_cr() {
        let lone = |text: &str| check_script(text, "", &[]).into_iter().filter(|f| f.2.contains("lone CR")).count();
        assert_eq!(lone("begin x\r\nshort a\rset a to 1\r\nend\r\n"), 1);
        assert_eq!(lone("begin x\r\nshort a\r\nend\r\n"), 0);
        assert_eq!(lone("begin x\nshort a\nend\n"), 0, "LF alone is not this warning");
    }

    /// cs-ghidra/archive/r11.md row 15: `else if` is `else`.
    #[test]
    fn else_if() {
        let n = |src: &str| with(src, "'else' with more on the line").len();
        assert_eq!(n("if ( a == 1 )\nelse if ( a == 2 )\nendif\nendif"), 1);
        assert_eq!(n("if ( a == 1 )\nelse\nendif"), 0);
        assert_eq!(n("if ( a == 1 )\nelseif ( a == 2 )\nelse ; if\nendif"), 0);
    }

    /// cs-ghidra/archive/r11.md row 40, 43 and cs-ghidra/archive/r12.md row 34: counts and sizes on a statement.
    #[test]
    fn counts_and_sizes() {
        let pct = |src: &str| plain(src).into_iter().filter(|m| m.contains("'%'")).count();
        assert_eq!(pct("MessageBox \"a %.0f\" a \"OK\""), 0);
        assert_eq!(pct("MessageBox \"hi\" \"OK\""), 0);
        assert_eq!(pct("MessageBox \"50%\" \"OK\""), 1, "a literal % is read as a variable");
        assert_eq!(pct("MessageBox \"%g %g\" a \"OK\""), 1, "two % and one variable");
        assert_eq!(pct("MessageBox \"x\" a \"OK\""), 1, "a variable and no %");
        let ten = format!("MessageBox \"{}\" {}\"OK\"", "%g".repeat(10), "a ".repeat(10));
        assert_eq!(with(&ten, "Max variables of 10").len(), 1);
        let nine = format!("MessageBox \"{}\" {}\"OK\"", "%g".repeat(9), "a ".repeat(9));
        assert!(with(&nine, "'%'").is_empty());
        let say = |len: usize| with(&format!("Say \"v.mp3\" \"{}\"", "x".repeat(len)), "the Say text");
        assert_eq!(say(511).len(), 0);
        assert_eq!(say(512).len(), 1);
        let place = |src: &str| with(src, "places nothing").len();
        assert_eq!(place("PlaceAtPC \"gold_001\" 0 128 0"), 1);
        assert_eq!(place("PlaceAtMe \"gold_001\" -2 128 0"), 1);
        assert_eq!(place("PlaceAtPC \"gold_001\" 1 128 0"), 0);
        assert_eq!(place("PlaceAtPC \"gold_001\" a 128 0"), 0, "a variable is not judged");
    }

    /// cs-ghidra/archive/r11.md rows 34, 31, 33, 20, 21, 38 and cs-ghidra/archive/r12.md rows 4, 5, 6, 8, 9.
    #[test]
    fn expressions() {
        let n = |src: &str, needle: &str| with(src, needle).len();
        // Random / GetArmorType: a literal non-zero integer.
        let lit = "right after it";
        assert_eq!(n("if ( Random 100 > 3 )\nendif\nset a to Random 10", lit), 0);
        assert_eq!(n("if ( Random a > 3 )\nendif", lit), 1);
        assert_eq!(n("if ( Random 0 > 3 )\nendif", lit), 1);
        assert_eq!(n("if ( Random(10) > 3 )\nendif", lit), 1);
        assert_eq!(n("if ( GetArmorType 2 == 1 )\nendif", lit), 0);
        assert_eq!(n("if ( GetArmorType 0 == 1 )\nendif", lit), 0);
        assert_eq!(n("if ( Random 0 == 1 )\nendif", lit), 1);
        assert_eq!(n("if ( GetArmorType a == 1 )\nendif", lit), 1);
        // Integer slots cut a decimal, an exponent or hex; SetDelete takes 0 or 1.
        let cut = "takes a whole number";
        assert_eq!(n("AddItem gold_001 2.5", cut), 1);
        assert_eq!(n("AddItem gold_001 1e3", cut), 1);
        assert_eq!(n("AddItem gold_001 0x10", "reads hex as 0"), 1);
        assert_eq!(n("AddItem gold_001 2\nAddItem gold_001 2.0\nAddItem gold_001 -3", cut), 0);
        assert_eq!(n("Move X 2.5\nPosition 1.5 2 3 4", cut), 0, "a float slot keeps a decimal");
        assert_eq!(n("Move X 0x10", "reads hex as 0"), 1);
        let del = "You need to enter a 1 or 0";
        assert_eq!(n("SetDelete 1\nSetDelete 0", del), 0);
        assert_eq!(n("SetDelete 2", del), 1);
        assert_eq!(n("SetDelete a", del), 1);
        // `set x to-1` and an empty condition.
        let infix = "InfixToPostfix";
        assert_eq!(n("set a to-1", infix), 1);
        assert_eq!(n("set a to -1\nset a to (1)", infix), 0);
        assert_eq!(n("if ( )\nendif", infix), 1);
        assert_eq!(n("if ( a == 1 )\nendif", infix), 0);
        // A parenthesis inside a string on an expression line.
        assert_eq!(n("if ( GetSoundPlaying \"a (b\" == 1 )\nendif", "a parenthesis inside a string"), 1);
        assert_eq!(n("if ( GetSoundPlaying \"a (b)\" == 1 )\nendif", "a parenthesis inside a string"), 0);
        // A comma in an expression (r108 §4): harmless before a space, the script stops when it is glued to the next
        // word or inside a number.
        let comma = "stops the script for good";
        assert_eq!(n("if ( GetDistance, Player < 512 )\nendif\nset a to GetItemCount gold_001, 5", comma), 0);
        assert_eq!(n("set a to GetItemCount \"a,b\"\nPlaySoundVP \"s\", 1, 1\nif ( a == 1, )\nendif", comma), 0);
        assert_eq!(n("if ( GetDistance,Player < 512 )\nendif", "a comma glued to the next word (',Player')"), 1);
        assert_eq!(n("while ( GetDistance ,\"Player\" < 512 )\nendwhile", "a comma glued to the next word (',\"Player\"')"), 1);
        assert_eq!(n("set a to GetItemCount,gold_001", "this set's value (error 5 or 6) and stops the script for good"), 1);
        assert_eq!(n("if ( a > 1,000 )\nendif", "a comma inside a number (1,000): the CS copies it into the compiled expression in silence, and the game fails this condition"), 1);
        assert_eq!(n("set a to 1,5 * b", "a comma inside a number (1,5)"), 1);
        assert_eq!(n("if ( a > 1,000,000 )\nendif", comma), 1, "one warning a line");
        // Division by a literal zero.
        let zero = "division by a literal 0";
        assert_eq!(n("set a to 5 / 0\nset a to 5 / 0.0\nif ( a / 0 > 1 )\nendif", zero), 3);
        assert_eq!(n("set a to 5 / 0.5\nset a to 5 / 2\nset a to 5 / a", zero), 0);
        // One comparator.
        let two = "a second comparator";
        assert_eq!(n("if ( a < 1 < 2 )\nendif", two), 1);
        assert_eq!(n("if ( a >= 1 )\nendif\nif ( a != 1 )\nendif\nif ( player->GetItemCount \"x\" > 0 )\nendif", two), 0);
        // A float against a literal a 32-bit float does not hold.
        let eq = "32-bit float";
        assert_eq!(n("if ( fx == 0.1 )\nendif", eq), 1);
        assert_eq!(n("if ( 0.1 != fx )\nendif", eq), 1);
        assert_eq!(n("if ( fx == 0.5 )\nendif\nif ( a == 0.1 )\nendif\nif ( fx >= 0.1 )\nendif\nif ( fx == 1 )\nendif", eq), 0);
        // Journal in a condition.
        let journal = "Don't use Journal";
        assert_eq!(n("if ( Journal \"x\" 1 )\nendif", journal), 1);
        assert_eq!(n("Journal \"x\" 10\nif ( GetJournalIndex \"x\" == 1 )\nendif", journal), 0);
        // A short or a long set to a literal that does not fit.
        assert_eq!(n("set a to 40000", "a short holds"), 1);
        assert_eq!(n("set a to -32769", "a short holds"), 1);
        assert_eq!(n("set a to 32767\nset a to -32768\nset fx to 100000", "holds"), 0);
        let long = |src: &str| check_script(&format!("begin x\nlong b\n{src}\nend"), "x", &[]).into_iter().filter(|f| f.2.contains("a long holds")).count();
        assert_eq!(long("set b to 2147483648"), 1);
        assert_eq!(long("set b to 2147483647"), 0);
    }

    /// cs-ghidra/archive/r11.md row 5: an unquoted word with an accented letter or a `#`.
    #[test]
    fn words_that_need_quotes() {
        let q = |src: &str| with(src, "needs quotes").len();
        assert_eq!(q("AddTopic \u{c9}xito"), 1);
        assert_eq!(q("AddTopic a#b"), 1);
        assert_eq!(q("AddTopic a+b"), 1);
        assert_eq!(q("AddTopic \"\u{c9}xito\"\nAddTopic Caius_Cosades"), 0);
    }

    /// cs-ghidra/archive/r11.md rows 26 and 27: a name inside its own keyword; the 4096-byte name block.
    #[test]
    fn local_names() {
        let part = |src: &str| check_script(&format!("begin x\n{src}\nend"), "x", &[]).into_iter().filter(|f| f.2.contains("is part of the word")).count();
        assert_eq!(part("short s\nlong l\nfloat f\nshort ort"), 4);
        assert_eq!(part("short S\nshort count\nfloat ff\nlong m"), 0);
        let block = |n: usize| -> usize {
            let decls: String = (0..n).map(|i| format!("short v{i:030}\n")).collect();
            check_script(&format!("begin x\n{decls}end"), "x", &[]).into_iter().filter(|f| f.2.contains("MAX_VAR_NAMES_SIZE")).count()
        };
        assert_eq!(block(127), 0, "127 names of 31 characters, 4064 bytes");
        assert_eq!(block(128), 1, "4096 bytes");
        assert_eq!(block(140), 1, "once");
    }

    /// cs-ghidra/archive/r12.md rows 22, 29, 14, 21: the info findings.
    #[test]
    fn info_findings() {
        let run = |src: &str, start: bool| -> Vec<String> {
            check_script_start(&format!("begin my_script\nshort a\n{src}\nend"), "my_script", &[], &OtherLocals::new(), &|_| None, &|_| None, &|_| None, &|| start)
                .into_iter()
                .filter(|f| f.1 == "info")
                .map(|f| f.2)
                .collect()
        };
        // OnActivate after a possible early return.
        assert_eq!(run("if ( a == 1 )\nreturn\nendif\nif ( OnActivate == 1 )\nendif", false).len(), 1);
        assert_eq!(run("if ( OnActivate == 1 )\nendif\nif ( a == 1 )\nreturn\nendif", false).len(), 0);
        assert_eq!(run("if ( a == 1 )\nendif\nif ( OnActivate == 1 )\nendif", false).len(), 0);
        // A while whose body sets none of its condition's variables.
        assert_eq!(run("while ( a < 5 )\nAddItem gold_001 1\nendwhile", false).len(), 1);
        assert_eq!(run("while ( a < 5 )\nset a to a + 1\nendwhile", false).len(), 0);
        assert_eq!(run("while ( a < 5 )\nif ( a == 1 )\nreturn\nendif\nendwhile", false).len(), 0, "a way out");
        assert_eq!(run("while ( GetItemCount gold_001 > 0 )\nPlayer->RemoveItem gold_001 1\nendwhile", false).len(), 0, "a function can change it");
        assert_eq!(run("while ( a < 5 )\nwhile ( a < 3 )\nset a to a + 1\nendwhile\nendwhile", false).len(), 0);
        // A start script calling a function that needs a reference, once.
        assert_eq!(run("if ( GetDistance Player < 10 )\nendif", true).len(), 1);
        assert_eq!(run("Disable\nDisable", true).len(), 1);
        assert_eq!(run("Player->Disable\n\"x\"->Enable", true).len(), 0);
        assert_eq!(run("Disable", false).len(), 0, "not a start script");
        assert_eq!(run("MessageBox \"Disable\"", true).len(), 0);
    }

    /// r22 section 5: the CS's console keywords and their aliases are functions the game knows; `TA` is not one.
    #[test]
    fn console_keywords_are_known() {
        let text = "begin t\nToggleStats\nTST\nShowVars\nTAI\nBetaComment\nCreateMaps\nOutputObjCounts\nHelp\nTA\nend\n";
        let said: Vec<String> = msgs(text).into_iter().filter(|m| m.2.contains("not a function the game knows")).map(|m| m.2).collect();
        assert_eq!(said, vec!["ta is not a function the game knows".to_string()], "{said:?}");
    }

    /// Bugs of the unpatched game (the Morrowind Code Patch's fixes 103, 141, 143; cs-ghidra/archive/r32.md) and the one no patch is
    /// named for, Random under 256 in a condition (cs-ghidra/archive/r58_open.md 30), whose message does not mention the Code Patch.
    #[test]
    fn unpatched_game_bugs() {
        let said = |body: &str| -> Vec<(String, String)> {
            let kinds = |id: &str| (id.eq_ignore_ascii_case("gold_001")).then_some(*b"MISC");
            check_script_full(&format!("begin t\n{body}\nend\n"), "t", &["gvar".to_string()], &OtherLocals::new(), &kinds)
                .into_iter()
                .filter(|f| f.2.contains("Code Patch") || f.2.contains("under 256 in"))
                .map(|f| (f.1.to_string(), f.2))
                .collect()
        };
        assert_eq!(said("if ( Random 256 > 3 )\nendif").len(), 1, "a multiple of 256 in a condition");
        assert_eq!(said("set a to Random 512").first().map(|f| f.0.as_str()), Some("warning"));
        assert!(said("set a to Random 255").is_empty() && said("set a to Random 100").is_empty());
        for src in ["if ( Random 100 < 50 )\nendif", "while ( ( Random 10 ) > 3 )\nendwhile"] {
            assert!(said(src).iter().any(|f| f.0 == "warning" && f.1.contains("under 256")), "{src}");
        }
        assert!(said("if ( 50 > Random 100 )\nendif").is_empty(), "nothing follows it");
        // r69 §Random: in a set, what follows a Random under 256 is lost too; with nothing after it, nothing to say.
        let set = said("set a to Random 10 + 5");
        assert!(set.len() == 1 && set[0].0 == "warning" && set[0].1.contains("under 256 in a set"), "{set:?}");
        assert!(said("set a to ( Random 10 )").is_empty(), "nothing follows it");
        // r69 §Random: not the first value, the values before it are left over with it: the script stops.
        for src in ["set a to 5 + Random 10", "set a to ( b * 2 ) + Random 10 * 3", "set a to -Random 10", "set a to 5 + ( Random 10 )"] {
            let f = said(src);
            assert!(f.len() == 1 && f[0].0 == "warning" && f[0].1.contains("not its first value") && f[0].1.contains("stops the script"), "{src}: {f:?}");
        }
        assert!(said("set a to 5 + Random 300").is_empty() && said("set a to b + Random 70").iter().all(|f| !f.1.contains("not its first")), "two bytes, or a letter's 4");
        // A letter maximum's high byte becomes 4 in a set, so nothing after it is lost: only the roll is warned of.
        let wide = said("set a to Random 70 + 5");
        assert!(wide.len() == 1 && wide[0].1.contains("1093"), "{wide:?}");
        assert!(said("set a to Random 300 + 5").is_empty(), "300 is two bytes");
        // r69 §Random: these maxima roll 0 to N + 1023 unpatched; their neighbors do not.
        for v in [65, 66, 68, 70, 71, 76, 77, 79, 82, 83, 84] {
            let f = said(&format!("set a to Random {v}"));
            assert!(f.len() == 1 && f[0].0 == "warning" && f[0].1.contains(&format!("0 to {}", v + 1023)) && f[0].1.contains("fix 141"), "{v}: {f:?}");
        }
        assert!(said("set a to Random 70")[0].1.contains("rolls 0 to 1093") && said("set a to Random 70")[0].1.contains("not 0 to 69"));
        for v in [64, 67, 69, 72, 75, 78, 80, 81, 85, 300, 323] {
            assert!(said(&format!("set a to Random {v}")).is_empty(), "{v}");
        }
        // r74 §2 5: a larger maximum with such a low byte and a high byte under 0x20 rolls 0 to 1023 + the low byte.
        let wide = said("set a to Random 321");
        assert!(wide.len() == 1 && wide[0].1.contains("rolls 0 to 1088") && wide[0].1.contains("not 0 to 320"), "{wide:?}");
        let last = said("set a to Random 8020"); // 0x1F54, T
        assert!(last.len() == 1 && last[0].1.contains("rolls 0 to 1107") && last[0].1.contains("not 0 to 8019"), "{last:?}");
        // A high byte of 4 already rolls right (0x441 = 1089 rolls 0 to 1088); 0x20 and up (8192 on) are left alone.
        for v in [1089, 8257, 8276, 12353] {
            assert!(said(&format!("set a to Random {v}")).is_empty(), "{v}");
        }
        let both = said("if ( Random 70 > 3 )\nendif");
        assert!(both.len() == 2 && both.iter().any(|f| f.1.contains("1093")) && both.iter().any(|f| f.1.contains("in an if or while")), "{both:?}");
        // The 65th float, set to an expression with a global or an object id: info; the 64th, or a plain number: nothing.
        let decls: String = (1..=66).map(|i| format!("float f{i}\n")).collect();
        let hit = said(&format!("{decls}set f65 to gvar + 1"));
        assert!(hit.len() == 1 && hit[0].0 == "info" && hit[0].1.contains("local number 65"), "{hit:?}");
        assert_eq!(said(&format!("{decls}set f66 to ( GetItemCount gold_001 )")).len(), 1, "an object id");
        assert!(said(&format!("{decls}set f64 to gvar + 1")).is_empty(), "the 64th");
        assert!(said(&format!("{decls}set f65 to f1 + 1")).is_empty(), "only locals");
        let shorts: String = (1..=65).map(|i| format!("short s{i}\n")).collect();
        assert!(said(&format!("{shorts}float x\nset x to gvar")).is_empty(), "x is the first float");
        // PlaySoundVP / PlaySound3DVP: the volume is ignored.
        assert_eq!(said("PlaySoundVP \"Heart\" 0.5 1.0").len(), 1);
        assert_eq!(said("PlaySound3DVP \"Heart\" 1.0 0.8").len(), 0, "full volume: nothing lost");
        assert_eq!(said("PlaySound \"Heart\"").len(), 0);
        // A global script's local read through its id: info; written: nothing; through a non-script id: nothing.
        let kinds = |id: &str| match id.to_lowercase().as_str() { "gkeep" => Some(*b"SCPT"), "gold_001" => Some(*b"MISC"), _ => None };
        let r = |body: &str| -> usize {
            check_script_full(&format!("begin t\nlong x\n{body}\nend\n"), "t", &[], &OtherLocals::new(), &kinds).into_iter().filter(|f| f.2.contains("global script's local")).count()
        };
        assert_eq!(r("set x to gkeep.kept"), 1);
        assert_eq!(r("if ( gkeep.kept == 1 )\nendif"), 1);
        assert_eq!(r("set gkeep.kept to 3"), 0, "a write works");
        assert_eq!(r("set gkeep.kept to gkeep.other"), 1, "a read on the right of a remote write");
        assert_eq!(r("set x to someone.kept"), 0);
        // AddItem of a levelled list.
        let lev = |id: &str| match id.to_lowercase().as_str() { "random_gold" => Some(*b"LEVI"), "gold_001" => Some(*b"MISC"), _ => None };
        let a = |body: &str| check_script_full(&format!("begin t\n{body}\nend\n"), "t", &[], &OtherLocals::new(), &lev).into_iter().filter(|f| f.2.contains("levelled list")).count();
        assert_eq!(a("player->AddItem random_gold 1"), 1);
        assert_eq!(a("player->AddItem gold_001 1"), 0);
        // MoveWorld on Z only.
        assert_eq!(said("MoveWorld Z 50").len(), 1);
        assert_eq!(said("MoveWorld X 50").len(), 0);
        // SetAngle U/V/W.
        assert_eq!(said("SetAngle W 90").len(), 1);
        assert_eq!(said("SetAngle Z 90").len(), 0);
        // RaiseRank and LowerRank: not saved in the unpatched game (cs-ghidra/archive/r52_followups.md 5); PCRaiseRank is not.
        assert_eq!(said("\"fargoth\"->RaiseRank").len(), 1);
        assert_eq!(said("LowerRank").len(), 1);
        assert_eq!(said("PCRaiseRank \"Fighters Guild\"").len(), 0);
        // PlayGroup and LoopGroup: the lower body alone in the unpatched game (cs-ghidra/archive/r37.md 1).
        assert_eq!(said("PlayGroup idle3 1").len(), 1);
        assert_eq!(said("\"fargoth\"->LoopGroup idle4 2").len(), 1);
        // GetWeaponType: a lockpick's or probe's name read as its type (fix 158).
        assert_eq!(said("set a to player->GetWeaponType").len(), 1);
        // GetLevel on a door or a container: the lock's level is the patch's (fix 120); on anything else, nothing.
        let lock = |body: &str| {
            let kinds = |id: &str| match id.to_lowercase().as_str() { "ex_door" => Some(*b"DOOR"), "chest_a" => Some(*b"CONT"), "fargoth" => Some(*b"NPC_"), _ => None };
            check_script_full(&format!("begin t\nshort a\n{body}\nend\n"), "t", &[], &OtherLocals::new(), &kinds).into_iter().filter(|f| f.2.contains("fix 120")).count()
        };
        assert_eq!(lock("set a to ex_door->GetLevel"), 1);
        assert_eq!(lock("set a to \"chest_a\"->GetLevel"), 1);
        assert_eq!(lock("set a to fargoth->GetLevel"), 0);
        assert_eq!(lock("set a to GetLevel"), 0);
        // A dialogue result: the same notes, numbered by the speaker's locals and on the result's own lines (cs-ghidra/archive/r37.md 2).
        let floats: Vec<String> = (1..=66).map(|i| format!("f{i}")).collect();
        let locals = [Vec::new(), Vec::new(), floats];
        let none = |_: &str| None;
        let got = result_game_bugs("Goodbye\r\nset f65 to gvar + 1\r\nset f3 to Random 512", &locals, &["gvar".to_string()], &none, &|_| None);
        assert_eq!(got.iter().map(|f| (f.0, f.1)).collect::<Vec<_>>(), vec![(2, "info"), (3, "warning")], "{got:?}");
        assert!(result_game_bugs("set f65 to gvar", &[Vec::new(), Vec::new(), Vec::new()], &["gvar".to_string()], &none, &|_| None).is_empty(), "no speaker's script: f65 is no local, nothing");
    }
    /// cs-ghidra/archive/r108_compiler_leftovers.md §3: GetFactionReaction and GetPCFacRep in any expression, GetPCRank and
    /// PCExpelled with no faction in one.
    #[test]
    fn faction_reads_in_an_expression() {
        let said = |body: &str| -> Vec<(usize, String, String)> {
            check_script_full(&format!("begin t\nshort a\n{body}\nend\n"), "t", &[], &OtherLocals::new(), &|_| None)
                .into_iter()
                .filter(|f| f.2.contains("inside an expression"))
                .map(|f| (f.0, f.1.to_string(), f.2))
                .collect()
        };
        // GetFactionReaction and GetPCFacRep: in an if, elseif, while or set, with factions or not.
        for src in [
            "if ( GetFactionReaction \"Fighters Guild\" \"Mages Guild\" > 0 )\nendif",
            "set a to GetFactionReaction \"Fighters Guild\", \"Mages Guild\"",
            "while ( GetPCFacRep \"Fighters Guild\" < 10 )\nendwhile",
            "if ( a == 1 )\nelseif ( player->GetPCFacRep > 3 )\nendif",
            "set a to GetPCFacRep + 1",
        ] {
            let got = said(src);
            assert_eq!(got.len(), 1, "{src}: {got:?}");
            assert_eq!(got[0].1, "warning", "{src}");
            assert!(got[0].2.contains("Code Patch does not change"), "{src}");
        }
        assert!(said("if ( GetPCFacRep \"Fighters Guild\" > 1 )\nendif")[0].2.starts_with("GetPCFacRep in an if:"));
        assert!(said("set a to GetFactionReaction \"A\" \"B\"")[0].2.starts_with("GetFactionReaction in a set's value:"));
        // GetPCRank and PCExpelled: only with no faction; a bare `if ( GetPCRank )` too.
        for src in ["if ( GetPCRank )\nendif", "if ( GetPCRank >= 3 )\nendif", "set a to PCExpelled", "while ( ( PCExpelled ) == 1 )\nendwhile", "set a to player->GetPCRank + 1"] {
            let got = said(src);
            assert_eq!(got.len(), 1, "{src}: {got:?}");
            assert!(got[0].2.contains("with no faction") && got[0].2.contains("error 6"), "{src}");
        }
        for src in [
            "if ( GetPCRank \"Fighters Guild\" >= 3 )\nendif",
            "if ( GetPCRank, \"Fighters Guild\" >= 3 )\nendif",
            "set a to PCExpelled Redoran",
            "if ( PCExpelled \"Mages Guild\" == 0 )\nendif",
        ] {
            assert!(said(src).is_empty(), "{src}: a faction named works");
        }
        // Not an expression: a statement, a MessageBox's text, a quoted word; and each function once a line.
        for src in ["GetPCRank", "GetPCFacRep \"Fighters Guild\"", "MessageBox \"GetPCFacRep\"", "if ( a == 1 ) ; GetPCRank\nendif", "set a to \"GetPCRank\""] {
            assert!(said(src).is_empty(), "{src}");
        }
        // A quoted faction does not hide what comes after it.
        assert_eq!(said("if ( GetPCRank \"Fighters Guild\" > PCExpelled )\nendif").len(), 1);
        assert_eq!(said("if ( GetPCFacRep \"A\" > GetPCFacRep \"B\" )\nendif").len(), 1);
        // A local of the same name is the local.
        let own = check_script_full("begin t\nshort getpcrank\nshort a\nif ( getpcrank > 1 )\nendif\nend\n", "t", &[], &OtherLocals::new(), &|_| None);
        assert!(!own.iter().any(|f| f.2.contains("inside an expression")), "{own:?}");
        // A dialogue result: the same warnings, on its own lines.
        let none = |_: &str| None;
        let got = result_game_bugs("Goodbye\r\nif ( GetPCRank > 2 )\r\nendif\r\nset a to GetPCFacRep Redoran", &[vec!["a".to_string()], Vec::new(), Vec::new()], &[], &none, &|_| None);
        let lines: Vec<usize> = got.iter().filter(|f| f.2.contains("inside an expression")).map(|f| f.0).collect();
        assert_eq!(lines, vec![2, 4], "{got:?}");
    }
    /// cs-ghidra/archive/r108_compiler_leftovers.md §3: GetSquareRoot in an expression takes only a local of 0 or more; with a
    /// parenthesis, the root of the first value in it alone. The CS compiles every form in silence.
    #[test]
    fn square_root_reads_in_an_expression() {
        let said = |body: &str| -> Vec<(usize, String, String)> {
            check_script_full(&format!("begin t\nfloat r\nfloat luck\n{body}\nend\n"), "t", &["gx".to_string()], &OtherLocals::new(), &|_| None)
                .into_iter()
                .filter(|f| f.2.starts_with("GetSquareRoot"))
                .map(|f| (f.0, f.1.to_string(), f.2))
                .collect()
        };
        // A local: nothing to say, in a set, an if, an elseif or a while, and with arithmetic after it.
        for src in ["set r to GetSquareRoot luck", "set r to GetSquareRoot luck + 1", "if ( GetSquareRoot luck > 2 )\nendif", "while ( 2 * GetSquareRoot luck < 9 )\nendwhile", "set r to GetSquareRoot, luck"] {
            assert!(said(src).is_empty(), "{src}: {:?}", said(src));
        }
        // Anything else: a warning that says what it is and that the script stops.
        for (src, what) in [
            ("set r to GetSquareRoot 16", "a number is not a local"),
            ("set r to GetSquareRoot gx", "gx is a global"),
            ("if ( GetSquareRoot player.luck > 2 )\nendif", "player.luck is another record's variable"),
            ("set r to GetSquareRoot player->GetLuck", "player->GetLuck is a reference's function"),
            ("set r to GetSquareRoot GetLuck", "GetLuck is a function"),
            ("set r to GetSquareRoot nobody", "nobody is no local of this script"),
            ("set r to GetSquareRoot -luck", "a signed value"),
            ("set r to GetSquareRoot", "there is no value after it"),
        ] {
            let got = said(src);
            assert_eq!(got.len(), 1, "{src}: {got:?}");
            assert_eq!(got[0].1, "warning", "{src}");
            assert!(got[0].2.contains(what) && got[0].2.contains("stops the script for good") && got[0].2.contains("short, long or float local of 0 or more"), "{src}: {}", got[0].2);
        }
        assert!(said("set r to GetSquareRoot 16")[0].2.starts_with("GetSquareRoot in a set's value: the CS compiles it"));
        // A parenthesis: the root of the first value alone, the rest worked out on it (Tamriel Rebuilt's line).
        let got = said("set r to GetSquareRoot ( ( luck / 10 ) + 1 )");
        assert_eq!(got.len(), 1, "{got:?}");
        assert!(got[0].2.starts_with("GetSquareRoot with a parenthesis in a set's value:") && got[0].2.contains("the first value in it, luck, alone") && got[0].2.contains("not the root of the whole"), "{}", got[0].2);
        let got = said("if ( GetSquareRoot ( gx ) > 1 )\nendif");
        assert!(got.len() == 1 && got[0].2.contains("gx is a global") && got[0].2.contains("stops the script"), "{got:?}");
        assert_eq!(said("set r to GetSquareRoot(luck)").len(), 1, "a parenthesis glued to the name");
        // Not an expression, quoted, a comment; a local of the name is the local; once a line.
        for src in ["GetSquareRoot 16", "MessageBox \"GetSquareRoot 16\"", "set r to luck ; GetSquareRoot 16", "set r to \"GetSquareRoot\""] {
            assert!(said(src).is_empty(), "{src}: {:?}", said(src));
        }
        let own = check_script_full("begin t\nfloat getsquareroot\nfloat r\nset r to getsquareroot\nend\n", "t", &[], &OtherLocals::new(), &|_| None);
        assert!(!own.iter().any(|f| f.2.starts_with("GetSquareRoot")), "{own:?}");
        assert_eq!(said("set r to GetSquareRoot 4 + GetSquareRoot 9").len(), 1);
        // A dialogue result: the same warning on its own line.
        let got = result_game_bugs("Goodbye\r\nset r to GetSquareRoot 16", &[Vec::new(), Vec::new(), vec!["r".to_string()]], &[], &|_| None, &|_| None);
        assert_eq!(got.iter().filter(|f| f.2.starts_with("GetSquareRoot")).map(|f| f.0).collect::<Vec<_>>(), vec![2], "{got:?}");
    }
    /// cs-ghidra/archive/r110_condition_reconversion.md §1: arithmetic in an if, elseif or while is converted a second time
    /// by the game; the table's three classes (a, b locals; f, g globals; GetHealth a function).
    #[test]
    fn condition_arithmetic_as_the_game() {
        let said = |cond: &str| -> Vec<String> {
            check_script_full(&format!("begin t\nshort a\nshort b\nfloat x\nif ( {cond} )\nendif\nend\n"), "t", &["f".to_string(), "g".to_string()], &OtherLocals::new(), &|_| None)
                .into_iter()
                .filter(|m| m.2.contains("converts a condition's arithmetic"))
                .map(|m| m.2)
                .collect()
        };
        let right = [
            "a + 1 > 2", "a - 1 > 2", "a * 2 > 2", "a / 2 > 2", "f + 1 > 2", "f - 1 > 2", "f * 2 > 2", "f / 2 > 2", "1 + f > 2", "5 - f > 2",
            "-f > 2", "-5 < a", "a + f > 2", "f + g > 2", "f * g > 2", "GetHealth + 1 > 2", "a * 2 / 2 > 2", "a == 1", "player->GetHealth - 1 > 0",
        ];
        for cond in right {
            assert!(said(cond).is_empty(), "{cond}: {:?}", said(cond));
        }
        let wrong = [
            ("a - b > 2", "works out -a instead"),
            ("f - a > 2", "works out -f instead"),
            ("a * 2 + 1 > 2", "works out a + ( 2 * 1 ) instead"),
            ("( a + 1 ) * 2 > 2", "works out a + ( 1 * 2 ) instead"),
            ("f / 2 + g > 2", "works out f + ( 2 / g ) instead"),
            ("a - 1 - 1 > 2", "works out a - ( 1 - 1 ) instead"),
            ("a / 2 / 2 > 2", "works out a / ( 2 / 2 ) instead"),
            ("a * 3 / 2 > 2", "works out a * ( 3 / 2 ) instead"),
            ("( GetDisposition / 2 ) + player->GetSpeechcraft >= 50", "works out GetDisposition + ( 2 / player->GetSpeechcraft ) instead"),
        ];
        for (cond, reading) in wrong {
            let got = said(cond);
            assert!(got.len() == 1 && got[0].contains(reading) && got[0].contains("a wrong answer with no error") && got[0].contains("work it out with a set on the line before"), "{cond}: {got:?}");
        }
        for cond in ["a + b > 2", "a * b > 2", "f + a > 2", "1 + a > 2", "5 - a > 2", "-a > 2", "a - f > 2", "f - g > 2", "a - 2 * 3 > 2"] {
            let got = said(cond);
            assert!(got.len() == 1 && got[0].contains("stops the script for good") && got[0].contains("work it out with a set on the line before"), "{cond}: {got:?}");
        }
        // The message: which line part, the place, no fix number, OpenMW not covered.
        let m = &said("a + b > 2")[0];
        assert!(m.starts_with("a + b in an if:") && m.contains("does not change this") && m.contains("OpenMW") && !m.contains("fix "), "{m}");
        // Either side; elseif and while too; set is right; a float local's reorder of a whole-number division is the same.
        assert_eq!(said("5 < a + b").len(), 1);
        assert_eq!(said("a + b > f - g").len(), 2);
        assert!(said("x * 2 / 2 > 1").is_empty());
        let lines = |body: &str| check_script_full(&format!("begin t\nshort a\nshort b\n{body}\nend\n"), "t", &[], &OtherLocals::new(), &|_| None).into_iter().filter(|m| m.2.contains("converts a condition's arithmetic")).map(|m| (m.0, m.2)).collect::<Vec<_>>();
        let got = lines("if ( a == 1 )\nelseif ( a + b > 1 )\nendif\nwhile ( a - b < 3 )\nset a to a + 1\nendwhile\nset a to a + b");
        assert_eq!(got.iter().map(|g| g.0).collect::<Vec<_>>(), vec![5, 7], "{got:?}");
        assert!(got[0].1.contains("in an elseif") && got[1].1.contains("in a while"), "{got:?}");
        // A Random is left to its own notes; ref.var is not judged; a glued minus is the CS's own quirk.
        assert!(said("Random 100 + a > 2").is_empty() && said("gkeep.kept + a > 2").is_empty() && said("a + b-1 > 2").is_empty() && said("a -b > 2").is_empty());
        assert!(said("player->GetHealth - a > player->GetFatigue").is_empty(), "a second arrow: r108 §2");
        // A dialogue result: the speaker's locals.
        let locals = [vec!["a".to_string(), "b".to_string()], Vec::new(), Vec::new()];
        let got = result_game_bugs("if ( a + b > 1 )\r\nGoodbye\r\nendif", &locals, &[], &|_| None, &|_| None);
        assert!(got.len() == 1 && got[0].0 == 1 && got[0].1 == "warning" && got[0].2.contains("stops the script"), "{got:?}");
        assert!(result_game_bugs("if ( a + b > 1 )\r\nendif", &[Vec::new(), Vec::new(), Vec::new()], &[], &|_| None, &|_| None).is_empty(), "no speaker's locals: a + b are globals or functions, which work");
    }
}
