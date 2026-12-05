//! The program's own Markdown documents, for the viewer's Help page: read with comrak (CommonMark, and GitHub's
//! tables, strikethrough, task lists and autolinks) and turned into a tree of blocks the page builds with DOM
//! calls (`render`, `blocks_json`). There is no HTML anywhere between this and the page: every string in the
//! tree is text, raw HTML in a document comes out as text, and a link or an image whose address has a scheme
//! other than http, https, mailto or `#` is only its words. (Until 2026-12 this was a hand-written subset
//! renderer that wrote HTML, held byte for byte to the Python's; its history is in the changelog.)

use comrak::nodes::{AstNode, ListType, NodeValue, TableAlignment};
use comrak::{Arena, Options, parse_document};
use std::path::{Path, PathBuf};

/// The documents the Help offers, in menu order (`HELP_DOCUMENTS`), with their titles.
pub const DOCUMENTS: [(&str, &str); 3] =
    [("QUICKSTART.md", "Quick start"), ("README.md", "Read me"), ("MLOX_RULES.md", "Writing mlox rules")];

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

/// The options the Help documents are read with: CommonMark and the four GitHub extensions the documents use.
fn options() -> Options<'static> {
    let mut o = Options::default();
    o.extension.strikethrough = true;
    o.extension.table = true;
    o.extension.tasklist = true;
    o.extension.autolink = true;
    o
}

/// The plain words of some inline nodes (a heading's text for its anchor, an image's alt).
fn plain(nodes: &[Inline]) -> String {
    let mut out = String::new();
    for n in nodes {
        match n {
            Inline::Text(t) | Inline::Code(t) => out.push_str(t),
            Inline::Strong(c) | Inline::Em(c) | Inline::Del(c) => out.push_str(&plain(c)),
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
                NodeValue::BlockQuote => out.push(Block::Quote(self.blocks(child))),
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
    let mut reader = Reader { slugs: Vec::new(), headings: Vec::new() };
    let blocks = reader.blocks(root);
    Rendered { blocks, headings: reader.headings }
}

/// Inline nodes as JSON for the page: a plain run of text is a string, anything else an object
/// with a `t` (`code`, `strong`, `em`, `del`, `a`, `img`, `br`).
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
/// `ol`, `table`); the page builds elements from it and writes no markup. A list item is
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
        })
        .collect()
}

/// Where a document is (`doc_path`): the first of `dirs` holding it.
pub fn locate(name: &str, dirs: &[PathBuf]) -> Option<PathBuf> {
    dirs.iter().map(|d| d.join(name)).find(|p| p.is_file())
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
    const KINDS: [&str; 16] = ["h", "p", "pre", "hr", "quote", "ul", "ol", "li", "table", "code", "strong", "em", "del", "a", "img", "br"];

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
