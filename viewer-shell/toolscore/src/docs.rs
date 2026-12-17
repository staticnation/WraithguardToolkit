//! The program's own Markdown documents, for the viewer's Help page: read with comrak (CommonMark; GitHub's
//! tables, strikethrough, task lists, autolinks and alerts; footnotes, definition lists, highlight, subscript,
//! superscript, math in backticks, multi-line quotes, wiki links and front matter; `options` says which are on and
//! why the rest are not) and turned into a tree of blocks the page builds with DOM calls (`render`,
//! `blocks_json`). There is no HTML anywhere between this and the page: every string in the
//! tree is text, raw HTML in a document comes out as text, and a link or an image whose address has a scheme
//! other than http, https, mailto or `#` is only its words. (Until 2026-12 this was a hand-written subset
//! renderer that wrote HTML, held byte for byte to the Python's; its history is in the changelog.)

use comrak::nodes::{AlertType, AstNode, ListType, NodeValue, TableAlignment};
use comrak::{Arena, Options, parse_document};
use std::path::{Path, PathBuf};

/// The documents the Help offers, in menu order (`HELP_DOCUMENTS`), with their titles.
pub const DOCUMENTS: [(&str, &str); 4] = [
    ("QUICKSTART.md", "Quick start"),
    ("README.md", "Read me"),
    ("FAQ.md", "Questions"),
    ("MLOX_RULES.md", "Writing mlox rules"),
];

/// A run of text inside a block. Strings are plain text: nothing here is markup.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Inline {
    Text(String),
    Code(String),
    Strong(Vec<Inline>),
    Em(Vec<Inline>),
    Del(Vec<Inline>),
    /// `href` is vetted (`safe_href`): http, https, mailto, `#` or a relative path.
    Link { href: String, children: Vec<Inline> },
    Image { src: String, alt: String },
    /// A hard line break.
    Break,
    /// `==highlighted==`
    Mark(Vec<Inline>),
    /// `^super^`
    Sup(Vec<Inline>),
    /// `~sub~`
    Sub(Vec<Inline>),
    /// ``$`math`$``: the source, shown as it is; nothing here typesets it.
    Math { source: String },
    /// A reference to footnote number `n` (1, 2, ... in the order the document first mentions them).
    FootnoteRef(usize),
}

/// The five kinds of alert (`> [!NOTE]`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AlertKind {
    Note,
    Tip,
    Important,
    Warning,
    Caution,
}

/// One term of a definition list and what it is defined as (one block list for each `: definition`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DescItem {
    pub term: Vec<Inline>,
    pub details: Vec<Vec<Block>>,
}

/// One footnote: its number and what it says.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Footnote {
    pub number: usize,
    pub blocks: Vec<Block>,
}

/// How a table column is aligned.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Align {
    None,
    Left,
    Center,
    Right,
}

/// One entry of a list: the words of its first paragraph, the blocks after them (more paragraphs, code, lists
/// nested under it), and, for a task list, whether the box is ticked.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ListItem {
    pub text: Vec<Inline>,
    pub nested: Vec<Block>,
    pub checked: Option<bool>,
}

/// One block of a document.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Block {
    Heading { level: usize, id: String, children: Vec<Inline> },
    Paragraph(Vec<Inline>),
    Code(String),
    Rule,
    Quote(Vec<Block>),
    List { ordered: bool, start: usize, items: Vec<ListItem> },
    Table { align: Vec<Align>, head: Vec<Vec<Inline>>, rows: Vec<Vec<Vec<Inline>>> },
    /// A note, tip, important, warning or caution, with a title of its own when the document gives one.
    Alert { kind: AlertKind, title: Option<String>, blocks: Vec<Block> },
    DescList(Vec<DescItem>),
    /// The document's footnotes, last.
    Footnotes(Vec<Footnote>),
}

/// One rendered document: its blocks and its headings as `(level, text, id)`.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Rendered {
    pub blocks: Vec<Block>,
    pub headings: Vec<(usize, String, String)>,
}

/// A unique anchor id for a heading (`_slug`): lower case, runs of anything but `a-z0-9`
/// one `-`, `section` when nothing is left, `-2`, `-3` ... when it repeats.
fn slug(text: &str, used: &mut Vec<String>) -> String {
    let mut base = String::new();
    let mut dash = false;
    for c in text.to_lowercase().chars() {
        if c.is_ascii_lowercase() || c.is_ascii_digit() {
            base.push(c);
            dash = false;
        } else if !dash {
            base.push('-');
            dash = true;
        }
    }
    let base = base.trim_matches('-');
    let base = if base.is_empty() { "section" } else { base };
    let mut s = base.to_string();
    let mut n = 2;
    while used.contains(&s) {
        s = format!("{base}-{n}");
        n += 1;
    }
    used.push(s.clone());
    s
}

/// A link target vetted (`_safe_href`): the target, or `None` for a scheme that is not allowed.
fn safe_href(url: &str) -> Option<String> {
    let url = url.trim();
    let low = url.to_lowercase();
    if ["http://", "https://", "mailto:", "#"].iter().any(|s| low.starts_with(s)) {
        return Some(url.to_string());
    }
    if low.split('/').next().unwrap_or("").contains(':') {
        return None;
    }
    Some(url.to_string())
}

