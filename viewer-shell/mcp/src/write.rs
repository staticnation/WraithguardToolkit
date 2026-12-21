//! The tools that write (Phase 3): `apply_sort`, `restore_backup`, `append_user_rule`. No MCP
//! types here, as in `engine`.
//!
//! Every write is two calls. Without `confirm_token` the tool writes nothing and answers with the
//! diff of each file it would change and a token; with that token it writes, after working the
//! change out again and finding the same token. The token hashes the tool, its arguments, what
//! each file would hold and the size and modified time of every file it would touch, with a
//! secret drawn when the server starts: a file changed since the dry run, other arguments or a
//! token from another run of the server all fail the write. One write (or merge) at a time.
//! The files are written by the cores' own writers, so each keeps its `.bak-<stamp>` copy.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::sync::atomic::{AtomicBool, Ordering};

use schemars::JsonSchema;
use serde::Serialize;
use sha2::{Digest, Sha256};

use crate::engine::{self, Capped, Config, capped};

// ------------------------------------------------------------------ the clock

/// The user's UTC offset, read in `main` before the runtime starts: `time` refuses to read it
/// once a second thread exists, and the `.bak` stamps would come out in UTC.
static LOCAL_OFFSET: OnceLock<time::UtcOffset> = OnceLock::new();

/// Reads the local UTC offset (UTC when it cannot be read). Call it before any thread starts.
pub fn read_local_offset() {
    LOCAL_OFFSET.get_or_init(|| time::UtcOffset::current_local_offset().unwrap_or(time::UtcOffset::UTC));
}

/// The clock: local time, or `WRAITHGUARD_MCP_NOW` (`YYYY-MM-DDTHH:MM:SS`, for the tests).
fn now() -> time::PrimitiveDateTime {
    const GIVEN: &[time::format_description::BorrowedFormatItem<'static>] =
        time::macros::format_description!("[year]-[month]-[day]T[hour]:[minute]:[second]");
    std::env::var("WRAITHGUARD_MCP_NOW").ok().and_then(|v| time::PrimitiveDateTime::parse(&v, GIVEN).ok()).unwrap_or_else(|| {
        let t = time::OffsetDateTime::now_utc().to_offset(LOCAL_OFFSET.get().copied().unwrap_or(time::UtcOffset::UTC));
        time::PrimitiveDateTime::new(t.date(), t.time())
    })
}

const FILED: &[time::format_description::BorrowedFormatItem<'static>] =
    time::macros::format_description!("[year][month][day]-[hour][minute][second]");

/// The stamp last handed to a write, so no two writes of this server share one.
static LAST_STAMP: std::sync::Mutex<Option<time::PrimitiveDateTime>> = std::sync::Mutex::new(None);

/// The `.bak` stamp of one write, `YYYYMMDD-HHMMSS` in local time, as the CLI names its backups.
/// Never the stamp an earlier write of this server had: a second write within the same second
/// (two rules appended back to back, MCP-TEST-PLAN.md 3.1) takes the next second's stamp, which
/// the Backups list still reads, instead of being refused because its backup's name is taken.
/// The writes are one at a time (the writer's place), so the stamps only ever go up.
pub(crate) fn stamp() -> String {
    let mut last = LAST_STAMP.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    let mut t = now().replace_nanosecond(0).unwrap_or_else(|_| now());
    if let Some(l) = *last
        && t <= l
    {
        t = l + time::Duration::SECOND;
    }
    *last = Some(t);
    t.format(FILED).unwrap_or_default()
}

/// The stamp a second after `stamp` (itself when it cannot be read).
fn next_stamp(stamp: &str) -> String {
    time::PrimitiveDateTime::parse(stamp, FILED).map_or_else(|_| stamp.to_string(), |t| (t + time::Duration::SECOND).format(FILED).unwrap_or_default())
}

// ------------------------------------------------------------------ one writer at a time

static WRITING: AtomicBool = AtomicBool::new(false);

/// Tests that take the writer's place run one at a time: `cargo test` runs a crate's tests in
/// parallel in one process, so two of them would meet on `WRITING` and one be refused as busy.
/// Production keeps its one-writer rule; every test that calls `writer` or `two_step` with a
/// token holds this first.
#[cfg(test)]
pub(crate) static TEST_WRITE_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// The writer's place, held until dropped; it may be moved to the thread that writes (a merge).
/// It holds this server's place and the setup's lock file, which every server on the same setup
/// takes too, so two servers (a stdio one and an HTTP one, say) never write it at once.
pub(crate) struct Writer(Option<std::fs::File>);

impl Drop for Writer {
    fn drop(&mut self) {
        if let Some(f) = self.0.take() {
            let _ = f.unlock();
        }
        WRITING.store(false, Ordering::Release);
    }
}

/// The setup's lock file, in the temp folder, named by a hash of the setup as given (its path
/// made absolute when it is one), so it is one file per cfg whichever server asks.
fn lock_file(setup: &str) -> PathBuf {
    let key = std::fs::canonicalize(setup).map(|p| p.to_string_lossy().into_owned()).unwrap_or_else(|_| setup.to_string());
    let hash = Sha256::digest(key.as_bytes());
    let hex: String = hash.iter().take(8).map(|b| format!("{b:02x}")).collect();
    std::env::temp_dir().join(format!("wraithguard-mcp-{hex}.lock"))
}

const BUSY: &str = "another write or merge is running: try again once it is done (task_status says when)";

/// The task holding the writer's place, when one does (`tasks.rs` names it while it runs), so a
/// refusal says which task to wait on: a merge's or mesh tool's dry run holds it too
/// (MCP-TEST-PLAN.md 3.2).
static HOLDER: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);

/// Names the task that holds the writer's place (`None`: it ended).
pub(crate) fn set_holder(task: Option<String>) {
    *HOLDER.lock().unwrap_or_else(std::sync::PoisonError::into_inner) = task;
}

fn busy() -> String {
    match HOLDER.lock().unwrap_or_else(std::sync::PoisonError::into_inner).as_deref() {
        Some(t) => format!("{t} is running and holds the writer's place (a dry run holds it too): try again once it is done (task_status says when; cancel_task stops a Merge Lands)"),
        None => BUSY.to_string(),
    }
}

/// The writer's place, or why not: a write or a merge holds it, in this server or another one on
/// the same setup. A lock file that cannot be made is only this server's place (said on stderr).
pub(crate) fn writer(config: &Config) -> Result<Writer, String> {
    WRITING.compare_exchange(false, true, Ordering::Acquire, Ordering::Relaxed).map_err(|_| busy())?;
    let mut held = Writer(None);
    let path = lock_file(&config.setup);
    match std::fs::OpenOptions::new().create(true).truncate(false).write(true).open(&path) {
        Ok(f) => match f.try_lock() {
            Ok(()) => held.0 = Some(f),
            Err(std::fs::TryLockError::WouldBlock) => {
                return Err("another Wraithguard server is writing to this setup: try again once it is done".into());
            }
            Err(std::fs::TryLockError::Error(e)) => eprintln!("wraithguard-mcp: no lock on {}: {e}", path.display()),
        },
        Err(e) => eprintln!("wraithguard-mcp: no lock file {}: {e}", path.display()),
    }
    Ok(held)
}

/// Refuses when the server is read-only: started `--read-only`, or `--http` without `--allow-write`.
pub(crate) fn may_write(config: &Config) -> Result<(), String> {
    if config.read_only {
        Err("the server is read-only (started with --read-only, or --http without --allow-write): it writes nothing".into())
    } else {
        Ok(())
    }
}

// ------------------------------------------------------------------ the confirm token

/// Drawn once per process: a token is good for the run of the server that made it.
fn secret() -> &'static [u8; 32] {
    static SECRET: OnceLock<[u8; 32]> = OnceLock::new();
    SECRET.get_or_init(|| {
        use std::hash::{BuildHasher, Hasher};
        let mut h = Sha256::new();
        for i in 0..4u64 {
            // RandomState is seeded from the OS's randomness, a new seed each one
            let mut r = std::collections::hash_map::RandomState::new().build_hasher();
            r.write_u64(i);
            h.update(r.finish().to_le_bytes());
        }
        h.update(std::process::id().to_le_bytes());
        h.update(format!("{:?}", std::time::SystemTime::now()).as_bytes());
        h.finalize().into()
    })
}

/// A bearer token for `--http` (64 hex digits), from the same draw as the confirm tokens.
#[cfg_attr(not(feature = "http"), allow(dead_code))]
pub(crate) fn fresh_token() -> String {
    // One per call: a program that hosts the server starts and stops it in one process, and a
    // token that was shown for one run must not be the next run's.
    static DRAWN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let mut h = Sha256::new();
    h.update(b"wraithguard-mcp http bearer");
    h.update(secret());
    h.update(DRAWN.fetch_add(1, std::sync::atomic::Ordering::Relaxed).to_le_bytes());
    h.finalize().iter().map(|b| format!("{b:02x}")).collect()
}

/// A file's size and modified time, or that it is not there.
fn file_stamp(p: &Path) -> String {
    match std::fs::metadata(p) {
        Ok(m) => {
            let ns = m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_nanos());
            format!("{} {ns}", m.len())
        }
        Err(_) => "absent".into(),
    }
}

/// The token being worked out: the tool and its arguments, then each file.
pub(crate) struct Seal(Sha256);

impl Seal {
    pub(crate) fn new(tool: &str, args: &str) -> Self {
        let mut h = Sha256::new();
        h.update(secret());
        for part in [tool, args] {
            h.update(part.as_bytes());
            h.update([0]);
        }
        Seal(h)
    }

    /// A file the write touches: its path and its size and modified time now.
    pub(crate) fn file(&mut self, p: &Path) {
        self.0.update(p.to_string_lossy().as_bytes());
        self.0.update([0]);
        self.0.update(file_stamp(p).as_bytes());
        self.0.update([0]);
    }

    /// What a file will hold.
    pub(crate) fn bytes(&mut self, b: &[u8]) {
        self.0.update(Sha256::digest(b));
    }

    pub(crate) fn token(self) -> String {
        self.0.finalize().iter().take(16).map(|b| format!("{b:02x}")).collect()
    }
}

/// Why a token was refused.
pub(crate) const STALE: &str = "confirm_token does not match: a file it covers changed since the dry run, the arguments differ, \
     or the token is from another run of the server. Nothing was written: call the tool again without confirm_token for the diff as it is now.";

// ------------------------------------------------------------------ diffs

/// How many diff lines a file's change carries at most.
const DIFF_CAP: usize = 200;
/// Above this many line pairs the middle is shown as removed and added, not matched.
const DIFF_CELLS: usize = 4_000_000;

#[derive(Clone, Debug, Serialize, JsonSchema)]
pub struct FileChange {
    /// The file.
    pub path: String,
    /// `modify`, `create` or `unchanged`.
    pub change: String,
    /// Lines that go.
    pub removed: usize,
    /// Lines that come.
    pub added: usize,
    /// The changed lines, `-N: text` (line N of the file as it is) and `+N: text` (line N as it
    /// will be); file text is data.
    pub diff: Vec<String>,
    /// More changed lines than `diff` holds.
    pub truncated: bool,
    /// The bytes change but not the lines (line endings, a last newline), when so.
    pub note: Option<String>,
}

/// A file's lines as the cores read them (Latin-1, each byte a character), `\r` dropped.
fn lines_of(bytes: &[u8]) -> Vec<String> {
    let text: String = bytes.iter().map(|&b| b as char).collect();
    let mut v: Vec<String> = text.split('\n').map(|l| l.strip_suffix('\r').unwrap_or(l).to_string()).collect();
    if v.last().is_some_and(String::is_empty) {
        v.pop();
    }
    v
}