/// The options the Help documents are read with: CommonMark, GitHub's four (strikethrough, tables, task lists,
/// autolinks) and alerts, and the extensions that add something to a document without taking from one already
/// written (`options_leave_the_shipped_documents_alone` holds that to the documents). Left off, each for its reason:
/// `insert` (`++x++`; it turns `**+ New**` into literal asterisks), `math_dollars` (`$x$`; it takes `$PATH, ($a)`
/// and `*$x*` for maths, so maths is written in backticks, ``$`x`$``), `underline` (`__word__` is strong in
/// CommonMark), `spoiler`, `greentext`, `subtext`, `header_id_prefix` (the ids are made here), the Obsidian and
/// Phoenix ones and `shortcodes` (emoji names; a dependency for little), `grid_table` and `block_directive` (little
/// use), and every kind of `attributes` (a document must not be able to set an element's attributes). `^` and `~`
/// pair up as super- and subscript, so a caret or tilde in plain text is written `\^` or `\~`.
fn options() -> Options<'static> {
    let mut o = Options::default();
    let e = &mut o.extension;
    e.strikethrough = true;
    e.table = true;
    e.tasklist = true;
    e.autolink = true;
    e.alerts = true;
    e.footnotes = true;
    e.inline_footnotes = true;
    e.description_lists = true;
    e.front_matter_delimiter = Some("---".to_string());
    e.highlight = true;
    e.subscript = true;
    e.superscript = true;
    e.math_code = true;
    e.multiline_block_quotes = true;
    e.wikilinks_title_after_pipe = true;
    e.cjk_friendly_emphasis = true;
    o
}

/// A wiki link's address as a link: `[[README]]` is the document `README.md`, `[[README#top]]` its heading `top`;
/// an address that already names a file, or an address of the web, is left as it is.
fn wiki_href(url: &str) -> String {
    let (page, anchor) = match url.split_once('#') {
        Some((p, a)) => (p, Some(a)),
        None => (url, None),
    };
    let page = if page.is_empty() || page.contains(['.', ':', '/']) { page.to_string() } else { format!("{page}.md") };
    match anchor {
        Some(a) => format!("{page}#{a}"),
        None => page,
    }
}

/// The plain words of some inline nodes (a heading's text for its anchor, an image's alt).
fn plain(nodes: &[Inline]) -> String {
    let mut out = String::new();
    for n in nodes {
        match n {
            Inline::Text(t) | Inline::Code(t) => out.push_str(t),
            Inline::Strong(c) | Inline::Em(c) | Inline::Del(c) | Inline::Mark(c) | Inline::Sup(c) | Inline::Sub(c) => out.push_str(&plain(c)),
            Inline::Math { source } => out.push_str(source),
            Inline::FootnoteRef(_) => {}
            Inline::Link { children, .. } => out.push_str(&plain(children)),
            Inline::Image { alt, .. } => out.push_str(alt),
            Inline::Break => out.push(' '),
        }
    }
    out
}

/// Adjacent runs of text joined: comrak ends one at every character it looked at twice.
fn join_text(nodes: Vec<Inline>) -> Vec<Inline> {
    let mut out: Vec<Inline> = Vec::with_capacity(nodes.len());
    for n in nodes {
        match (out.last_mut(), n) {
            (Some(Inline::Text(a)), Inline::Text(b)) => a.push_str(&b),
            (_, n) => out.push(n),
        }
    }
    out
}

/// The inline nodes under `node`.
fn inlines<'a>(node: &'a AstNode<'a>) -> Vec<Inline> {
    let mut out = Vec::new();
    for child in node.children() {
        let value = child.data.borrow().value.clone();
        match value {
            NodeValue::Text(t) => out.push(Inline::Text(t.into_owned())),
            NodeValue::SoftBreak => out.push(Inline::Text(" ".to_string())),
            NodeValue::LineBreak => out.push(Inline::Break),
            NodeValue::Code(c) => out.push(Inline::Code(c.literal)),
            // Raw HTML is not passed on: it is shown as the text it is.
            NodeValue::HtmlInline(h) => out.push(Inline::Text(h)),
            NodeValue::Emph(_) => out.push(Inline::Em(inlines(child))),
            NodeValue::Strong(_) => out.push(Inline::Strong(inlines(child))),
            NodeValue::Strikethrough(_) => out.push(Inline::Del(inlines(child))),
            NodeValue::Highlight => out.push(Inline::Mark(inlines(child))),
            NodeValue::Superscript => out.push(Inline::Sup(inlines(child))),
            NodeValue::Subscript => out.push(Inline::Sub(inlines(child))),
            NodeValue::Math(m) => out.push(Inline::Math { source: m.literal }),
            NodeValue::FootnoteReference(r) => out.push(Inline::FootnoteRef(r.ix as usize)),
            NodeValue::WikiLink(w) => {
                let children = inlines(child);
                // `![[picture]]` embeds in Obsidian; here it is only its words.
                match safe_href(&wiki_href(&w.url)).filter(|_| !w.embed) {
                    Some(href) => out.push(Inline::Link { href, children }),
                    None => out.extend(children),
                }
            }
            NodeValue::Link(l) => {
                let children = inlines(child);
                match safe_href(&l.url) {
                    Some(href) => out.push(Inline::Link { href, children }),
                    None => out.extend(children),
                }
            }
            NodeValue::Image(l) => {
                let alt = plain(&inlines(child));
                match safe_href(&l.url) {
                    Some(src) => out.push(Inline::Image { src, alt }),
                    None => out.push(Inline::Text(alt)),
                }
            }
            // Anything else the parser could make (it makes nothing of the kinds switched off): its words.
            _ => out.extend(inlines(child)),
        }
    }
    join_text(out)
}