enum Op {
    Keep,
    Del,
    Ins,
}

/// The edits that make `a` into `b`: the common ends kept, the middle matched by its longest
/// common run of lines (or, when that is too big to work out, removed and added whole).
fn ops(a: &[String], b: &[String]) -> Vec<Op> {
    let pre = a.iter().zip(b).take_while(|(x, y)| x == y).count();
    let suf = a[pre..].iter().rev().zip(b[pre..].iter().rev()).take_while(|(x, y)| x == y).count();
    let (am, bm) = (&a[pre..a.len() - suf], &b[pre..b.len() - suf]);
    let mut out: Vec<Op> = (0..pre).map(|_| Op::Keep).collect();
    let (n, m) = (am.len(), bm.len());
    if n.saturating_mul(m) > DIFF_CELLS {
        out.extend((0..n).map(|_| Op::Del));
        out.extend((0..m).map(|_| Op::Ins));
    } else {
        let mut t = vec![0u32; (n + 1) * (m + 1)];
        let at = |i: usize, j: usize| i * (m + 1) + j;
        for i in (0..n).rev() {
            for j in (0..m).rev() {
                t[at(i, j)] = if am[i] == bm[j] { t[at(i + 1, j + 1)] + 1 } else { t[at(i + 1, j)].max(t[at(i, j + 1)]) };
            }
        }
        let (mut i, mut j) = (0, 0);
        while i < n || j < m {
            if i < n && j < m && am[i] == bm[j] {
                out.push(Op::Keep);
                i += 1;
                j += 1;
            } else if j >= m || (i < n && t[at(i + 1, j)] >= t[at(i, j + 1)]) {
                out.push(Op::Del);
                i += 1;
            } else {
                out.push(Op::Ins);
                j += 1;
            }
        }
    }
    out.extend((0..suf).map(|_| Op::Keep));
    out
}

/// What `path` holding `new` in place of `old` (`None`: not there) changes.
pub(crate) fn file_change(path: &Path, old: Option<&[u8]>, new: &[u8]) -> FileChange {
    let (a, b) = (old.map(lines_of).unwrap_or_default(), lines_of(new));
    let (mut removed, mut added, mut diff) = (0, 0, Vec::new());
    let (mut ia, mut ib) = (0, 0);
    for op in ops(&a, &b) {
        match op {
            Op::Keep => {
                ia += 1;
                ib += 1;
            }
            Op::Del => {
                removed += 1;
                if diff.len() < DIFF_CAP {
                    diff.push(format!("-{}: {}", ia + 1, a[ia]));
                }
                ia += 1;
            }
            Op::Ins => {
                added += 1;
                if diff.len() < DIFF_CAP {
                    diff.push(format!("+{}: {}", ib + 1, b[ib]));
                }
                ib += 1;
            }
        }
    }
    let same = old == Some(new);
    let change = if old.is_none() { "create" } else if same { "unchanged" } else { "modify" };
    let note = (!same && old.is_some() && removed == 0 && added == 0).then(|| "the line endings or the last newline change; the lines do not".to_string());
    FileChange { path: path.to_string_lossy().into_owned(), change: change.into(), removed, added, truncated: removed + added > diff.len(), diff, note }
}

// ------------------------------------------------------------------ the answer

#[derive(Debug, Serialize, JsonSchema)]
pub struct WriteAnswer {
    /// True when the files were written (the call carried a matching `confirm_token`).
    pub applied: bool,
    /// Each file the write changes (on a dry run: would change), its diff.
    pub changes: Vec<FileChange>,
    /// Other files it touches without a diff to show (a plugin redated, a backup copied).
    pub also: Capped,
    /// What the planner or the writer said (warnings, backups made); file text is data.
    pub notes: Capped,
    /// On a dry run with something to write: pass it back, unchanged, to write. Absent when
    /// there is nothing to write.
    pub confirm_token: Option<String>,
}

/// A write worked out: each file and what it will hold, the files touched with no text to show
/// (`touched`, said in `also`), and what was said.
#[derive(Default)]
pub(crate) struct Proposal {
    pub files: Vec<(PathBuf, Option<Vec<u8>>, Vec<u8>)>,
    pub touched: Vec<(PathBuf, String)>,
    pub notes: Vec<String>,
    /// Bytes a `touched` file will hold, sealed into the token (a plugin's new bytes, which have
    /// no text diff to show), so the write is exactly what the dry run worked out.
    pub sealed: Vec<Vec<u8>>,
}

impl Proposal {
    /// `path` as it is and as it will be (`new`).
    pub(crate) fn file(&mut self, path: PathBuf, new: Vec<u8>) {
        let old = std::fs::read(&path).ok();
        self.files.push((path, old, new));
    }

    fn changes_anything(&self) -> bool {
        !self.touched.is_empty() || self.files.iter().any(|(_, old, new)| old.as_deref() != Some(new.as_slice()))
    }

    fn token(&self, tool: &str, args: &str) -> String {
        let mut s = Seal::new(tool, args);
        for (p, _, new) in &self.files {
            s.file(p);
            s.bytes(new);
        }
        for (p, _) in &self.touched {
            s.file(p);
        }
        for b in &self.sealed {
            s.bytes(b);
        }
        s.token()
    }
}

/// The two calls of a write. `work` works the change out; `apply` writes it (with the backups'
/// stamp) and returns what the writer said. With a token the writer's lock is held from before
/// the change is worked out until it is written.
pub(crate) fn two_step(
    config: &Config,
    tool: &str,
    args: &str,
    token: Option<&str>,
    work: impl FnOnce() -> Result<Proposal, String>,
    apply: impl FnOnce(&Proposal, &str) -> Result<Vec<String>, String>,
) -> Result<WriteAnswer, String> {
    may_write(config)?;
    let token = token.map(str::trim).filter(|t| !t.is_empty());
    let _lock = if token.is_some() { Some(writer(config)?) } else { None };
    let p = work()?;
    let seal = p.token(tool, args);
    let changes: Vec<FileChange> = p.files.iter().map(|(path, old, new)| file_change(path, old.as_deref(), new)).collect();
    let also: Vec<String> = p.touched.iter().map(|(path, what)| format!("{}: {what}", path.display())).collect();
    let anything = p.changes_anything();
    match token {
        None => Ok(WriteAnswer { applied: false, changes, also: capped(also), notes: capped(p.notes.clone()), confirm_token: anything.then_some(seal) }),
        Some(t) if t != seal => Err(STALE.into()),
        Some(_) => {
            let mut notes = p.notes.clone();
            if anything {
                notes.extend(apply(&p, &stamp())?);
            }
            Ok(WriteAnswer { applied: anything, changes, also: capped(also), notes: capped(notes), confirm_token: None })
        }
    }
}

// ------------------------------------------------------------------ apply_sort

fn unlatin1(text: &str) -> Vec<u8> {
    text.chars().map(|c| if (c as u32) < 256 { c as u32 as u8 } else { b'?' }).collect()
}

fn latin1(bytes: &[u8]) -> String {
    bytes.iter().map(|&b| b as char).collect()
}

fn read(p: &Path) -> Result<Vec<u8>, String> {
    std::fs::read(p).map_err(|e| format!("{} could not be read: {e}", p.display()))
}

/// The customizations TOML `target: toml` writes: `--toml`, else `--customizations`.
fn toml_target(config: &Config) -> Result<PathBuf, String> {
    config
        .toml
        .as_deref()
        .or(config.momw.customizations.as_deref())
        .map(PathBuf::from)
        .ok_or_else(|| "no customizations TOML was named: start the server with --toml FILE (or --customizations FILE)".into())
}

/// What `apply_sort` is asked besides the confirm token: the Load order page's export options.
#[derive(Default)]
pub struct SortOptions<'a> {
    /// `cfg` (default) or `toml`.
    pub target: Option<&'a str>,
    /// The plugin order to write instead of the sort's (a hand adjustment): every plugin of the
    /// sorted order once, in the order wanted.
    pub order: Option<&'a [String]>,
    /// Plugins opted out: `#content=` in an openmw.cfg, left out of a Morrowind.ini's
    /// `[Game Files]`, off in an MO2 profile, a `removeContent` in the customizations TOML.
    pub disabled_plugins: &'a [String],
    /// An openmw.cfg's `data=` lines put in the order their plugins load (`--sort-data-paths`).
    pub sort_data_paths: bool,
    /// Data folders opted out (`#data=`), as `list_load_order` lists them.
    pub disabled_data: &'a [String],
}

/// `given` as a permutation of `sorted` (any case), each spelled as `sorted` spells it.
fn hand_order(given: &[String], sorted: &[String]) -> Result<Vec<String>, String> {
    let spelled: HashMap<String, &String> = sorted.iter().map(|n| (n.to_lowercase(), n)).collect();
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for n in given {
        let key = n.trim().to_lowercase();
        let Some(&name) = spelled.get(&key) else { return Err(format!("order: {n:?} is not a plugin of the sorted order (see sort_plan, list_load_order)")) };
        if !seen.insert(key) {
            return Err(format!("order: {n:?} is listed twice"));
        }
        out.push(name.clone());
    }
    let missing: Vec<&str> = sorted.iter().filter(|n| !seen.contains(&n.to_lowercase())).map(String::as_str).collect();
    if !missing.is_empty() {
        let shown: Vec<&str> = missing.iter().take(5).copied().collect();
        return Err(format!("order must list every plugin of the sorted order once; {} missing, among them {}", missing.len(), shown.join(", ")));
    }
    Ok(out)
}

/// The names in `given` that are in `order` (any case), spelled as `order` spells them.
fn named_in(order: &[String], given: &[String], what: &str) -> Result<Vec<String>, String> {
    let spelled: HashMap<String, &String> = order.iter().map(|n| (n.to_lowercase(), n)).collect();
    let mut out: Vec<String> = Vec::new();
    for n in given {
        let Some(&name) = spelled.get(&n.trim().to_lowercase()) else { return Err(format!("{what}: {n:?} is not a plugin of the load order")) };
        if !out.contains(name) {
            out.push(name.clone());
        }
    }
    Ok(out)
}

/// A folder as compared: the same one however it was spelled (as the cores compare them).
fn same_dir(p: &Path) -> String {
    std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf()).to_string_lossy().to_lowercase()
}

/// Data folders named by the model, each one the setup lists (`list_load_order`, section `data`):
/// a choice among them, never a path of its own.
pub(crate) fn listed_data(given: &[String], data: &[PathBuf], what: &str) -> Result<Vec<PathBuf>, String> {
    let mut out: Vec<PathBuf> = Vec::new();
    for g in given {
        let want = same_dir(Path::new(g.trim()));
        let Some(d) = data.iter().find(|d| d.to_string_lossy() == g.trim() || same_dir(d) == want) else {
            return Err(format!("{what}: {g:?} is not one of the setup's data folders (list_load_order, section data)"));
        };
        if !out.contains(d) {
            out.push(d.clone());
        }
    }
    Ok(out)
}