struct Reader {
    slugs: Vec<String>,
    headings: Vec<(usize, String, String)>,
    /// The footnotes met, in the order the parser puts them (the order they were first mentioned).
    footnotes: Vec<Footnote>,
}

impl Reader {
    fn blocks<'a>(&mut self, node: &'a AstNode<'a>) -> Vec<Block> {
        let mut out = Vec::new();
        for child in node.children() {
            let value = child.data.borrow().value.clone();
            match value {
                NodeValue::Paragraph => out.push(Block::Paragraph(inlines(child))),
                NodeValue::Heading(h) => {
                    let children = inlines(child);
                    let words = plain(&children);
                    // The id is made as it always was, from the words without the characters Markdown marks with, so the
                    // anchors the documents already link to stay the same.
                    let key: String = words.chars().filter(|c| !matches!(c, '`' | '*' | '_' | '~')).collect();
                    let id = slug(&key, &mut self.slugs);
                    let level = usize::from(h.level).clamp(1, 6);
                    self.headings.push((level, words, id.clone()));
                    out.push(Block::Heading { level, id, children });
                }
                NodeValue::CodeBlock(c) => out.push(Block::Code(c.literal.trim_end_matches('\n').to_string())),
                NodeValue::ThematicBreak(_) => out.push(Block::Rule),
                NodeValue::BlockQuote | NodeValue::MultilineBlockQuote(_) => out.push(Block::Quote(self.blocks(child))),
                NodeValue::FrontMatter(_) => {}
                NodeValue::Alert(a) => {
                    let kind = match a.alert_type {
                        AlertType::Note => AlertKind::Note,
                        AlertType::Tip => AlertKind::Tip,
                        AlertType::Important => AlertKind::Important,
                        AlertType::Warning => AlertKind::Warning,
                        AlertType::Caution => AlertKind::Caution,
                        // a kind comrak may add later is a note until the page learns it
                        _ => AlertKind::Note,
                    };
                    out.push(Block::Alert { kind, title: a.title.clone().filter(|t| !t.trim().is_empty()), blocks: self.blocks(child) });
                }
                NodeValue::DescriptionList => out.push(self.desc_list(child)),
                NodeValue::FootnoteDefinition(_) => {
                    let blocks = self.blocks(child);
                    let number = self.footnotes.len() + 1;
                    self.footnotes.push(Footnote { number, blocks });
                }
                // Raw HTML is shown as the text it is.
                NodeValue::HtmlBlock(h) => out.push(Block::Paragraph(vec![Inline::Text(h.literal.trim_end().to_string())])),
                NodeValue::List(l) => {
                    let items = child.children().map(|item| self.item(item)).collect();
                    out.push(Block::List { ordered: l.list_type == ListType::Ordered, start: l.start, items });
                }
                NodeValue::Table(t) => {
                    let align = t
                        .alignments
                        .iter()
                        .map(|a| match a {
                            TableAlignment::None => Align::None,
                            TableAlignment::Left => Align::Left,
                            TableAlignment::Center => Align::Center,
                            TableAlignment::Right => Align::Right,
                        })
                        .collect();
                    let mut rows: Vec<Vec<Vec<Inline>>> = child.children().map(|r| r.children().map(inlines).collect()).collect();
                    let head = if rows.is_empty() { Vec::new() } else { rows.remove(0) };
                    out.push(Block::Table { align, head, rows });
                }
                // Blocks the parser makes only when an extension this reader leaves off is on.
                _ => out.extend(self.blocks(child)),
            }
        }
        out
    }

    /// A definition list: each term with its definitions; a definition with no term of its own (`: another`) is one more
    /// of the term above it.
    fn desc_list<'a>(&mut self, node: &'a AstNode<'a>) -> Block {
        let mut items: Vec<DescItem> = Vec::new();
        for item in node.children() {
            let mut term: Option<Vec<Inline>> = None;
            let mut details: Vec<Vec<Block>> = Vec::new();
            for part in item.children() {
                let value = part.data.borrow().value.clone();
                match value {
                    NodeValue::DescriptionTerm => term = Some(part.children().flat_map(inlines).collect()),
                    NodeValue::DescriptionDetails => details.push(self.blocks(part)),
                    _ => {}
                }
            }
            match (term, items.last_mut()) {
                (Some(term), _) => items.push(DescItem { term: join_text(term), details }),
                (None, Some(last)) => last.details.extend(details),
                (None, None) => items.push(DescItem { term: Vec::new(), details }),
            }
        }
        Block::DescList(items)
    }

    fn item<'a>(&mut self, node: &'a AstNode<'a>) -> ListItem {
        let checked = match node.data.borrow().value {
            NodeValue::TaskItem(ref t) => Some(t.symbol.is_some()),
            _ => None,
        };
        let mut blocks = self.blocks(node);
        let text = match blocks.first() {
            Some(Block::Paragraph(_)) => match blocks.remove(0) {
                Block::Paragraph(p) => p,
                _ => Vec::new(),
            },
            _ => Vec::new(),
        };
        ListItem { text, nested: blocks, checked }
    }
}