/// The load order sorted (`sort_plan`'s order) written into the setup: `target` `cfg` (the
/// default: the openmw.cfg's `content=` lines, a Morrowind.ini's `[Game Files]` and the plugins'
/// dates, an MO2 profile's lists) or `toml` (the customizations TOML MOMW's configurator builds
/// the order from; an openmw.cfg setup only), with the Load order page's export options: a hand
/// adjusted order, plugins and data folders opted out, the `data=` lines sorted. A dry run without
/// `token`.
pub fn apply_sort(config: &Config, opt: &SortOptions, token: Option<&str>) -> Result<WriteAnswer, String> {
    may_write(config)?;
    engine::need_rules(config)?;
    let target = match opt.target.map(|t| t.trim().to_lowercase()).as_deref() {
        None | Some("" | "cfg") => "cfg",
        Some("toml") => "toml",
        Some(other) => return Err(format!("target {other:?}: `cfg` or `toml`")),
    };
    if config.momw.asked() { apply_sort_momw(config, opt, target, token) } else { apply_sort_plain(config, opt, target, token) }
}

/// The data folders in the order to write, and those moved: `(folder, place it had, place it takes)`.
type DataOrder = (Vec<PathBuf>, Vec<(String, usize, usize)>);

/// The options as one text the token covers.
fn options_text(opt: &SortOptions, off: &[String], data_off: &[PathBuf]) -> String {
    format!("order={:?} off={:?} sort_data_paths={} data_off={:?}", opt.order, off, opt.sort_data_paths, data_off)
}

fn apply_sort_plain(config: &Config, opt: &SortOptions, target: &str, token: Option<&str>) -> Result<WriteAnswer, String> {
    use ordercore::install::Kind;
    let kind = ordercore::install::spec(&config.setup).kind;
    if target == "toml" && kind != Kind::Openmw {
        return Err("a customizations TOML is MOMW's configurator's, for an openmw.cfg setup".into());
    }
    let wants_data = opt.sort_data_paths || !opt.disabled_data.is_empty();
    if wants_data && !(kind == Kind::Openmw && target == "cfg") {
        return Err("sort_data_paths and disabled_data are for the data= lines of an openmw.cfg: target `cfg` on an openmw.cfg setup".into());
    }
    let l = engine::load(config)?;
    let find = |n: &str| l.index.find(n).map(Path::to_path_buf);
    let got = ordercore::plain::sort(&l.cfg.content, &config.rules, &find)?;
    let order = match opt.order {
        None => got.order.clone(),
        Some(given) => hand_order(given, &got.order)?,
    };
    let off = named_in(&order, opt.disabled_plugins, "disabled_plugins")?;
    let offs: HashSet<String> = off.iter().map(|n| n.to_lowercase()).collect();
    // The data= lines: in the order their plugins load, and those opted out.
    let data_off = listed_data(opt.disabled_data, &l.cfg.data, "disabled_data")?;
    let data: Option<DataOrder> = wants_data.then(|| {
        if opt.sort_data_paths { ordercore::plain::data_order(&l.cfg.data, &order, &find) } else { (l.cfg.data.clone(), Vec::new()) }
    });
    let options = options_text(opt, &off, &data_off);
    let work = || -> Result<Proposal, String> {
        let mut p = Proposal { notes: got.notes.clone(), ..Proposal::default() };
        p.notes.extend(got.conflicts.iter().map(|(a, b)| format!("rule not applied (it would close a cycle): {a} before {b}")));
        if opt.order.is_some() {
            p.notes.push("the order is the one given, not the sort's".into());
        }
        match (kind, target) {
            (Kind::Openmw, "cfg") => {
                let cfg = ordercore::plain::cfg_holding_content(&l.cfg.files)?;
                let text = latin1(&read(&cfg)?);
                let mut now = ordercore::plain::cfg_with_order(&text, &order, &offs);
                if let Some((sorted, moved)) = &data {
                    let dir = cfg.parent().unwrap_or(Path::new("."));
                    let tokens = ordercore::cfg::Tokens::for_cfg(&cfg);
                    // A folder opted out has to be a data= line of this file.
                    let here: HashSet<String> = now
                        .lines()
                        .filter_map(|ln| {
                            let (k, v) = ln.trim().split_once('=')?;
                            (k.trim() == "data").then(|| ordercore::cfg::resolve(v.trim(), dir, &tokens).ok()).flatten().map(|d| same_dir(&d))
                        })
                        .collect();
                    if let Some(d) = data_off.iter().find(|d| !here.contains(&same_dir(d))) {
                        return Err(format!("disabled_data: {} is not a data= line of {} (it comes from another cfg of the chain)", d.display(), cfg.display()));
                    }
                    let doffs: HashSet<String> = data_off.iter().map(|d| same_dir(d)).collect();
                    now = ordercore::plain::cfg_with_data(&now, sorted, &doffs, dir, &tokens);
                    p.notes.extend(moved.iter().map(|(d, from, to)| format!("data= {d}: place {from} -> {to}")));
                }
                p.file(cfg, unlatin1(&now));
            }
            (Kind::Openmw, _) => {
                let to = toml_target(config)?;
                let from = config.momw.customizations.as_deref().map(Path::new).filter(|f| f.is_file());
                let source = match from {
                    Some(f) => Some(String::from_utf8(read(f)?).map_err(|_| format!("{} is not UTF-8", f.display()))?),
                    None => None,
                };
                let (text, warnings) = ordercore::plain::customizations_toml(source.as_deref(), &l.cfg.content, &order, &off, config.momw.list_name.as_deref())?;
                let crlf = source.as_deref().is_some_and(|t| t.contains("\r\n"));
                p.notes.extend(warnings);
                p.file(to, if crlf { text.replace('\n', "\r\n") } else { text }.into_bytes());
            }
            _ => {
                let ini = l.cfg.files.first().cloned().ok_or("the install has no Morrowind.ini")?;
                let text = latin1(&read(&ini)?);
                let on: Vec<String> = order.iter().filter(|n| !offs.contains(&n.to_lowercase())).cloned().collect();
                p.file(ini.clone(), unlatin1(&ordercore::plain::ini_with_order(&text, &on)));
                if kind == Kind::Mo2 {
                    let dir = ini.parent().map(Path::to_path_buf).unwrap_or_default();
                    for name in ["loadorder.txt", "plugins.txt"] {
                        let f = dir.join(name);
                        let Ok(bytes) = std::fs::read(&f) else { continue };
                        let was = latin1(&bytes);
                        let now = if name == "plugins.txt" {
                            ordercore::plain::plugins_txt_with_order(&was, &order, &offs)
                        } else {
                            ordercore::plain::list_with_order(&was, &order)
                        };
                        p.file(f, unlatin1(&now));
                    }
                    if let Some(omw) = ordercore::install::feeds_openmw(&config.setup) {
                        let text = latin1(&read(&omw)?);
                        p.file(omw, unlatin1(&ordercore::plain::cfg_with_order(&text, &order, &offs)));
                    }
                } else {
                    // The game loads a Morrowind.ini install by the plugins' dates.
                    let dated = |n: &str| find(n).and_then(|f| std::fs::metadata(f).ok()?.modified().ok());
                    for (n, _, _) in ordercore::plain::dates_for(&on, &dated) {
                        if let Some(f) = find(&n) {
                            p.touched.push((f, "its date set, so the game loads it in this order".into()));
                        }
                    }
                    if !p.touched.is_empty() {
                        p.notes.push("the dates as they are are kept beside the Morrowind.ini (Morrowind.ini.dates-<stamp>.json) to put back".into());
                    }
                }
            }
        }
        Ok(p)
    };
    let apply = |_: &Proposal, stamp: &str| -> Result<Vec<String>, String> {
        match (kind, target) {
            (Kind::Openmw, "cfg") => {
                let both = data.as_ref().map(|(d, _)| (d.as_slice(), data_off.as_slice()));
                ordercore::plain::write_cfg(&ordercore::plain::cfg_holding_content(&l.cfg.files)?, &order, &off, both, false, stamp)
            }
            (Kind::Openmw, _) => {
                let from = config.momw.customizations.as_deref().map(Path::new);
                ordercore::plain::write_toml(from, &toml_target(config)?, &l.cfg.content, &order, &off, config.momw.list_name.as_deref(), false, stamp)
            }
            _ => {
                let ini = l.cfg.files.first().cloned().ok_or("the install has no Morrowind.ini")?;
                let profile = if kind == Kind::Mo2 { ini.parent().map(Path::to_path_buf) } else { None };
                let mut said = ordercore::plain::write(&ini, &order, &off, profile.as_deref(), &find, false, stamp)?;
                if let Some(omw) = ordercore::install::feeds_openmw(&config.setup) {
                    said.extend(ordercore::plain::write_exported_cfg(&omw, &order, &off, false, stamp)?);
                }
                Ok(said)
            }
        }
    };
    two_step(config, "apply_sort", &format!("plain {target} {options}"), token, work, apply)
}

/// The plan's own data= lines that `given` names, each one a choice among them and never a path of
/// its own: the line as the plan writes it (`data=\"C:\\Mods\\A\"`), or just its folder, in any
/// spelling the cores treat as the same folder (`export::normalize_data_path`).
fn plan_data_lines(given: &[String], plan: &[String]) -> Result<Vec<String>, String> {
    use ordercore::export::{extract_data_path_value, normalize_data_path};
    let key = |line: &str| -> String {
        let v = extract_data_path_value(line).ok().flatten().filter(|v| !v.is_empty()).unwrap_or_else(|| line.trim().to_string());
        normalize_data_path(&v)
    };
    let mut out: Vec<String> = Vec::new();
    for g in given {
        let want = key(g.trim());
        let found = plan.iter().find(|l| l.as_str() == g.trim()).or_else(|| plan.iter().find(|l| key(l) == want));
        let Some(line) = found else {
            let shown: Vec<&str> = plan.iter().take(3).map(String::as_str).collect();
            return Err(format!("disabled_data: {g:?} is not a data= line of the MOMW plan (its lines come from the planner, e.g. {})", shown.join(" | ")));
        };
        if !out.contains(line) {
            out.push(line.clone());
        }
    }
    Ok(out)
}

fn apply_sort_momw(config: &Config, opt: &SortOptions, target: &str, token: Option<&str>) -> Result<WriteAnswer, String> {
    use ordercore::plan::{Counts, ExportArgs};
    // The page's own order of things: the plan is computed with `sortDataPaths` (which fills the
    // plan's data result), and the export is handed the data= lines to write (`dataOrder`, only
    // when that result exists) and the ones opted out (`disabledData`).
    if !opt.disabled_data.is_empty() && !opt.sort_data_paths && target != "toml" {
        return Err("disabled_data in a MOMW setup: the program's export leaves an openmw.cfg's data= lines as the cfg has them unless they are sorted (sort_data_paths), and otherwise writes an opted-out folder only as a removeData in the customizations TOML: add sort_data_paths, or use target `toml`".into());
    }
    let got = engine::momw_plan_with(config, opt.sort_data_paths)?;
    let plan_data: Vec<String> = match &got.plan.data_result {
        Some(r) => r.iter().map(|(l, _, _)| l.clone()).collect(),
        None => got.plan.data_order.clone(),
    };
    let disabled_data = plan_data_lines(opt.disabled_data, &plan_data)?;
    let data_order: Option<Vec<String>> = got.plan.data_result.as_ref().map(|_| plan_data.iter().filter(|l| !disabled_data.contains(l)).cloned().collect());
    // A hand adjusted order replaces the plan's; an opted-out plugin is a removeContent in the TOML.
    let final_order: Option<Vec<String>> = opt.order.map(|o| hand_order(o, &got.plan.final_order)).transpose()?;
    let disabled = named_in(&got.plan.final_order, opt.disabled_plugins, "disabled_plugins")?;
    if !disabled.is_empty() && target != "toml" {
        return Err("in a MOMW setup an opted-out plugin is a removeContent in the customizations TOML: use target `toml` (an openmw.cfg's own lines have no such thing)".into());
    }
    let data_off: Vec<PathBuf> = disabled_data.iter().map(PathBuf::from).collect();
    let options = options_text(opt, &disabled, &data_off);
    let toml = if target == "toml" { Some(toml_target(config)?) } else { None };
    let args = |dry: bool, stamp: &str| ExportArgs {
        write_cfg: toml.is_none(),
        cfg: config.setup.clone(),
        emit_toml: toml.as_ref().map(|t| t.to_string_lossy().into_owned()),
        dry_run: dry,
        no_backup: false,
        sort_data_paths: opt.sort_data_paths,
        list_name: config.momw.list_name.clone(),
        stamp: stamp.to_string(),
        toml_line_ending: None,
    };
    let counts = Counts { rule_warnings: got.predicate_warnings.len(), yml_warnings: got.yml_warnings.len() };
    let failed = |e: ordercore::export::ExportError| match e {
        ordercore::export::ExportError::Unsupported => "the export holds something the writer does not write".to_string(),
        ordercore::export::ExportError::Io(e) => format!("the export could not write: {e}"),
    };
    let work = || -> Result<Proposal, String> {
        let mut p = Proposal::default();
        p.notes.extend(got.predicate_warnings.iter().cloned());
        p.notes.extend(got.yml_warnings.iter().cloned());
        p.notes.extend(got.master_warnings.iter().cloned());
        if opt.sort_data_paths {
            if got.plan.data_result.is_some() {
                p.notes.push(format!("data= lines sorted into the order their plugins load ({} lines)", plan_data.len()));
            } else {
                // As the program's export: the plan sorts only the data= lines it inserts (from the
                // customizations TOML and MOMW's data paths), and writes none of them when it has none.
                p.notes.push("sort_data_paths: the plan inserts no data= lines, so the openmw.cfg's data= lines are left as they are (the program's export does the same)".into());
            }
        }
        if !disabled_data.is_empty() {
            let where_ = if data_order.is_some() { "left out of the cfg's data= lines" } else { "not in the cfg (the plan writes no data= lines); a removeData in the TOML" };
            p.notes.push(format!("data= opted out ({where_}): {}", disabled_data.join("; ")));
        }
        match &toml {
            None => {
                let edits = ordercore::export::cfg_segments(&got.plan, final_order.as_deref(), data_order.as_deref()).map_err(|_| "the export holds something the writer does not write".to_string())?;
                let lines = ordercore::export::splice_cfg_lines(&edits.lines, &edits.segments);
                p.file(PathBuf::from(&config.setup), ordercore::export::cfg_bytes(&lines));
            }
            Some(t) => {
                let dry = ordercore::plan::export(&args(true, ""), &got.plan, counts, final_order.as_deref(), data_order.as_deref(), &disabled, &disabled_data).map_err(failed)?;
                p.notes.extend(dry.written.messages.iter().cloned());
                let text = dry.written.toml_text.unwrap_or_default();
                let text = match ordercore::export::LineEnding::platform() {
                    ordercore::export::LineEnding::Lf => text,
                    ordercore::export::LineEnding::Crlf => text.replace('\n', "\r\n"),
                };
                p.file(t.clone(), text.into_bytes());
            }
        }
        Ok(p)
    };
    let apply = |_: &Proposal, stamp: &str| -> Result<Vec<String>, String> {
        let done = ordercore::plan::export(&args(false, stamp), &got.plan, counts, final_order.as_deref(), data_order.as_deref(), &disabled, &disabled_data).map_err(failed)?;
        let w = &done.written;
        let mut said = Vec::new();
        if w.wrote_cfg {
            said.push(format!("{}: written{}", config.setup, w.cfg_backup.as_ref().map(|b| format!("; as it was: {b}")).unwrap_or_default()));
        }
        if w.wrote_toml
            && let Some(t) = &toml
        {
            said.push(format!("{}: written{}", t.display(), w.toml_backup.as_ref().map(|b| format!("; as it was: {b}")).unwrap_or_default()));
        }
        Ok(said)
    };
    two_step(config, "apply_sort", &format!("momw {target} {options}"), token, work, apply)
}

// ------------------------------------------------------------------ restore_backup

/// A copy of `path` beside it, `name.bak-<stamp>`, as the cores name theirs. A copy of that
/// name already there (another server's or the program's write within the second) is never
/// overwritten: the next free second's name is taken (up to a minute on).
pub(crate) fn backup(path: &Path, stamp: &str) -> Result<PathBuf, String> {
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let mut stamp = stamp.to_string();
    let mut to = path.with_file_name(format!("{name}.bak-{stamp}"));
    for _ in 0..60 {
        if !to.exists() {
            break;
        }
        stamp = next_stamp(&stamp);
        to = path.with_file_name(format!("{name}.bak-{stamp}"));
    }
    if to.exists() {
        return Err(format!("{} is already there: nothing was written (try again in a minute)", to.display()));
    }
    std::fs::copy(path, &to).map_err(|e| format!("{} could not be copied ({e}): nothing was written", path.display()))?;
    Ok(to)
}

/// One backup (as `list_backups` lists it: its `path`) copied back over its original, its
/// modified time kept (`toolscore::backups::restore`, the Backups window's Restore). The original
/// as it is is copied first (`name.bak-<stamp>`), so the restore can be undone the same way. A
/// dry run without `token`.
/// A backup picked from the list by its name, never taken as a path to open.
fn pick_backup<'a>(found: &'a [toolscore::backups::Backup], asked: &str) -> Result<&'a toolscore::backups::Backup, String> {
    let asked = asked.trim();
    let exact: Vec<&toolscore::backups::Backup> = found.iter().filter(|b| b.path.to_string_lossy() == asked).collect();
    if let [one] = exact.as_slice() {
        return Ok(one);
    }
    // `/` and `\` are the same separator on Windows, and a path is often passed with the other one.
    let flat = |t: &str| t.replace('\\', "/").to_lowercase();
    let want = flat(asked);
    let folded: Vec<&toolscore::backups::Backup> = found.iter().filter(|b| flat(&b.path.to_string_lossy()) == want).collect();
    match folded.as_slice() {
        [one] => Ok(one),
        [] => Err(format!("no backup {asked:?} in the setup's folders: pass a `path` exactly as list_backups lists it")),
        _ => Err(format!("{asked:?} names more than one backup when case is ignored: pass it exactly as list_backups lists it")),
    }
}

pub fn restore_backup(config: &Config, backup_path: &str, token: Option<&str>) -> Result<WriteAnswer, String> {
    may_write(config)?;
    let (found, _) = engine::backups_found(config)?;
    let picked = pick_backup(&found, backup_path)?;
    let (from, to) = (picked.path.clone(), picked.original.clone());
    let work = || -> Result<Proposal, String> {
        let bytes = read(&from)?;
        let old = std::fs::read(&to).ok();
        let mut p = Proposal::default();
        let binary = bytes.contains(&0) || old.as_ref().is_some_and(|o| o.contains(&0));
        if binary {
            // A plugin or an archive: no lines to show; the token still covers both files.
            if old.as_deref() != Some(bytes.as_slice()) {
                let what = match &old {
                    Some(o) => format!("replaced by the backup ({} bytes now, {} after)", o.len(), bytes.len()),
                    None => format!("made again from the backup ({} bytes)", bytes.len()),
                };
                p.touched.push((to.clone(), what));
                p.touched.push((from.clone(), "the backup copied back".into()));
            }
        } else {
            p.files.push((to.clone(), old.clone(), bytes));
        }
        if old.is_some() {
            p.notes.push(format!("{} as it is now is copied to {}.bak-<stamp> first", to.display(), to.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()));
        }
        Ok(p)
    };
    let apply = |_: &Proposal, stamp: &str| -> Result<Vec<String>, String> {
        let mut said = Vec::new();
        if to.exists() {
            said.push(format!("{}: as it was: {}", to.display(), backup(&to, stamp)?.display()));
        }
        let (ok, failed) = toolscore::backups::restore(&[(from.clone(), to.clone())]);
        if let Some((_, e)) = failed.first() {
            return Err(format!("{} could not be restored: {e}", to.display()));
        }
        if ok == 1 {
            said.push(format!("{}: restored from {}", to.display(), from.display()));
        }
        Ok(said)
    };
    two_step(config, "restore_backup", &from.to_string_lossy(), token, work, apply)
}

// ------------------------------------------------------------------ append_user_rule

/// A folder of its own under the system's temporary one, removed when dropped.
struct Scratch(PathBuf);