/// Markdown to blocks: the blocks and the headings found.
pub fn render(text: &str) -> Rendered {
    let arena = Arena::new();
    let root = parse_document(&arena, text, &options());
    let mut reader = Reader { slugs: Vec::new(), headings: Vec::new(), footnotes: Vec::new() };
    let mut blocks = reader.blocks(root);
    if !reader.footnotes.is_empty() {
        blocks.push(Block::Footnotes(std::mem::take(&mut reader.footnotes)));
    }
    Rendered { blocks, headings: reader.headings }
}

/// Inline nodes as JSON for the page: a plain run of text is a string, anything else an object
/// with a `t` (`code`, `strong`, `em`, `del`, `a`, `img`, `br`, `mark`, `sup`, `sub`, `math`, `fnref`).
pub fn inlines_json(nodes: &[Inline]) -> serde_json::Value {
    use serde_json::json;
    nodes
        .iter()
        .map(|n| match n {
            Inline::Text(t) => json!(t),
            Inline::Code(t) => json!({"t": "code", "s": t}),
            Inline::Strong(c) => json!({"t": "strong", "c": inlines_json(c)}),
            Inline::Em(c) => json!({"t": "em", "c": inlines_json(c)}),
            Inline::Del(c) => json!({"t": "del", "c": inlines_json(c)}),
            Inline::Link { href, children } => json!({"t": "a", "href": href, "c": inlines_json(children)}),
            Inline::Image { src, alt } => json!({"t": "img", "src": src, "alt": alt}),
            Inline::Break => json!({"t": "br"}),
            Inline::Mark(c) => json!({"t": "mark", "c": inlines_json(c)}),
            Inline::Sup(c) => json!({"t": "sup", "c": inlines_json(c)}),
            Inline::Sub(c) => json!({"t": "sub", "c": inlines_json(c)}),
            Inline::Math { source } => json!({"t": "math", "s": source}),
            Inline::FootnoteRef(n) => json!({"t": "fnref", "n": n}),
        })
        .collect()
}

fn align_name(a: Align) -> serde_json::Value {
    match a {
        Align::None => serde_json::Value::Null,
        Align::Left => "left".into(),
        Align::Center => "center".into(),
        Align::Right => "right".into(),
    }
}

/// Blocks as JSON for the page: each an object with a `t` (`h`, `p`, `pre`, `hr`, `quote`, `ul`,
/// `ol`, `table`, `alert`, `dl`, `footnotes`); the page builds elements from it and writes no markup. A list item is
/// `{t: "li", c: its words, n: its blocks}`, with `check` (true or false) on a task item; an ordered
/// list has `start` when it does not begin at 1; a table has `align`, one of `left`, `center`, `right` or null per column.
pub fn blocks_json(blocks: &[Block]) -> serde_json::Value {
    use serde_json::json;
    blocks
        .iter()
        .map(|b| match b {
            Block::Heading { level, id, children } => json!({"t": "h", "level": level, "id": id, "c": inlines_json(children)}),
            Block::Paragraph(c) => json!({"t": "p", "c": inlines_json(c)}),
            Block::Code(t) => json!({"t": "pre", "s": t}),
            Block::Rule => json!({"t": "hr"}),
            Block::Quote(inner) => json!({"t": "quote", "c": blocks_json(inner)}),
            Block::List { ordered, start, items } => {
                let items: Vec<serde_json::Value> = items
                    .iter()
                    .map(|it| {
                        let mut li = json!({"t": "li", "c": inlines_json(&it.text), "n": blocks_json(&it.nested)});
                        if let Some(c) = it.checked {
                            li["check"] = json!(c);
                        }
                        li
                    })
                    .collect();
                let mut l = json!({"t": if *ordered { "ol" } else { "ul" }, "c": items});
                if *ordered && *start != 1 {
                    l["start"] = json!(start);
                }
                l
            }
            Block::Table { align, head, rows } => json!({
                "t": "table",
                "align": align.iter().map(|a| align_name(*a)).collect::<Vec<_>>(),
                "head": head.iter().map(|c| inlines_json(c)).collect::<Vec<_>>(),
                "rows": rows.iter().map(|r| r.iter().map(|c| inlines_json(c)).collect::<Vec<_>>()).collect::<Vec<_>>(),
            }),
            Block::Alert { kind, title, blocks } => json!({
                "t": "alert",
                "kind": match kind { AlertKind::Note => "note", AlertKind::Tip => "tip", AlertKind::Important => "important", AlertKind::Warning => "warning", AlertKind::Caution => "caution" },
                "title": title,
                "c": blocks_json(blocks),
            }),
            Block::DescList(items) => json!({
                "t": "dl",
                "c": items.iter().map(|i| json!({"term": inlines_json(&i.term), "details": i.details.iter().map(|d| blocks_json(d)).collect::<Vec<_>>()})).collect::<Vec<_>>(),
            }),
            Block::Footnotes(notes) => json!({"t": "footnotes", "c": notes.iter().map(|f| json!({"n": f.number, "c": blocks_json(&f.blocks)})).collect::<Vec<_>>()}),
        })
        .collect()
}