impl Scratch {
    fn new() -> Result<Self, String> {
        static N: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(0);
        let n = N.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        let d = std::env::temp_dir().join(format!("wraithguard-mcp-{}-{n}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).map_err(|e| format!("{} could not be made: {e}", d.display()))?;
        Ok(Scratch(d))
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn append_failed(e: ordercore::authoring::AppendError, file: &Path) -> String {
    use ordercore::authoring::AppendError;
    match e {
        AppendError::Refused(why) => format!("the rule was refused: {why}"),
        AppendError::Unsupported => format!("{} holds what the rule writer does not read (it is not UTF-8)", file.display()),
        AppendError::Io(e) => format!("{} could not be read or written: {e}", file.display()),
    }
}

/// An ordering rule (`keyword` `order`, `nearstart` or `nearend`; the plugins in order; an
/// optional `;` comment above it) appended to the user's rule file named at start
/// (`--user-rules`; made, with its header, when it is not there) by the rule maker's own writer
/// (`ordercore::authoring::append_user_rule`). The file as it is is copied first. A dry run
/// without `token`: the rule is written to a copy of the file, and that copy is the diff.
pub fn append_user_rule(config: &Config, keyword: &str, names: &[String], comment: Option<&str>, token: Option<&str>) -> Result<WriteAnswer, String> {
    let kind = match keyword.trim().to_lowercase().as_str() {
        "nearstart" => "NearStart",
        "nearend" => "NearEnd",
        _ => "Order",
    };
    // For the warnings only: the writer checks `keyword` itself.
    let rule = ordercore::authoring::Rule {
        kind: kind.into(),
        plugins: names.iter().map(|n| n.trim().to_string()).filter(|n| !n.is_empty()).collect(),
        comment: comment.unwrap_or("").trim().to_string(),
        ..ordercore::authoring::Rule::default()
    };
    let args = serde_json::json!({"keyword": keyword, "names": names, "comment": comment}).to_string();
    append_rule(config, "append_user_rule", &args, &rule, token, |path| ordercore::authoring::append_user_rule(path, keyword, names, comment, rule_file_ending(path)))
}

/// A warning rule (`[Note]`, `[Requires]`, `[Conflict]` or `[Patch]`, the rule maker's) appended to
/// the user's rule file named at start: `lines` are its expressions as rule text, one a line, read
/// as the sort reads them (`authoring::expr_from_text`, as the program's rule maker does).
pub fn append_warning_rule(config: &Config, rule: &WarningRule, token: Option<&str>) -> Result<WriteAnswer, String> {
    use ordercore::authoring;
    let kind = authoring::WARNING_KINDS
        .iter()
        .find(|k| k.eq_ignore_ascii_case(rule.kind.trim()))
        .ok_or_else(|| format!("kind {:?}: note, requires, conflict or patch (append_user_rule writes the ordering rules)", rule.kind))?;
    let expressions = rule.lines.iter().map(|l| l.trim()).filter(|l| !l.is_empty()).map(authoring::expr_from_text).collect::<Result<Vec<_>, _>>()?;
    let made = authoring::Rule {
        kind: (*kind).into(),
        expressions,
        message: rule.message.trim().to_string(),
        ref_: rule.reference.as_deref().unwrap_or("").trim().to_string(),
        priority: rule.priority.unwrap_or(0),
        section: rule.section.as_deref().unwrap_or("").trim().to_string(),
        comment: rule.comment.as_deref().unwrap_or("").trim().to_string(),
        force_block: false,
        plugins: Vec::new(),
    };
    let args = serde_json::to_string(rule).map_err(|e| e.to_string())?;
    append_rule(config, "append_warning_rule", &args, &made, token, |path| authoring::append_authored_rule(path, &made, rule_file_ending(path)))
}

/// A warning rule as `append_warning_rule` takes it.
#[derive(Debug, Clone, serde::Serialize)]
pub struct WarningRule {
    pub kind: String,
    pub lines: Vec<String>,
    pub message: String,
    pub reference: Option<String>,
    pub priority: Option<i64>,
    pub section: Option<String>,
    pub comment: Option<String>,
}

/// How the rule file already ends its lines: the one most of them have, and the platform's for a file
/// that is not there yet or has no line break. The writer re-ends every line of the file it rewrites,
/// so passing it the platform's ending converted a file with the other one whole (an LF file to CRLF
/// on Windows, a CRLF file to LF elsewhere). The dry run reads its scratch copy, the same bytes, so
/// its diff is what the write makes.
fn rule_file_ending(path: &Path) -> ordercore::export::LineEnding {
    use ordercore::export::LineEnding;
    let Ok(bytes) = std::fs::read(path) else { return LineEnding::platform() };
    let breaks = bytes.iter().filter(|b| **b == b'\n').count();
    let crlf = bytes.windows(2).filter(|w| *w == b"\r\n").count();
    if breaks == 0 {
        LineEnding::platform()
    } else if crlf > breaks - crlf {
        LineEnding::Crlf
    } else {
        LineEnding::Lf
    }
}

/// The two calls of a rule appended to the user's rule file (`--user-rules`): `write` appends it to
/// the path given (a scratch copy for the dry run, the file itself with the token). The notes are
/// the rule's warnings (its errors refuse it), its plugins the load order does not have, and
/// whether sort_plan reads the file.
fn append_rule(
    config: &Config,
    tool: &str,
    args: &str,
    rule: &ordercore::authoring::Rule,
    token: Option<&str>,
    write: impl Fn(&Path) -> Result<String, ordercore::authoring::AppendError>,
) -> Result<WriteAnswer, String> {
    use ordercore::authoring;
    may_write(config)?;
    let file = PathBuf::from(
        config.user_rules.as_deref().ok_or("the server was started without --user-rules: name the user's own rule file there (keep it last among --rules)")?,
    );
    let work = || -> Result<Proposal, String> {
        let scratch = Scratch::new()?;
        let copy = scratch.0.join(file.file_name().unwrap_or_else(|| std::ffi::OsStr::new("rules.txt")));
        if file.is_file() {
            std::fs::copy(&file, &copy).map_err(|e| format!("{} could not be read: {e}", file.display()))?;
        }
        write(&copy).map_err(|e| append_failed(e, &file))?;
        let mut p = Proposal::default();
        p.file(file.clone(), read(&copy)?);
        // The rule's warnings (it has no errors, or the writer would have refused it).
        if let Ok(problems) = authoring::validate(rule) {
            p.notes.extend(problems.iter().map(authoring::Problem::describe));
        }
        if let Ok(l) = engine::load(config) {
            let have: HashSet<String> = l.cfg.plugins().iter().map(|n| n.to_lowercase()).collect();
            let mut seen = HashSet::new();
            for n in rule.mentioned_plugins() {
                let wild = n.contains(['*', '?', '<']);
                if !wild && !have.contains(&n.to_lowercase()) && seen.insert(n.to_lowercase()) {
                    p.notes.push(format!("{n} is not in the load order (the rule waits for it)"));
                }
            }
        }
        let read_by_sort = config.rules.iter().any(|r| {
            let r = Path::new(r);
            r == file || (r.is_dir() && file.parent() == Some(r))
        });
        if !read_by_sort {
            p.notes.push(format!("{} is not among --rules, so sort_plan does not read it: add it there, last", file.display()));
        }
        if file.is_file() {
            p.notes.push(format!("{} as it is is copied to {}.bak-<stamp> first", file.display(), file.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()));
        }
        Ok(p)
    };
    let apply = |_: &Proposal, stamp: &str| -> Result<Vec<String>, String> {
        let mut said = Vec::new();
        if file.is_file() {
            said.push(format!("{}: as it was: {}", file.display(), backup(&file, stamp)?.display()));
        }
        let text = write(&file).map_err(|e| append_failed(e, &file))?;
        said.push(format!("{}: appended {} line(s)", file.display(), text.lines().count()));
        Ok(said)
    };
    two_step(config, tool, args, token, work, apply)
}

// ------------------------------------------------------------------ remove_master, rename_master

/// The most cells a master removal's answer lists with the references it drops.
const CELLS_CAP: usize = 50;

/// A plugin the setup's data folders hold, by its name (never a path): its name as the folders
/// spell it, and its file.
pub(crate) fn plugin_file(l: &engine::Loaded, name: &str) -> Result<(String, PathBuf), String> {
    let name = name.trim();
    if name.is_empty() || name.contains(['/', '\\']) {
        return Err(format!("{name:?}: name a plugin by its file name (as list_load_order lists it), not a path"));
    }
    let path = l.index.find(name).ok_or_else(|| format!("no plugin {name:?} in the setup's data folders"))?.to_path_buf();
    let spelled = path.file_name().map_or_else(|| name.to_string(), |n| n.to_string_lossy().into_owned());
    Ok((spelled, path))
}

/// `bytes` written over the plugin (`editcore`'s whole-file write, as the program's master tools
/// do), its one-time `.premaster.bak` made first when there is none, and its modified time kept
/// (in a Morrowind.ini setup the plugins' dates are the load order) but for one microsecond more,
/// so the scans' caches, keyed on size and time, still see that it changed. Answers what was said.
fn write_plugin_keeping_date(plugin: &Path, bytes: &[u8]) -> Result<Vec<String>, String> {
    let mut said = Vec::new();
    let when = std::fs::metadata(plugin).and_then(|m| m.modified()).ok();
    let backup = toolscore::masters::backup_path(plugin);
    if backup.exists() {
        said.push(format!("{}: kept as it was (the first master change's backup)", backup.display()));
    } else {
        std::fs::copy(plugin, &backup).map_err(|e| format!("{} could not be backed up ({e}): nothing was written", plugin.display()))?;
        said.push(format!("{}: as it was: {}", plugin.display(), backup.display()));
    }
    editcore::plugin_io::write_whole(plugin, bytes).map_err(|e| format!("{} could not be written: {e}", plugin.display()))?;
    if let Some(t) = when {
        let t = t + std::time::Duration::from_micros(1);
        if std::fs::File::options().write(true).open(plugin).and_then(|f| f.set_modified(t)).is_err() {
            said.push(format!("{}: its date could not be kept (it is now's)", plugin.display()));
        }
    }
    said.push(format!("{}: written", plugin.display()));
    Ok(said)
}

fn backup_note(plugin: &Path) -> String {
    let b = toolscore::masters::backup_path(plugin);
    let name = b.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    if b.exists() {
        format!("{name} is already there (from an earlier master change) and is kept: it is the plugin as it was before that change")
    } else {
        format!("the plugin as it is now is copied to {name} first (restore_backup puts it back)")
    }
}

/// `master` taken out of `plugin`'s header (the Tools page's Remove Master,
/// `toolscore::masters::remove_master`): the placed objects that came from it are dropped and those
/// of later masters renumbered. The plugin is copied once to `.premaster.bak` first. A dry run
/// without `token`.
pub fn remove_master(config: &Config, plugin: &str, master: &str, token: Option<&str>) -> Result<WriteAnswer, String> {
    may_write(config)?;
    let l = engine::load(config)?;
    let (name, path) = plugin_file(&l, plugin)?;
    let master = master.trim();
    if master.is_empty() {
        return Err("name the master to remove, as the plugin's header lists it".into());
    }
    let args = serde_json::json!({"plugin": name, "master": master.to_lowercase()}).to_string();
    let new = std::cell::RefCell::new(Vec::new());
    let work = || -> Result<Proposal, String> {
        let (out, r) = toolscore::masters::remove_master(&read(&path)?, master).map_err(|e| format!("{name} could not be read as a plugin: {e}"))?;
        if !r.removed {
            return Err(format!("{master:?} is not a master of {name}: its masters are {}", list_or_none(&r.remaining_masters)));
        }
        let mut p = Proposal::default();
        p.touched.push((
            path.clone(),
            format!("{} taken out of its masters; {} placed object(s) from it dropped, {} of later masters renumbered", r.master, r.references_dropped, r.references_remapped),
        ));
        p.notes.push(format!("masters after: {}", list_or_none(&r.remaining_masters)));
        for (cell, n) in r.dropped_by_cell.iter().take(CELLS_CAP) {
            p.notes.push(format!("dropped from {cell}: {n}"));
        }
        if r.dropped_by_cell.len() > CELLS_CAP {
            p.notes.push(format!("and {} more cell(s)", r.dropped_by_cell.len() - CELLS_CAP));
        }
        if l.cfg.content.iter().any(|c| c.eq_ignore_ascii_case(&r.master)) {
            p.notes.push(format!("{} is in the load order: the plugin may still need it", r.master));
        }
        p.notes.push(backup_note(&path));
        *new.borrow_mut() = out;
        Ok(p)
    };
    let apply = |_: &Proposal, _: &str| write_plugin_keeping_date(&path, &new.borrow());
    two_step(config, "remove_master", &args, token, work, apply)
}

/// `plugin`'s master `old` pointed at `new`, another plugin the data folders hold (the Tools page's
/// Rename Master, `toolscore::masters::rename_master`): its name and size go in the header and
/// every placed object stays. The plugin is copied once to `.premaster.bak` first. A dry run
/// without `token`.
pub fn rename_master(config: &Config, plugin: &str, old: &str, new: &str, token: Option<&str>) -> Result<WriteAnswer, String> {
    may_write(config)?;
    let l = engine::load(config)?;
    let (name, path) = plugin_file(&l, plugin)?;
    let (new_name, new_path) = plugin_file(&l, new)?;
    let old = old.trim();
    if old.is_empty() {
        return Err("name the master to rename, as the plugin's header lists it".into());
    }
    if new_path == path {
        return Err(format!("{name} cannot be its own master"));
    }
    let args = serde_json::json!({"plugin": name, "old": old.to_lowercase(), "new": new_name}).to_string();
    let bytes = std::cell::RefCell::new(Vec::new());
    let work = || -> Result<Proposal, String> {
        let size = std::fs::metadata(&new_path).map_err(|e| format!("{} could not be read: {e}", new_path.display()))?.len();
        let (out, r) = toolscore::masters::rename_master(&read(&path)?, old, &new_name, size).map_err(|e| format!("{name}: {e}"))?;
        if !r.renamed {
            return Err(format!("{old:?} is not a master of {name}: its masters are {}", list_or_none(&r.remaining_masters)));
        }
        let mut p = Proposal::default();
        p.touched.push((path.clone(), format!("master {old} renamed {new_name} ({size} bytes); every placed object kept")));
        // The new master's size goes in the header: the token covers it too.
        p.touched.push((new_path.clone(), "named as the new master (read only)".into()));
        p.notes.push(format!("masters after: {}", list_or_none(&r.remaining_masters)));
        p.notes.push(backup_note(&path));
        *bytes.borrow_mut() = out;
        Ok(p)
    };
    let apply = |_: &Proposal, _: &str| write_plugin_keeping_date(&path, &bytes.borrow());
    two_step(config, "rename_master", &args, token, work, apply)
}

// ------------------------------------------------------------------ delete_backups

/// Backups deleted (the Tools page's Backups, Delete): each picked from list_backups by its path,
/// only files whose names say they are backups. A dry run says what goes; nothing deleted can be
/// restored.
pub fn delete_backups(config: &Config, backups: &[String], token: Option<&str>) -> Result<WriteAnswer, String> {
    may_write(config)?;
    if backups.is_empty() {
        return Err("name the backups to delete, as list_backups lists them".into());
    }
    let (found, _) = engine::backups_found(config)?;
    let mut picked: Vec<PathBuf> = Vec::new();
    for b in backups {
        let p = pick_backup(&found, b)?.path.clone();
        if !picked.contains(&p) {
            picked.push(p);
        }
    }
    let named = |p: &PathBuf| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| toolscore::backups::classify(n).is_some());
    if let Some(p) = picked.iter().find(|p| !named(p)) {
        return Err(format!("{} is not a backup: nothing is deleted", p.display()));
    }
    let mut args: Vec<String> = picked.iter().map(|p| p.to_string_lossy().into_owned()).collect();
    args.sort();
    let work = || -> Result<Proposal, String> {
        let mut p = Proposal::default();
        for b in &picked {
            let size = std::fs::metadata(b).map(|m| m.len()).map_err(|e| format!("{}: {e}", b.display()))?;
            p.touched.push((b.clone(), format!("deleted ({size} bytes)")));
        }
        p.notes.push("a deleted backup cannot be restored".into());
        Ok(p)
    };
    let apply = |_: &Proposal, _: &str| -> Result<Vec<String>, String> {
        let n = toolscore::backups::delete(&picked);
        let left: Vec<String> = picked.iter().filter(|p| p.exists()).map(|p| p.display().to_string()).collect();
        let mut said = vec![format!("{n} backup(s) deleted")];
        if !left.is_empty() {
            said.push(format!("could not be deleted: {}", left.join(", ")));
        }
        Ok(said)
    };
    two_step(config, "delete_backups", &args.join("\n"), token, work, apply)
}

// ------------------------------------------------------------------ restore_plugin_dates

/// The dates kept beside a Morrowind.ini by the last write that set its plugins' dates: the
/// newest `Morrowind.ini.dates-<stamp>.json` (`ordercore::plain::restore_dates` reads the same).
fn newest_dates(ini: &Path) -> Option<PathBuf> {
    std::fs::read_dir(ini.parent()?)
        .ok()?
        .flatten()
        .filter(|e| {
            let n = e.file_name().to_string_lossy().into_owned();
            n.starts_with("Morrowind.ini.dates-") && n.ends_with(".json")
        })
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .max_by_key(|(t, _)| *t)
        .map(|(_, p)| p)
}

/// The plugin dates the last sort written to a Morrowind.ini set put back (the Load order page's
/// Restore dates, `ordercore::plain::restore_dates`); the dates file is renamed `.restored` so the
/// one before it is next. Only a Morrowind.ini setup has its order in its plugins' dates.
pub fn restore_plugin_dates(config: &Config, token: Option<&str>) -> Result<WriteAnswer, String> {
    may_write(config)?;
    let l = engine::load(config)?;
    if l.kind != "vanilla" {
        return Err("only the game's own install (a Morrowind.ini) has its load order in its plugins' dates".into());
    }
    let ini = l.cfg.files.first().cloned().ok_or("the install has no Morrowind.ini")?;
    let dates = newest_dates(&ini).ok_or_else(|| format!("no dates kept beside {}: no sort has set any", ini.display()))?;
    let work = || -> Result<Proposal, String> {
        let mut p = Proposal::default();
        let lines = ordercore::plain::restore_dates(&ini, true)?;
        p.touched.push((dates.clone(), "its dates put back, then renamed .restored".into()));
        p.notes.extend(lines);
        Ok(p)
    };
    let apply = |_: &Proposal, _: &str| -> Result<Vec<String>, String> { ordercore::plain::restore_dates(&ini, false) };
    two_step(config, "restore_plugin_dates", &dates.to_string_lossy(), token, work, apply)
}

// ------------------------------------------------------------------ sync_master_sizes

/// A plugin's master sizes made to match the masters installed (tes3cmd's `header
/// --synchronize`, the Tools page's master-size resync, `toolscore::tes3cmd::sync_master_sizes`):
/// only the size fields change, a one-time `.masterfix.bak` is made, and the plugin keeps its date.
pub fn sync_master_sizes(config: &Config, plugin: &str, token: Option<&str>) -> Result<WriteAnswer, String> {
    may_write(config)?;
    let l = engine::load(config)?;
    let (name, path) = plugin_file(&l, plugin)?;
    let find = |n: &str| l.index.find(n).map(Path::to_path_buf);
    let work = || -> Result<Proposal, String> {
        // Worked out on a copy: the tool writes where it reads.
        let scratch = Scratch::new()?;
        let copy = scratch.0.join(&name);
        std::fs::copy(&path, &copy).map_err(|e| format!("{} could not be read: {e}", path.display()))?;
        let (updated, unresolved) = toolscore::tes3cmd::sync_master_sizes(&copy, &find, false)?;
        let mut p = Proposal::default();
        if !updated.is_empty() {
            let fields: Vec<String> = updated.iter().map(|(m, old, new)| format!("{m} {old} -> {new}")).collect();
            p.touched.push((path.clone(), format!("master sizes set: {}", fields.join(", "))));
            for (m, _, _) in &updated {
                if let Some(mp) = find(m) {
                    p.touched.push((mp, "read only (its size)".into()));
                }
            }
            let bak = path.with_file_name(format!("{name}.masterfix.bak"));
            p.notes.push(if bak.exists() {
                format!("{} is already there and is kept", bak.display())
            } else {
                format!("the plugin as it is now is copied to {} first (restore_backup puts it back)", bak.display())
            });
        } else {
            p.notes.push(format!("{name}'s master sizes already match"));
        }
        if !unresolved.is_empty() {
            p.notes.push(format!("no data folder has {}: left as they are", unresolved.join(", ")));
        }
        Ok(p)
    };
    let apply = |_: &Proposal, _: &str| -> Result<Vec<String>, String> {
        let when = std::fs::metadata(&path).and_then(|m| m.modified()).ok();
        let (updated, _) = toolscore::tes3cmd::sync_master_sizes(&path, &find, true)?;
        let mut said = vec![format!("{}: {} master size(s) set", path.display(), updated.len())];
        if let Some(t) = when
            && std::fs::File::options().write(true).open(&path).and_then(|f| f.set_modified(t + std::time::Duration::from_micros(1))).is_err()
        {
            said.push(format!("{}: its date could not be kept (it is now's)", path.display()));
        }
        Ok(said)
    };
    two_step(config, "sync_master_sizes", &name.to_lowercase(), token, work, apply)
}

// ------------------------------------------------------------------ tes3cmd

/// A plugin tes3cmd changed: where, its new bytes and what changed in it.
type T3Write = (PathBuf, Vec<u8>, Vec<toolscore::recdiff::Change>);

/// A plugin a tes3cmd call wrote, kept for `tes3cmd_undo` while the server runs: the plugin, its
/// backup (the plugin as it was), a digest of what was written, and what changed record by record.
/// A note beside the backup (`toolscore::backups::UNDO_NOTE`) keeps the first three for a later run.
struct T3Done {
    path: PathBuf,
    before: PathBuf,
    after: Vec<u8>,
    changes: Vec<toolscore::recdiff::Change>,
}

static T3_DONE: std::sync::Mutex<Vec<T3Done>> = std::sync::Mutex::new(Vec::new());

fn digest(b: &[u8]) -> Vec<u8> {
    use sha2::Digest;
    sha2::Sha256::digest(b).to_vec()
}

/// The undo note beside a tes3cmd call's backup `before`.
fn t3_note(before: &Path) -> PathBuf {
    PathBuf::from(format!("{}{}", before.display(), toolscore::backups::UNDO_NOTE))
}

/// `plugin`'s undo note written beside `before` (its backup): its name and a digest of `after`, what
/// it now holds. What was said when the note could not be written (the undo then lasts this run).
fn t3_remember(plugin: &Path, before: &Path, after: &[u8]) -> Option<String> {
    let name = plugin.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let hex: String = digest(after).iter().map(|b| format!("{b:02x}")).collect();
    let note = serde_json::json!({"plugin": name, "after_sha256": hex}).to_string();
    std::fs::write(t3_note(before), note)
        .err()
        .map(|e| format!("{}: the note that lets tes3cmd_undo outlast this server could not be written ({e}); restore_backup still puts back the whole plugin", t3_note(before).display()))
}

/// The newest undo note beside `plugin` whose backup is still there, from this run or an earlier one:
/// the backup and the digest of what tes3cmd (or the last undo) wrote. The notes' stamps sort by time.
fn t3_recall(plugin: &Path) -> Option<(PathBuf, Vec<u8>)> {
    let dir = plugin.parent()?;
    let name = plugin.file_name()?.to_string_lossy().into_owned();
    let (head, tail) = (format!("{name}.bak-").to_lowercase(), toolscore::backups::UNDO_NOTE);
    let mut notes: Vec<PathBuf> = std::fs::read_dir(dir)
        .ok()?
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.file_name().map(|n| n.to_string_lossy().to_lowercase()).is_some_and(|n| n.starts_with(&head) && n.ends_with(tail)))
        .collect();
    notes.sort_by_key(|p| p.to_string_lossy().to_lowercase());
    notes.into_iter().rev().find_map(|note| {
        let s = note.to_string_lossy();
        let before = PathBuf::from(&s[..s.len() - tail.len()]);
        let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&note).ok()?).ok()?;
        let hex = v["after_sha256"].as_str().filter(|h| h.len() == 64)?;
        let after = (0..32).map(|i| u8::from_str_radix(&hex[2 * i..2 * i + 2], 16).ok()).collect::<Option<Vec<u8>>>()?;
        (v["plugin"].as_str()?.eq_ignore_ascii_case(&name) && before.is_file()).then_some((before, after))
    })
}

/// The commands `tes3cmd` refuses: those that run Perl, change only dates or the game's ini, or
/// are tes3cmd's own hidden ones.
fn t3_refused(verb: &str) -> Option<&'static str> {
    match verb {
        "" => Some("name a tes3cmd command: clean, header, delete, modify, fixit, multipatch, dump, diff, common, lint, stats and the rest"),
        "resetdates" => Some("resetdates only changes the plugins' dates: restore_plugin_dates and apply_sort set them"),
        "active" => Some("active changes the game's ini: the load order tools change the setup"),
        "run" => Some("run runs Perl code, which the built-in tes3cmd cannot"),
        v if v.starts_with('-') => Some("tes3cmd's commands that start with - are its own and not run here"),
        _ => None,
    }
}

/// Whether one of a command's own options is refused: those that name a file or folder to write
/// to or read code from (`--output`, `--backup-dir`, `--output-dir`, `--program-file`, `--run`).
fn t3_option_refused(token: &str) -> bool {
    let name = token.trim_start_matches('-').split('=').next().unwrap_or("").to_lowercase();
    token.starts_with('-') && matches!(name.as_str(), "output" | "backup-dir" | "output-dir" | "program-file" | "run")
}

/// The ending of a file tes3cmd would read as a plugin.
fn plugin_like(t: &str) -> bool {
    let low = t.to_lowercase();
    [".esp", ".esm", ".omwaddon", ".omwgame", ".ess", ".omwsave"].iter().any(|e| low.ends_with(e))
}