/// The name the MOMW Tools Pack gives a document, inside the folder beside the binaries: `README.md` is
/// `Readmes/README-Wraithguard.md` (its build script copies each of ours there under the program's name, so one
/// `Readmes` folder holds every tool's). `None` for a name that is not a `.md` file.
pub fn pack_name(name: &str) -> Option<PathBuf> {
    let stem = name.len().checked_sub(3).filter(|&i| name.is_char_boundary(i) && name[i..].eq_ignore_ascii_case(".md")).map(|i| &name[..i])?;
    (!stem.is_empty()).then(|| Path::new("Readmes").join(format!("{stem}-Wraithguard.md")))
}

/// Where a document is (`doc_path`): the first of `dirs` holding it, as `name` or under the MOMW Tools Pack's
/// name (`pack_name`). Each folder is looked in for both before the next one, so the nearest copy wins: in the
/// pack the binaries' own `Readmes/` comes before any `README.md` in the folders above it.
pub fn locate(name: &str, dirs: &[PathBuf]) -> Option<PathBuf> {
    let pack = pack_name(name);
    dirs.iter().flat_map(|d| std::iter::once(d.join(name)).chain(pack.as_ref().map(|p| d.join(p)))).find(|p| p.is_file())
}

/// The folders the documents may be in, for the viewer: `given` first (what Wraithguard
/// passes), then the program's own folder and the three above it (a build tree's
/// `target/release` sits three below the checkout).
pub fn search_dirs(given: &[String], exe: Option<&Path>) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = given.iter().filter(|g| !g.is_empty()).map(PathBuf::from).collect();
    if let Some(dir) = exe.and_then(Path::parent) {
        out.extend(dir.ancestors().take(4).map(Path::to_path_buf));
    }
    out
}