/// A command's options checked: no file named, no plugin named (`plugins` names those), no
/// path. A value starting `/` is allowed only after `--replace`, where it is a substitution.
fn t3_check_args(args: &[String]) -> Result<(), String> {
    let mut after_replace = false;
    for a in args {
        let t = a.trim();
        if t_is_option(t) {
            if t3_option_refused(t) {
                return Err(format!("{t}: tes3cmd's options that name a file or folder are not taken here (the server writes where its tools say)"));
            }
            after_replace = t.trim_start_matches('-').eq_ignore_ascii_case("replace");
            continue;
        }
        let pathlike = t.starts_with('\\') || t.split(['/', '\\']).any(|c| c == "..") || t.as_bytes().get(1) == Some(&b':');
        if plugin_like(t) {
            return Err(format!("{t}: name the plugins in `plugins`, by their names in the load order"));
        }
        if pathlike || (t.starts_with('/') && !after_replace) {
            return Err(format!("{t}: tes3cmd's options take no path here"));
        }
        after_replace = false;
    }
    Ok(())
}

fn t_is_option(t: &str) -> bool {
    t.starts_with('-') && t.len() > 1 && !t[1..].starts_with(|c: char| c.is_ascii_digit())
}

/// One record change as said: `WG_Tweaks.esp: removed MISC wg_cup`.
fn said_change(plugin: &str, c: &toolscore::recdiff::Change) -> String {
    let nth = if c.key.nth > 0 { format!(" (#{})", c.key.nth + 1) } else { String::new() };
    let detail = if c.detail.is_empty() { String::new() } else { format!(": {}", c.detail) };
    format!("{plugin}: {} {} {}{nth}{detail}", c.kind, c.key.tag, c.key.id)
}

/// The folder a new file a run made goes to: the one holding most of the plugins chosen, the
/// later one on a tie (as tes3cmd's own run puts multipatch.esp).
fn home_of(paths: &[PathBuf]) -> Option<PathBuf> {
    let mut count: Vec<(PathBuf, usize, usize)> = Vec::new();
    for (i, f) in paths.iter().enumerate() {
        let d = f.parent()?.to_path_buf();
        match count.iter_mut().find(|c| c.0 == d) {
            Some(c) => {
                c.1 += 1;
                c.2 = i;
            }
            None => count.push((d, 1, i)),
        }
    }
    count.into_iter().max_by_key(|c| (c.1, c.2)).map(|c| c.0)
}

/// The Tools page's tes3cmd, the one built in (tes3cmd-rs), over `plugins` of the load order:
/// `clean` (with `--replace --hide-backups`, as the page runs it) or any other command with
/// `args` its options. Worked out on copies (each plugin's masters read where they are), so the
/// dry run shows every record it would remove, add or change and the files it would make
/// (multipatch.esp); the token writes exactly that, each plugin backed up first
/// (`name.bak-<stamp>`) and its date kept. A command that changes nothing (dump, diff, lint)
/// answers its output with no token. An external tes3cmd and Perl code are never run.
pub fn tes3cmd(config: &Config, command: &str, args: &[String], plugins: &[String], token: Option<&str>) -> Result<WriteAnswer, String> {
    may_write(config)?;
    let verb = command.trim().to_lowercase();
    if let Some(why) = t3_refused(&verb) {
        return Err(why.into());
    }
    let tokens: Vec<String> = std::iter::once(verb.clone()).chain(args.iter().map(|a| a.trim().to_string()).filter(|a| !a.is_empty())).collect();
    if toolscore::tes3cmd::needs_perl(&tokens) {
        return Err("this command runs Perl code (modify --run, --program-file or a /e substitution), which the built-in tes3cmd cannot".into());
    }
    t3_check_args(&tokens[1..])?;
    let l = engine::load(config)?;
    let mut chosen: Vec<(String, PathBuf)> = Vec::new();
    for p in plugins {
        let (name, path) = plugin_file(&l, p)?;
        if !chosen.iter().any(|(n, _)| n.eq_ignore_ascii_case(&name)) {
            chosen.push((name, path));
        }
    }
    if chosen.is_empty() {
        return Err("name the plugins to run it on in `plugins`, as list_load_order lists them".into());
    }
    if chosen.len() > 64 {
        return Err(format!("{} plugins: at most 64 in one call", chosen.len()));
    }
    let order: Vec<String> = l.cfg.content.clone();
    let args_key = serde_json::json!({"command": tokens, "plugins": chosen.iter().map(|(n, _)| n.to_lowercase()).collect::<Vec<_>>()}).to_string();
    let writes: std::cell::RefCell<Vec<T3Write>> = std::cell::RefCell::new(Vec::new());
    let made: std::cell::RefCell<Vec<(PathBuf, Vec<u8>)>> = std::cell::RefCell::new(Vec::new());
    let work = || -> Result<Proposal, String> {
        writes.borrow_mut().clear();
        made.borrow_mut().clear();
        let scratch = Scratch::new()?;
        let copies = scratch.0.join("plugins");
        std::fs::create_dir_all(&copies).map_err(|e| format!("{}: {e}", copies.display()))?;
        let mut files = Vec::new();
        for (name, path) in &chosen {
            let c = copies.join(name);
            std::fs::copy(path, &c).map_err(|e| format!("{} could not be read: {e}", path.display()))?;
            files.push(c);
        }
        // The chosen plugins as copied (a master among them read as the run leaves it), the rest
        // where the data folders have them.
        let find = |n: &str| -> Option<PathBuf> {
            chosen.iter().position(|(c, _)| c.eq_ignore_ascii_case(n)).map(|i| files[i].clone()).or_else(|| l.index.find(n).map(Path::to_path_buf))
        };
        let (cmd, extra) = if verb == "clean" { ("clean", tokens[1..].to_vec()) } else { ("custom", tokens.clone()) };
        let r = toolscore::tes3cmd::run(&toolscore::tes3cmd::Engine::Builtin, cmd, &extra, &files, &find, &scratch.0.join("staging"), &order);
        let mut p = Proposal::default();
        p.notes.push(r.status.clone());
        let mut said: Vec<String> = Vec::new();
        for ((name, path), copy) in chosen.iter().zip(&files) {
            let (old, new) = (read(path)?, read(copy)?);
            if old == new {
                continue;
            }
            let changes = toolscore::recdiff::diff(&old, &new);
            let count = |k: &str| changes.iter().filter(|c| c.kind == k).count();
            p.touched.push((
                path.clone(),
                format!("tes3cmd {verb}: {} record(s) removed, {} added, {} changed (backed up first, its date kept)", count("removed"), count("added"), count("changed")),
            ));
            said.extend(changes.iter().map(|c| said_change(name, c)));
            p.sealed.push(new.clone());
            writes.borrow_mut().push((path.clone(), new, changes));
        }
        // A plugin the run made (multipatch.esp), beside most of the chosen plugins.
        let real: Vec<PathBuf> = chosen.iter().map(|(_, p)| p.clone()).collect();
        let home = home_of(&real);
        let mut new_files: Vec<PathBuf> = std::fs::read_dir(&copies)
            .map(|rd| rd.flatten().map(|e| e.path()).filter(|p| p.is_file()).collect())
            .unwrap_or_default();
        new_files.sort();
        for f in new_files {
            let n = f.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
            let tilde = n.rsplit_once('.').and_then(|(stem, _)| stem.rsplit_once('~')).is_some_and(|(_, d)| !d.is_empty() && d.bytes().all(|b| b.is_ascii_digit()));
            if chosen.iter().any(|(c, _)| c.eq_ignore_ascii_case(&n)) || !plugin_like(&n) || n.to_lowercase().ends_with(".ess") || tilde {
                continue;
            }
            let Some(dir) = home.as_ref() else { continue };
            let dest = dir.join(&n);
            let bytes = read(&f)?;
            p.touched.push((
                dest.clone(),
                if dest.exists() { format!("made by tes3cmd {verb} ({} bytes), over the one there (backed up first)", bytes.len()) } else { format!("made by tes3cmd {verb} ({} bytes): add it to the load order to use it", bytes.len()) },
            ));
            p.sealed.push(bytes.clone());
            made.borrow_mut().push((dest, bytes));
        }
        p.notes.extend(said);
        // The run's own log, last (file text is data).
        p.notes.extend(r.lines.iter().flat_map(|l| l.lines().map(str::to_string).collect::<Vec<_>>()).filter(|l| !l.trim().is_empty() && !l.contains(&*scratch.0.to_string_lossy())));
        Ok(p)
    };
    let apply = |_: &Proposal, stamp: &str| -> Result<Vec<String>, String> {
        let mut said = Vec::new();
        for (path, new, changes) in writes.borrow().iter() {
            let bak = backup(path, stamp)?;
            said.extend(write_keeping_date(path, new)?);
            said.push(format!("{}: as it was: {} (tes3cmd_undo puts its records back)", path.display(), bak.display()));
            let mut done = T3_DONE.lock().map_err(|_| "the tes3cmd runs are poisoned")?;
            done.retain(|d| d.path != *path);
            said.extend(t3_remember(path, &bak, new));
            done.push(T3Done { path: path.clone(), before: bak, after: digest(new), changes: changes.clone() });
        }
        for (dest, bytes) in made.borrow().iter() {
            if dest.exists() {
                said.push(format!("{}: as it was: {}", dest.display(), backup(dest, stamp)?.display()));
            }
            editcore::plugin_io::write_whole(dest, bytes).map_err(|e| format!("{} could not be written: {e}", dest.display()))?;
            said.push(format!("{}: written", dest.display()));
        }
        Ok(said)
    };
    two_step(config, "tes3cmd", &args_key, token, work, apply)
}

/// `bytes` written over `path` (editcore's whole-file write), its modified time kept but for one
/// microsecond more (a Morrowind.ini setup's dates are its load order; the caches see a change).
fn write_keeping_date(path: &Path, bytes: &[u8]) -> Result<Vec<String>, String> {
    let when = std::fs::metadata(path).and_then(|m| m.modified()).ok();
    editcore::plugin_io::write_whole(path, bytes).map_err(|e| format!("{} could not be written: {e}", path.display()))?;
    let mut said = vec![format!("{}: written", path.display())];
    if let Some(t) = when
        && std::fs::File::options().write(true).open(path).and_then(|f| f.set_modified(t + std::time::Duration::from_micros(1))).is_err()
    {
        said.push(format!("{}: its date could not be kept (it is now's)", path.display()));
    }
    Ok(said)
}

/// Records a `tes3cmd` call changed put back (the tes3cmd list's Undo selected,
/// `toolscore::recdiff::undo`): of `plugin`, those `records` names (`TAG id`, as the call's notes
/// list them), or every one. A removed record comes back where it was, a changed one as it was,
/// an added one is taken out. Refused when the plugin changed since. For this server's calls, and an
/// earlier run's through the note beside the backup (`t3_recall`), while that backup is there. A dry
/// run without `token`.
pub fn tes3cmd_undo(config: &Config, plugin: &str, records: Option<&[String]>, token: Option<&str>) -> Result<WriteAnswer, String> {
    may_write(config)?;
    let l = engine::load(config)?;
    let (name, path) = plugin_file(&l, plugin)?;
    let kept = {
        let done = T3_DONE.lock().map_err(|_| "the tes3cmd runs are poisoned")?;
        done.iter().find(|d| d.path == path).map(|d| (d.before.clone(), d.after.clone(), d.changes.clone()))
    };
    let (before_path, after, changes) = match kept {
        Some(k) => k,
        // An earlier run's call: what changed is what lies between its backup and the plugin, as
        // long as the plugin is still what that call (or the last undo) wrote.
        None => {
            let (before, after) = t3_recall(&path).ok_or_else(|| format!("no tes3cmd call changed {name} (none of this server's, and no note beside a backup of it from an earlier run): undo is for those"))?;
            let current = read(&path)?;
            if digest(&current) != after {
                return Err(format!("{name} has changed since tes3cmd wrote it: undo would lose that, so it is left as it is (restore_backup can put back the whole plugin)"));
            }
            let old = std::fs::read(&before).map_err(|e| format!("{name}'s copy from before tes3cmd ({}): {e}", before.display()))?;
            let changes = toolscore::recdiff::diff(&old, &current);
            (before, after, changes)
        }
    };
    let keys: Vec<toolscore::recdiff::Key> = match records {
        None => changes.iter().map(|c| c.key.clone()).collect(),
        Some(want) => {
            let mut keys = Vec::new();
            for w in want {
                let (tag, id) = w.trim().split_once(' ').ok_or_else(|| format!("{w:?}: name a record as `TAG id`, as tes3cmd's notes list it"))?;
                let hits: Vec<&toolscore::recdiff::Change> =
                    changes.iter().filter(|c| c.key.tag.eq_ignore_ascii_case(tag.trim()) && c.key.id.eq_ignore_ascii_case(id.trim())).collect();
                if hits.is_empty() {
                    return Err(format!("{w:?} is not among the {} change(s) tes3cmd made to {name}", changes.len()));
                }
                keys.extend(hits.into_iter().map(|c| c.key.clone()));
            }
            keys
        }
    };
    let keys: Vec<toolscore::recdiff::Key> = keys.into_iter().filter(|k| k.tag != "TES3").collect();
    if keys.is_empty() {
        return Err(format!("nothing to put back in {name}: tes3cmd's changes to it are undone"));
    }
    let args = serde_json::json!({"plugin": name.to_lowercase(), "records": keys.iter().map(|k| format!("{} {} {}", k.tag, k.id, k.nth)).collect::<Vec<_>>()}).to_string();
    let new = std::cell::RefCell::new(Vec::new());
    let work = || -> Result<Proposal, String> {
        let current = read(&path)?;
        if digest(&current) != after {
            return Err(format!("{name} has changed since tes3cmd wrote it: undo would lose that, so it is left as it is (restore_backup can put back the whole plugin)"));
        }
        let before = std::fs::read(&before_path).map_err(|e| format!("{name}'s copy from before tes3cmd ({}): {e}", before_path.display()))?;
        let out = toolscore::recdiff::undo(&before, &current, &keys);
        let mut p = Proposal::default();
        p.touched.push((path.clone(), format!("{} record(s) put back as they were before tes3cmd (backed up first, its date kept)", keys.len())));
        p.touched.push((before_path.clone(), "read (the plugin as it was)".into()));
        let back: std::collections::HashSet<(String, String, u32)> = keys.iter().map(|k| (k.tag.to_lowercase(), k.id.to_lowercase(), k.nth)).collect();
        p.notes.extend(changes.iter().filter(|c| back.contains(&(c.key.tag.to_lowercase(), c.key.id.to_lowercase(), c.key.nth))).map(|c| format!("put back: {}", said_change(&name, c))));
        p.sealed.push(out.clone());
        *new.borrow_mut() = out;
        Ok(p)
    };
    let apply = |_: &Proposal, stamp: &str| -> Result<Vec<String>, String> {
        let bytes = new.borrow();
        let bak = backup(&path, stamp)?;
        let mut said = write_keeping_date(&path, &bytes)?;
        said.push(format!("{}: as it was: {}", path.display(), bak.display()));
        let before = std::fs::read(&before_path).unwrap_or_default();
        said.extend(t3_remember(&path, &before_path, &bytes));
        let mut done = T3_DONE.lock().map_err(|_| "the tes3cmd runs are poisoned")?;
        done.retain(|d| d.path != path);
        let changes = toolscore::recdiff::diff(&before, &bytes);
        if changes.iter().all(|c| c.key.tag == "TES3") {
            said.push(format!("{name} is as it was before tes3cmd"));
        }
        done.push(T3Done { path: path.clone(), before: before_path.clone(), after: digest(&bytes), changes });
        Ok(said)
    };
    two_step(config, "tes3cmd_undo", &args, token, work, apply)
}

#[cfg(test)]
mod t3_note_tests {
    use super::*;

    #[test]
    fn the_undo_note_outlasts_the_run_and_follows_its_backup() {
        let dir = std::env::temp_dir().join(format!("wg-mcp-t3note-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let plugin = dir.join("Mod.esp");
        std::fs::write(&plugin, b"after").unwrap();
        assert!(t3_recall(&plugin).is_none(), "no note, nothing to undo");
        let old = dir.join("Mod.esp.bak-20260101-120000");
        std::fs::write(&old, b"before").unwrap();
        assert!(t3_remember(&plugin, &old, b"after").is_none());
        assert_eq!(t3_recall(&plugin), Some((old.clone(), digest(b"after"))));
        // The newest note wins; one whose backup is gone is passed over, as is another plugin's.
        let new = dir.join("Mod.esp.bak-20260102-120000");
        std::fs::write(&new, b"before2").unwrap();
        assert!(t3_remember(&plugin, &new, b"after2").is_none());
        assert_eq!(t3_recall(&plugin).map(|r| r.0), Some(new.clone()));
        assert_eq!(toolscore::backups::delete(std::slice::from_ref(&new)), 1);
        assert_eq!(t3_recall(&plugin).map(|r| r.0), Some(old.clone()));
        std::fs::write(dir.join("Mod.esp.bak-20260103-120000"), b"x").unwrap();
        std::fs::write(dir.join("Mod.esp.bak-20260103-120000.tes3cmd.json"), r#"{"plugin":"Other.esp","after_sha256":"00"}"#).unwrap();
        assert_eq!(t3_recall(&plugin).map(|r| r.0), Some(old));
        let _ = std::fs::remove_dir_all(&dir);
    }
}

fn list_or_none(v: &[String]) -> String {
    if v.is_empty() { "none".into() } else { v.join(", ") }
}

#[cfg(test)]
mod lock_tests {
    use super::*;

    #[test]
    fn one_writer_per_setup_across_servers() {
        let _guard = TEST_WRITE_LOCK.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        let setup = std::env::temp_dir().join(format!("wg-mcp-lock-{}.cfg", std::process::id()));
        std::fs::write(&setup, "").unwrap();
        let config = Config { setup: setup.to_string_lossy().into_owned(), ..Config::default() };
        // Another server's hold is another open of the same lock file.
        let other = || std::fs::OpenOptions::new().create(true).truncate(false).write(true).open(lock_file(&config.setup)).unwrap();

        let held = writer(&config).unwrap();
        assert_eq!(writer(&config).err().as_deref(), Some(BUSY), "this server writes one thing at a time");
        assert!(matches!(other().try_lock(), Err(std::fs::TryLockError::WouldBlock)), "another server waits");
        drop(held);

        let theirs = other();
        theirs.try_lock().unwrap();
        assert!(writer(&config).err().unwrap().contains("another Wraithguard server"));
        theirs.unlock().unwrap();
        drop(writer(&config).unwrap());
        let _ = std::fs::remove_file(lock_file(&config.setup));
        let _ = std::fs::remove_file(setup);
    }
}

// ------------------------------------------------------------------ land_meta_write (G-16)

/// A layer's settings as `land_meta_write` takes them.
#[derive(Debug, Clone, serde::Deserialize, serde::Serialize, schemars::JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct LayerSetting {
    /// `height_map`, `vertex_colors`, `texture_indices` or `world_map_data`.
    pub name: String,
    /// False: this plugin's changes to the layer are left out (default true).
    pub included: Option<bool>,
    /// `Auto` (default), `Resolve`, `Overwrite`, `Ignore` or `Curvature`.
    pub strategy: Option<String>,
}

/// A plugin's `.mergedlands.toml` written as the Land page's Merge Settings editor writes it
/// (`landcore::meta::write_settings`: the header and every layer spelled out). Layers not named
/// keep what the file says (or the defaults). A file already there is copied to
/// `.bak-<stamp>` first. A dry run without `token`.
pub fn land_meta_write(config: &Config, plugin: &str, meta_type: Option<&str>, layers: &[LayerSetting], token: Option<&str>) -> Result<WriteAnswer, String> {
    use landcore::meta::{self, LAYER_NAMES, MergeSettings, PluginMeta, Strategy};
    may_write(config)?;
    let l = engine::load(config)?;
    let (name, path) = plugin_file(&l, plugin)?;
    let file = meta::meta_path_for(&path);
    let current = meta::load_meta(&path).map_err(|e| format!("{}: {} (fix or delete it by hand first)", file.display(), e.0))?;
    let kind = match meta_type.map(str::trim).filter(|s| !s.is_empty()) {
        None => current.meta_type.clone(),
        Some(k) => meta::META_TYPES.iter().find(|m| m.eq_ignore_ascii_case(k)).map(|m| (*m).to_string()).ok_or_else(|| format!("meta_type {k:?}: {}", meta::META_TYPES.join(", ")))?,
    };
    let mut set: Vec<(String, MergeSettings)> = current.full().into_iter().map(|(n, s)| (n.to_string(), s)).collect();
    for want in layers {
        let n = want.name.trim();
        let slot = set.iter_mut().find(|(k, _)| k.eq_ignore_ascii_case(n)).ok_or_else(|| {
            format!("layer {n:?}: {}", LAYER_NAMES.iter().map(|(k, _)| *k).collect::<Vec<_>>().join(", "))
        })?;
        if let Some(i) = want.included {
            slot.1.included = i;
        }
        if let Some(s) = want.strategy.as_deref() {
            slot.1.conflict_strategy = Strategy::ALL
                .iter()
                .copied()
                .find(|x| x.name().eq_ignore_ascii_case(s.trim()))
                .ok_or_else(|| format!("strategy {s:?}: {}", meta::STRATEGY_NAMES.join(", ")))?;
        }
    }
    let new = PluginMeta { meta_type: kind.clone(), layers: set };
    let text = format!("{}{}", meta::template_header(), meta::render_meta(&new, true));
    let args = serde_json::json!({"plugin": name.to_lowercase(), "meta_type": kind, "layers": layers}).to_string();
    let work = || -> Result<Proposal, String> {
        let mut p = Proposal::default();
        p.file(file.clone(), text.clone().into_bytes());
        if new.is_previous_merge() {
            p.notes.push(format!("meta_type MergedLands marks {name} as a plugin Merge Lands wrote: the merge leaves it out altogether"));
        }
        if file.is_file() {
            p.notes.push(format!("{} as it is is copied to {}.bak-<stamp> first", file.display(), file.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()));
        }
        p.notes.push("Merge Lands reads it on its next run: merge_lands' dry run shows the effect.".into());
        Ok(p)
    };
    let apply = |_: &Proposal, stamp: &str| -> Result<Vec<String>, String> {
        let mut said = Vec::new();
        if file.is_file() {
            said.push(format!("{}: as it was: {}", file.display(), backup(&file, stamp)?.display()));
        }
        let wrote = meta::write_settings(&path, &new).map_err(|e| e.0)?;
        said.push(format!("{}: written", wrote.display()));
        Ok(said)
    };
    two_step(config, "land_meta_write", &args, token, work, apply)
}