#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    #[test]
    fn the_tools_packs_names_are_found() {
        assert_eq!(pack_name("README.md"), Some(Path::new("Readmes").join("README-Wraithguard.md")));
        assert_eq!(pack_name("MLOX_RULES.MD"), Some(Path::new("Readmes").join("MLOX_RULES-Wraithguard.md")));
        assert_eq!(pack_name(".md"), None);
        assert_eq!(pack_name("notes.txt"), None);
        let root = std::env::temp_dir().join(format!("wg-docs-pack-{}", std::process::id()));
        let (near, far) = (root.join("bin"), root.clone());
        std::fs::create_dir_all(near.join("Readmes")).unwrap();
        std::fs::write(near.join("Readmes").join("README-Wraithguard.md"), "pack").unwrap();
        std::fs::write(far.join("README.md"), "another tool's").unwrap();
        std::fs::write(near.join("FAQ.md"), "plain").unwrap();
        std::fs::write(near.join("Readmes").join("FAQ-Wraithguard.md"), "pack").unwrap();
        let dirs = [near.clone(), far.clone()];
        // The binaries' own Readmes/ beats a README.md in the folder above them.
        assert_eq!(locate("README.md", &dirs), Some(near.join("Readmes").join("README-Wraithguard.md")));
        // In one folder the plain name comes first.
        assert_eq!(locate("FAQ.md", &dirs), Some(near.join("FAQ.md")));
        assert_eq!(locate("CREDITS.md", &dirs), None);
        std::fs::remove_dir_all(&root).unwrap();
    }

    fn json_of(md: &str) -> Value {
        blocks_json(&render(md).blocks)
    }

    /// Every `t` (the kind of a block or an inline) a tree holds.
    fn kinds(v: &Value, out: &mut std::collections::BTreeSet<String>) {
        match v {
            Value::Object(m) => {
                if let Some(Value::String(t)) = m.get("t") {
                    out.insert(t.clone());
                }
                m.values().for_each(|x| kinds(x, out));
            }
            Value::Array(a) => a.iter().for_each(|x| kinds(x, out)),
            _ => {}
        }
    }

    /// What the page builds from: the kinds it knows and no others.
    const KINDS: [&str; 24] = [
        "h", "p", "pre", "hr", "quote", "ul", "ol", "li", "table", "code", "strong", "em", "del", "a", "img", "br", "mark", "sup", "sub", "math", "fnref", "alert", "dl", "footnotes",
    ];

    /// Text is text: raw HTML in a document, in any place, is a string in the tree and never a node.
    #[test]
    fn markup_in_a_document_is_text() {
        let md = "# <i>h</i>\n\n<script>x</script>\n\ntext <b>bold</b> more <img src=x onerror=alert(1)>\n\n- <img src=x onerror=alert(1)>\n- ok\n  <script>alert(1)</script>\n\n1. <b>x</b>\n\n> <b>q</b>\n\n| <a> | b |\n|---|---|\n| <td> | `<c>` |\n\n```\n<pre>\n```\n\n[<u>l</u>](https://x.org) ![<i>alt</i>](a.png)\n";
        let tree = json_of(md);
        let mut seen = std::collections::BTreeSet::new();
        kinds(&tree, &mut seen);
        for k in &seen {
            assert!(KINDS.contains(&k.as_str()), "a kind the page does not know: {k}");
        }
        let flat = serde_json::to_string(&tree).unwrap();
        for text in ["<script>x</script>", "<b>bold</b>", "<img src=x onerror=alert(1)>", "<script>alert(1)</script>", "<td>", "<pre>", "<u>"] {
            assert!(flat.contains(text), "{text} should be in the tree as text: {flat}");
        }
        assert_eq!(render(md).headings[0].1, "<i>h</i>");
    }

    #[test]
    fn links_and_images_are_vetted() {
        for bad in ["[x](javascript:alert(1))", "[x](JaVaScRiPt:alert(1))", "[x](data:text/html,<b>)", "[x](vbscript:x)", "![x](javascript:alert(1))", "[x]( javascript:alert(1))"] {
            let json = serde_json::to_string(&json_of(bad)).unwrap();
            assert!(!json.contains("\"href\"") && !json.contains("\"src\""), "{bad}: {json}");
        }
        for good in ["[x](https://a.org/b)", "[x](http://a.org)", "[x](mailto:a@b.c)", "[x](#sec)", "[x](OTHER.md#a)", "[x](docs/a.md)"] {
            let json = serde_json::to_string(&json_of(good)).unwrap();
            assert!(json.contains("\"href\""), "{good}: {json}");
        }
    }

    /// The four GitHub extensions the documents use.
    #[test]
    fn github_extensions() {
        // strikethrough
        assert_eq!(json_of("a ~~b~~ c"), json!([{"t": "p", "c": ["a ", {"t": "del", "c": ["b"]}, " c"]}]));
        // autolinks: a bare address is a link (the same vetting applies)
        assert_eq!(
            json_of("see https://example.org/a?b=1 and www.example.org."),
            json!([{"t": "p", "c": ["see ", {"t": "a", "href": "https://example.org/a?b=1", "c": ["https://example.org/a?b=1"]}, " and ",
                {"t": "a", "href": "http://www.example.org", "c": ["www.example.org"]}, "."]}])
        );
        // tables, with the alignment of each column
        assert_eq!(
            json_of("| a | b | c | d |\n|---|:--|:-:|--:|\n| 1 | 2 | 3 | 4 |\n"),
            json!([{"t": "table", "align": [null, "left", "center", "right"], "head": [["a"], ["b"], ["c"], ["d"]], "rows": [[["1"], ["2"], ["3"], ["4"]]]}])
        );
        // task lists
        assert_eq!(
            json_of("- [x] done\n- [ ] to do\n- plain\n"),
            json!([{"t": "ul", "c": [
                {"t": "li", "c": ["done"], "n": [], "check": true},
                {"t": "li", "c": ["to do"], "n": [], "check": false},
                {"t": "li", "c": ["plain"], "n": []}
            ]}])
        );
    }

    #[test]
    fn lists_and_breaks() {
        // an ordered list that does not begin at 1; items with more than a line, a second paragraph and a nested list
        assert_eq!(
            json_of("3. three\n4. four\n   - nested\n\n   second paragraph\n"),
            json!([{"t": "ol", "start": 3, "c": [
                {"t": "li", "c": ["three"], "n": []},
                {"t": "li", "c": ["four"], "n": [{"t": "ul", "c": [{"t": "li", "c": ["nested"], "n": []}]}, {"t": "p", "c": ["second paragraph"]}]}
            ]}])
        );
        // a hard break, and a soft one that is a space
        assert_eq!(json_of("a  \nb\nc"), json!([{"t": "p", "c": ["a", {"t": "br"}, "b c"]}]));
    }

    /// The extensions beyond GitHub's four: what each makes.
    #[test]
    fn more_extensions() {
        // marks
        assert_eq!(
            json_of("H~2~O, x^2^, ==marked==, ~~gone~~"),
            json!([{"t": "p", "c": ["H", {"t": "sub", "c": ["2"]}, "O, x", {"t": "sup", "c": ["2"]}, ", ", {"t": "mark", "c": ["marked"]}, ", ", {"t": "del", "c": ["gone"]}]}])
        );
        // math, written in backticks: the source, as it is; a ```math fence is code
        assert_eq!(
            json_of("inline $`a^2 + b^2`$ here\n\n```math\ne = f\n```\n"),
            json!([{"t": "p", "c": ["inline ", {"t": "math", "s": "a^2 + b^2"}, " here"]}, {"t": "pre", "s": "e = f"}])
        );
        // alerts, with and without a title of their own
        assert_eq!(
            json_of("> [!WARNING]\n> Careful.\n\n> [!TIP] My title\n> Do it.\n"),
            json!([
                {"t": "alert", "kind": "warning", "title": null, "c": [{"t": "p", "c": ["Careful."]}]},
                {"t": "alert", "kind": "tip", "title": "My title", "c": [{"t": "p", "c": ["Do it."]}]}
            ])
        );
        // a definition list: a definition with no term of its own belongs to the term above it
        assert_eq!(
            json_of("Term\n: one\n: two\n\nOther\n: three\n"),
            json!([{"t": "dl", "c": [
                {"term": ["Term"], "details": [[{"t": "p", "c": ["one"]}], [{"t": "p", "c": ["two"]}]]},
                {"term": ["Other"], "details": [[{"t": "p", "c": ["three"]}]]}
            ]}])
        );
        // footnotes: numbered in the order they are first mentioned, written last, and a note inline
        assert_eq!(
            json_of("Second[^b] then first[^a], inline^[a note] and [^b] again.\n\n[^a]: Note A.\n[^b]: Note B.\n"),
            json!([
                {"t": "p", "c": ["Second", {"t": "fnref", "n": 1}, " then first", {"t": "fnref", "n": 2}, ", inline", {"t": "fnref", "n": 3}, " and ", {"t": "fnref", "n": 1}, " again."]},
                {"t": "footnotes", "c": [
                    {"n": 1, "c": [{"t": "p", "c": ["Note B."]}]},
                    {"n": 2, "c": [{"t": "p", "c": ["Note A."]}]},
                    {"n": 3, "c": [{"t": "p", "c": ["a note"]}]}
                ]}
            ])
        );
        // wiki links name a document; a quote with `>>>` is a quote; front matter is not shown
        assert_eq!(
            json_of("[[QUICKSTART]], [[README#top|the read me]], [[notes.md]] and ![[picture]]"),
            json!([{"t": "p", "c": [
                {"t": "a", "href": "QUICKSTART.md", "c": ["QUICKSTART"]}, ", ",
                {"t": "a", "href": "README.md#top", "c": ["the read me"]}, ", ",
                {"t": "a", "href": "notes.md", "c": ["notes.md"]}, " and picture"
            ]}])
        );
        assert_eq!(json_of(">>>\nmulti\nline\n>>>\n"), json!([{"t": "quote", "c": [{"t": "p", "c": ["multi line"]}]}]));
        assert_eq!(json_of("---\ntitle: x\n---\n\nbody\n"), json!([{"t": "p", "c": ["body"]}]));
    }

    /// What is left off stays as CommonMark has it, and a document cannot set an attribute.
    #[test]
    fn extensions_left_off() {
        // `__word__` is strong, not an underline
        assert_eq!(json_of("__word__"), json!([{"t": "p", "c": [{"t": "strong", "c": ["word"]}]}]));
        // `++x++` and `$x$` took text apart where it was only text: `**+ New**` lost its bold, `$PATH, ($a)` became maths
        assert_eq!(json_of("**+ New** and ++x++"), json!([{"t": "p", "c": [{"t": "strong", "c": ["+ New"]}, " and ++x++"]}]));
        assert_eq!(json_of("costs $5 and $PATH, ($a), *$x*"), json!([{"t": "p", "c": ["costs $5 and $PATH, ($a), ", {"t": "em", "c": ["$x"]}]}]));
        assert_eq!(json_of("a ||secret|| b :smile: {#custom} :::note"), json!([{"t": "p", "c": ["a ||secret|| b :smile: {#custom} :::note"]}]));
        assert_eq!(render("## Heading {#custom}\n").headings[0], (2, "Heading {#custom}".to_string(), "heading-custom".to_string()));
        assert_eq!(json_of("[a](https://x.org){target=_blank}"), json!([{"t": "p", "c": [{"t": "a", "href": "https://x.org", "c": ["a"]}, "{target=_blank}"]}]));
        assert_eq!(json_of("`x`{.rust}"), json!([{"t": "p", "c": [{"t": "code", "s": "x"}, "{.rust}"]}]));
    }

    /// `^` and `~` pair up as super- and subscript; written with a backslash they are only themselves.
    #[test]
    fn a_caret_or_tilde_in_prose_is_escaped() {
        assert_eq!(json_of("2\\^10 and 2\\^n, ~5 and \\~6"), json!([{"t": "p", "c": ["2^10 and 2^n, ~5 and ~6"]}]));
    }

    /// The extensions add to a document and take nothing from one already written: the documents the program
    /// ships, read with GitHub's four alone and with every extension on, come out the same.
    #[test]
    fn options_leave_the_shipped_documents_alone() {
        let mut github = Options::default();
        github.extension.strikethrough = true;
        github.extension.table = true;
        github.extension.tasklist = true;
        github.extension.autolink = true;
        for (name, md) in [
            ("README.md", include_str!("../../../README.md")),
            ("QUICKSTART.md", include_str!("../../../QUICKSTART.md")),
            ("FAQ.md", include_str!("../../../FAQ.md")),
            ("MLOX_RULES.md", include_str!("../../../MLOX_RULES.md")),
        ] {
            let arena = Arena::new();
            let root = parse_document(&arena, md, &github);
            let mut reader = Reader { slugs: Vec::new(), headings: Vec::new(), footnotes: Vec::new() };
            let blocks = reader.blocks(root);
            let now = render(md);
            assert_eq!(blocks_json(&blocks), blocks_json(&now.blocks), "{name} reads differently with the extensions");
            assert_eq!(reader.headings, now.headings, "{name}: its headings changed");
        }
    }

    /// Text in every new place is text, and an address that is not allowed is not a link.
    #[test]
    fn markup_in_the_extensions_is_text() {
        let md = "==<b>m</b>== ^<u>s</u>^ ~<u>b</u>~ $`<script>x</script>`$\n\n> [!NOTE] <b>title</b>\n> <img src=x onerror=alert(1)>\n\nTerm <b>t</b>\n: <i>d</i>\n\nFootnote[^1].\n\n[^1]: <script>alert(1)</script>\n\n[[javascript:alert(1)]] and [[<b>x</b>]]\n";
        let tree = json_of(md);
        let mut seen = std::collections::BTreeSet::new();
        kinds(&tree, &mut seen);
        for k in &seen {
            assert!(KINDS.contains(&k.as_str()), "a kind the page does not know: {k}");
        }
        let flat = serde_json::to_string(&tree).unwrap();
        for text in ["<b>m</b>", "<u>s</u>", "<u>b</u>", "<script>x</script>", "<b>title</b>", "<img src=x onerror=alert(1)>", "<b>t</b>", "<i>d</i>", "<script>alert(1)</script>"] {
            assert!(flat.contains(text), "{text} should be text: {flat}");
        }
        // the words of a wiki link may say what they say; no link goes to a script
        assert!(!flat.to_lowercase().contains("\"href\":\"javascript"), "a wiki link must not carry a script address: {flat}");
    }

    /// What the page receives (`help_doc`): the tree as JSON, the vocabulary the page builds from.
    #[test]
    fn the_tree_as_json() {
        let md = "# Title\n\nSome *text* with `code` and [a link](https://x.org) and ![pic](img/a.png).\n\n- one\n- two\n  - nested\n\n1. a\n\n> quoted **bold**\n\n---\n\n| A | B |\n|---|---|\n| 1 | ~~x~~ |\n\n```\n<run> me\n```\n";
        assert_eq!(
            json_of(md),
            json!([
                {"t": "h", "level": 1, "id": "title", "c": ["Title"]},
                {"t": "p", "c": ["Some ", {"t": "em", "c": ["text"]}, " with ", {"t": "code", "s": "code"}, " and ",
                    {"t": "a", "href": "https://x.org", "c": ["a link"]}, " and ", {"t": "img", "src": "img/a.png", "alt": "pic"}, "."]},
                {"t": "ul", "c": [
                    {"t": "li", "c": ["one"], "n": []},
                    {"t": "li", "c": ["two"], "n": [{"t": "ul", "c": [{"t": "li", "c": ["nested"], "n": []}]}]}
                ]},
                {"t": "ol", "c": [{"t": "li", "c": ["a"], "n": []}]},
                {"t": "quote", "c": [{"t": "p", "c": ["quoted ", {"t": "strong", "c": ["bold"]}]}]},
                {"t": "hr"},
                {"t": "table", "align": [null, null], "head": [["A"], ["B"]], "rows": [[["1"], [{"t": "del", "c": ["x"]}]]]},
                {"t": "pre", "s": "<run> me"}
            ])
        );
    }

    /// Anchors: the id a heading has is the one the documents link to; the markup characters are not in it, a repeat
    /// gets a number and nothing at all is `section`.
    #[test]
    fn heading_ids() {
        let r = render("## Set up\n\n## Set up\n\n## `Code` *and* **more**\n\n## FUN_0045a3f0 (x)\n\n## ???\n");
        let ids: Vec<&str> = r.headings.iter().map(|h| h.2.as_str()).collect();
        assert_eq!(ids, ["set-up", "set-up-2", "code-and-more", "fun0045a3f0-x", "section"]);
        // the words keep their characters (the contents list shows them)
        assert_eq!(r.headings[3].1, "FUN_0045a3f0 (x)");
        assert_eq!(r.headings[2].1, "Code and more");
    }

    /// The Help page's own test (`ui/tests/editor/help_body_dom.test.js`) builds a document from a fixture
    /// this reader made: that the fixture is what it makes today, markdown, tree and headings.
    #[test]
    fn the_pages_fixture_is_current() {
        let fx: Value = serde_json::from_str(include_str!("../../ui/tests/editor/help_sample.json")).unwrap();
        let r = render(fx["md"].as_str().unwrap());
        assert_eq!(fx["blocks"], blocks_json(&r.blocks), "help_sample.json is out of date: its `blocks`");
        let heads: Vec<Value> = r.headings.iter().map(|(l, t, i)| json!([l, t, i])).collect();
        assert_eq!(fx["headings"], Value::Array(heads), "help_sample.json is out of date: its `headings`");
    }

    /// The three documents the Help page offers, as the program ships them: each reads, and every link to an anchor
    /// in the same document goes to a heading that is there.
    #[test]
    fn the_shipped_documents_read_and_their_anchors_resolve() {
        fn hrefs(v: &Value, out: &mut Vec<String>) {
            match v {
                Value::Object(m) => {
                    if let Some(Value::String(h)) = m.get("href") {
                        out.push(h.clone());
                    }
                    m.values().for_each(|x| hrefs(x, out));
                }
                Value::Array(a) => a.iter().for_each(|x| hrefs(x, out)),
                _ => {}
            }
        }
        let docs = [
            ("README.md", include_str!("../../../README.md")),
            ("QUICKSTART.md", include_str!("../../../QUICKSTART.md")),
            ("FAQ.md", include_str!("../../../FAQ.md")),
            ("MLOX_RULES.md", include_str!("../../../MLOX_RULES.md")),
        ];
        for (name, md) in docs {
            let r = render(md);
            assert!(!r.blocks.is_empty() && !r.headings.is_empty(), "{name} read as nothing");
            let mut links = Vec::new();
            hrefs(&blocks_json(&r.blocks), &mut links);
            for l in links.iter().filter(|l| l.starts_with('#')) {
                assert!(r.headings.iter().any(|h| h.2 == l[1..]), "{name}: a link to {l} has no heading");
            }
        }
    }
}
