# DOM API plan: the page's markup built with calls, not strings

Written 2026-11-27 for whoever does this next, a session of Claude with this repository and this file and
nothing else. Read **Start here** and **Rules** before touching anything; the rest is looked up as you go.

The page writes markup from strings in 205 places (`el.innerHTML = '<div>' + escHtml(name) + '</div>'` and the
like). The text in them comes from mods, plugins, cells, the engine and language packs, none of which are ours.
Every one is believed to be escaped. This plan replaces them with DOM calls (`createElement`, `textContent`),
where text *cannot* become markup, **one view at a time, each with a test that proves the DOM it builds is the
same as before**, so that nothing the user sees or does changes.

## Start here

1. Work from the **latest** repository zip Static gives you, never from one you remember. Page work needs only
   Node: `cd viewer-shell/ui/tests && npm ci --no-audit --no-fund`. Nothing here needs `cargo`.
2. Check the tree is as this file says. Each command below prints what is beside it (the numbers move as slices
   land; if one is *worse*, stop and tell Static before going on):

   | Command (in `viewer-shell/ui/tests`) | Expect on 2026-12-01 |
   |---|---|
   | `node editor/run.js` | `148 test file(s), 0 failed` (about 20 s) |
   | `node html_sinks.js` | `html sinks: 4 places, none new` (and one `marked html-ok` line) |
   | `node taint_sweep.js --write-ledger` (run it in the background: about 150 s) | 0 injections in `tag dq sq ent url`; payload shown as text 1512 times in `tag dq sq ent`, 1759 in `url`; `sinks reached: 4 of 4 known places` (the 150 places of `html_sinks.js` are 146 distinct lines); 8 flows throw in each of those five modes and none in `pack` (the eight are listed under the table) |
   | `node sink_inventory.js` | the tables under **State of play** |
   | `python tools/page_guard/ids.py viewer-shell/ui \| wc -l` (from the repository root) | 59 (must not grow) |
   | `python tools/page_guard/keys.py viewer-shell/ui script \| wc -l` | 8 (must not grow) |

   **The 8 flows that throw under the payload** (checked 2026-12-01, each one's test and stack read; none is the page
   failing on a hostile string, so the sweep has no expected list and this is it). The sweep taints every string the
   stand-in engine answers, including ones the page compares with what it asked for or reads as a fixed word, which
   a real answer cannot carry; the flow's own lookup then finds nothing and the test dereferences `null`:
   `build_dom` (a finding's `check` is `Land`, which the Mend buttons key on), `ref_dom` (a field's `kind` is `vec3`),
   `record_ranges` and `undelete` (the answer's `tag` and `id` no longer equal the record asked for, so `drawRecord`
   drops it as a late answer; `kind` too), `cs_align` (the same drop, through `openRecord`), `editing_many`
   (rows are looked up by the clean `data-id` the test wrote), `new_cell_view` and `new_cell_load` (the patch's
   cell is named with the payload, the test asks for the clean name, so no cell matches; `loadCell` then asks the
   engine, whose stand-in throws "no such cell", which is right). The ninth, `navmesh_pathgrid`, was the harness:
   it tainted the engine's *bytes* too and `readNav` was handed a mangled object; `harness.js` now leaves
   `ArrayBuffer`s and typed arrays whole, and it passes. If a new flow throws, read its stack: a `TypeError` in the
   test file on a `null` element is the first kind; one inside `src/` is a page bug.

3. Pick the next slice from **Next, in this order**, and do **The loop** for it. One slice, one patch.
4. Hand off the way **Hand-off** says. Say what you did not run.

**Your sandbox.** `/bin/sh` is dash: no `<( )`, no `PIPESTATUS`. A single command is cut off at 300 s: run the
sweep with `setsid nohup sh -c '...' < /dev/null > /dev/null 2>&1 &` and poll its output file. Do not build the
Rust workspace to "check something": a build of `viewer-shell` once filled the disk (252 GB volume, ~8 GB free),
and nothing in this work needs it. Delete any scratch tree you make. `registry.npmjs.org` and GitHub are reachable.

## Rules

- **No change in behaviour.** What the user sees and what the page does stay as they are. If the old code is
  *wrong* (a value that was never escaped), that is its own named fix, with its own failing test first (see
  **The loop**, step 2): never fold a fix into a conversion, and never "update the golden file to go green".
- **Cover, then convert.** A place no test reaches (`sink_inventory.js --list FILE` says `NOT`) is converted
  only after a test that reaches it exists and passes on the *old* code.
- **Small.** A function or a window at a time: about five places and 150 changed lines at most. If a place is
  built by a helper whose string many callers use, convert the whole chain in one slice or not at all.
- **Nothing new in the dependency list.** DOM calls only: no DOMPurify, no template library. The helper is ours
  (`src/04_dom.js`, below).
- **Keep what other code finds.** Ids, classes, `data-*` names, `title`s, element order and nesting, and the
  whitespace that is drawn. CSS, tests, `$('#x')`, delegated clicks (`closest('[data-i]')`) and
  `tools/page_guard` all look for them.
- **Our parts first, Robin's with care.** Parts with `wg_` in the name are Wraithguard's. The others
  (`03_core`, `05_text`, `09_ui`, `11_events`, `18_cellpreview`, `19_settings`, `24_ori` ...) are Robin Hjelte's
  Gardenfell page, MIT, header and all, and `viewer-shell/GARDENFELL.md` merges his releases into `ui/src` part by
  part with `git merge-file --diff3`. In one of his parts change the place and what it needs, nothing else: no
  reformatting, no renames. List every such part in the hand-off so Static can send the change to him.
- **Never edit `viewer-shell/gardenfell/`** (`VENDOR.md`: do not edit `crates/`, `page-source/`, `languages/`).
- **Say what you did not run.** `node boot.js` needs the compiled engine (`wg-view-serve`); CI builds and runs
  it. If you could not, the hand-off says "boot.js: not run here", not nothing.

## What the risk is, and what the tools prove

`innerHTML` reads a string as HTML. The page shows text that is not its own (a mod's record names, a plugin's file
name, a cell's name, the engine's error lines, a language pack's text), in a Tauri webview whose commands can read
and write files. The CSP (`script-src 'self'`, no `unsafe-eval`, and no inline handlers anywhere in the page's
templates: 0 `on*="..."` attributes) stops injected script, so what an injection can do today is HTML and CSS: put
text or controls on the page that are not ours. That is a small harm with one wall in front of the large one, and
this plan exists to make the small one impossible instead of unlikely.

- **The lint** (`html_sinks.js`: `eslint-plugin-no-unsanitized`, *no* escape function configured) counts every
  non-literal assignment, escaped or not: that is why there are 205 and not fewer. Literals (`innerHTML = ''`,
  a fixed template) are allowed and not counted. `html_sinks.baseline.json` holds the 205; a new one fails CI.
- **The taint sweep** (`taint_sweep.js`, `npm run taint`) runs every Editor test again with each string the engine
  answers ending in markup, in five forms (`tag`: a tag in text; `dq`, `sq`: a quote that ends an attribute;
  `ent`: an entity read twice; `url`: a `javascript:` URL in an href/src), and fails if any becomes an element.
  It reports how often the payload was on the page as plain text (a sweep that never saw it proves nothing) and
  which of the 198 known statements a run executed (`html_sinks.coverage.json`). It found nothing on 2026-11-27.
  **What that is worth:** only the 46 statements it reached. The rest are reached by no Editor test; `boot.js`
  reaches some of them and is not measured (see **Next**, 0b). Not reached means *unverified*, not unsafe.
- **`pack` mode** (a language pack's text, via `T()`) is report-only and says nothing yet: the Editor harness has a
  stand-in `T`. The real `T()` is booted only by `boot.js`.
- **`editor/markup_names.test.js`** is the model of a per-view test: hostile names in, the view rendered, no element
  made of them, each name shown whole as text. It has a control (the checker must fail on a real injection; it was
  seen to fail with the escaping removed from the plugin-row sink).
- The harness's `escHtml` is a stand-in; `escape.test.js` pins the real one (escapes `& < > " '`). `loEsc`
  (`59_wg_loadorder.js`) escapes the same five.

**Language packs are a separate source.** A pack is a `gardenfell.<code>.toml` the user drops in. `T()` returns
its text raw, and `{vars}` too. `data-tx` elements are set with `el.innerHTML = Text.current(k)` (`05_text.js`:
the only sink there), and 10 places put `T()` text into a template. The built-in text is 161 keys, **one** of them
with markup (a `<code>`), plus one `&amp;`. See D1.

## The target API (Slice 1)

One new part, `viewer-shell/ui/src/04_dom.js`. Everything below was run: strings that are hostile (the ten in
`golden/hostile.js`) come out as text in an attribute and as a child, `on*`/`innerHTML`/`srcdoc` and script URLs
throw, SVG gets its namespace, booleans and the properties `value/checked/selected` behave, and for a list of
rows, a hint line, a `<select>` and a newline, the DOM equals the string it replaces under `golden.diff`.

```js
/* =====================================================================================
   Wraithguard: DOM helpers - markup built with calls, so text from a mod, a plugin or a
   language pack stays text (viewer-shell/DOM-API-PLAN.md). Nothing here reads a string as
   HTML: a string child is a text node, a string attribute is an attribute value, and the
   few ways a string could become code (on* handlers, innerHTML/outerHTML/srcdoc, a script URL
   in href/src/action) throw.
   ===================================================================================== */
const WG_SVG_NS = 'http://www.w3.org/2000/svg';
const WG_BOOL_ATTRS = new Set(['hidden', 'disabled', 'readonly', 'multiple', 'required', 'open', 'autofocus']);
const WG_URL_ATTRS = new Set(['href', 'src', 'action', 'formaction', 'xlink:href']);

/** Append children: a string or number is text, a Node is itself, an array is each of its items;
 *  null, undefined and booleans are nothing (so `cond && wgEl(...)` works). */
function wgKids(el, kids) {
  for (const k of kids) {
    if (k == null || typeof k === 'boolean') continue;
    if (Array.isArray(k)) wgKids(el, k);
    else if (k instanceof Node) el.appendChild(k);
    else el.appendChild(document.createTextNode(String(k)));
  }
  return el;
}

/** An element. `props` (optional) are attributes: `class`, `id`, `title`, `data-x`..., `style` (a
 *  CSS string), the booleans `hidden`/`disabled`/..., and the properties `value`, `checked`,
 *  `selected`. A null, undefined or false value leaves the attribute off; true is an empty one.
 *  A tag `svg:path` is in the SVG namespace. Write ids as literals (`{id: 'x'}`): the page guard
 *  (tools/page_guard/ids.py) finds the ids the page creates by reading them. */
function wgEl(tag, props, ...kids) {
  const el = tag.startsWith('svg:') ? document.createElementNS(WG_SVG_NS, tag.slice(4)) : document.createElement(tag);
  const hasProps = props != null && typeof props === 'object' && !Array.isArray(props) && !(props instanceof Node);
  if (hasProps) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (/^on/i.test(k) || k === 'innerHTML' || k === 'outerHTML' || k === 'srcdoc') throw new Error('wgEl: ' + k + ' is not allowed');
      if (WG_URL_ATTRS.has(k) && /^(javascript:|data:text\/html)/i.test(String(v).replace(/[\u0000-\u0020]/g, ''))) throw new Error('wgEl: a script URL in ' + k);
      if (k === 'style') el.style.cssText = String(v);
      else if (k === 'value' || k === 'checked' || k === 'selected') el[k] = v;
      else if (WG_BOOL_ATTRS.has(k)) el.setAttribute(k, '');
      else el.setAttribute(k, v === true ? '' : String(v));
    }
    return wgKids(el, kids);
  }
  return wgKids(el, [props, ...kids]);
}

/** Replace what `el` holds with these children (what `el.innerHTML = '...'` did). */
function wgSet(el, ...kids) {
  const built = document.createDocumentFragment();   // one swap, not a reflow per child
  wgKids(built, kids);
  el.replaceChildren(built);
  return el;
}

/** `text` with each newline a <br> (what `escHtml(text).replace(/\n/g, '<br>')` made). */
function wgLines(text) {
  const f = document.createDocumentFragment();
  String(text).split('\n').forEach((line, i) => {
    if (i) f.appendChild(document.createElement('br'));
    f.appendChild(document.createTextNode(line));
  });
  return f;
}

/** A hint line (an error, an empty list): `<div class="hint [cls]">text</div>` as the only child. */
function wgHint(box, text, cls) {
  return wgSet(box, wgEl('div', { class: 'hint' + (cls ? ' ' + cls : '') }, text));
}

/** A <select>'s options from a list of names (an option's value is its text), after any `first`
 *  options ({value, label}) the select starts with. */
function wgOptions(select, names, first) {
  return wgSet(select, (first || []).map((o) => wgEl('option', { value: o.value }, o.label)), names.map((n) => wgEl('option', null, n)));
}
```

**Slice 1 is in (2026-11-30).** `src/04_dom.js` holds the code above, listed in `ui/ORDER` after
`04_tx_markup.js` and in `MANIFEST.md`; `editor/harness.js` `page()` evaluates it before `opts.modules`, so every
test that loads a converted module finds `wgEl`; `editor/dom_helpers.test.js` checks it (the ten hostile strings as
text, as values, in a hint, in lines and in options; `on*`, `innerHTML`, `outerHTML`, `srcdoc` and script URLs
throw; properties, booleans, SVG, one swap in `wgSet`; the DOM of each shape equals the string it replaces). The file
is the truth if it and the copy above ever differ. Write ids as literals (`{ id: 'x' }`): `tools/page_guard/ids.py`
reads them so.

## The loop

For each slice. Commands are in `viewer-shell/ui/tests`.

0. **Read before you cut.** `node sink_inventory.js --list FILE`. Read each whole function, its callers
   (`grep` the name across `ui/src`), what finds the markup afterwards (`querySelector`, `closest`, `children[`,
   `firstChild`, `dataset`, `$('#id')`), where events are wired (always after the assignment: by property or by
   delegation), and anything that reads the markup *back* (`x.innerHTML` as a getter is not linted: grep it).
   Write down the ids, classes and `data-*` the old code made.
1. **Reach it.** Every place in the slice must be reached by a test. If one is not, write the flow test through the
   harness (`page({modules, engine, ...})`; the header comment of `editor/harness.js` lists the options; models:
   `loadorder_plain.test.js`, `markup_names.test.js`) and confirm with
   `node taint_sweep.js --only YOURTEST --modes tag --list`: the places it reached are not in the "not reached"
   list. A flow that needs an error (the `message` kind) is reached by making the stand-in engine fail.
2. **Record the old DOM, on the old code.** In that test render the view with ordinary fixtures and again with each
   string of `HOSTILE` in the names, ids and lines the view shows, and call
   `G.check('slicename_case', G.sigOf(container, { layout: true }))` (`golden/golden.js`; `layout: true` because
   templates are indented and a DOM built by calls has no such whitespace; use strict, the default, only when
   the template has none). Run once with `WG_GOLDEN_UPDATE=1` to write `golden/*.json`, then again without: it
   must pass. Also `H.inert(t, label, container, [the names])` (`golden/hostile.js`).
   **If `inert` fails on the old code you have found a bug.** Stop, tell Static what and where, and fix it as its
   own change (escape it or convert it first, with the failing test), with a `### Security` line in the changelog.
3. **Convert**, by **Patterns** below. Same ids, classes, `data-*`, order. Delete a helper that built strings only
   when nothing calls it (`grep`).
4. **Prove it.** All of these:
   - the golden files are **untouched** by your change (`git diff --stat` shows no `golden/*.json` you did not
     create in step 2) and the test passes;
   - `node editor/run.js`: all pass;
   - `node html_sinks.js` says N places gone; run `node html_sinks.js --update`; `git diff
     html_sinks.baseline.json` must only *remove* lines;
   - `node taint_sweep.js --write-ledger` (background): 0 injections, and `sinks reached` does not fall except
     for places that no longer exist; commit the new `html_sinks.coverage.json`;
   - the page guards: ids and script keys do not grow; the names guard (`tools/page_guard/README.md`; it needs eslint 9
     and globals 15 in a scratch folder) stays at 0, as it was at the last Gardenfell merge (not re-run when this
     file was written);
   - `git diff --stat` lists only the files you meant; LF line endings; no stray whitespace changes;
   - `node boot.js`, `WG_MESH_VIEW=1 node boot.js`, `WG_SETUP=1 node boot.js`: CI runs them. If you cannot, say so.
5. **Hand off** as below.

**Stop and ask Static** when: a golden file would have to change; you cannot say where a place's data comes from;
the result depends on inline layout you cannot check (a space between two buttons that `layout` reads one way and
the CSS another); the old behaviour looks like a bug; or the slice needs `boot.js` to be trusted and you cannot
run it.

## Patterns

Each is *the old string and the call that makes the same DOM*. `layout` golden is what says they match.

1. **Clear.** `list.innerHTML = '';` becomes `list.replaceChildren();`. (A literal: not in the baseline, convert it
   only when you are in the function anyway.)
2. **One message in a hint.** `box.innerHTML = '<div class="hint">' + escHtml(String(e.message || e)) + '</div>';`
   becomes `wgHint(box, String(e.message || e));`; with a class, `wgHint(box, msg, 'edBad')`.
3. **Options.** `sel.innerHTML = '<option value="">None</option>' + list.map(n => '<option>' + escHtml(n) + '</option>').join('');`
   becomes `wgOptions(sel, list, [{ value: '', label: 'None' }]);` Code after it that does `sel.value = was`
   stays as it is.
4. **Rows from a list, with attributes.**
   `list.innerHTML = rows.map((r, i) => '<div class="it" data-i="' + i + '" title="' + escHtml(r.title || '') + '"><span class="k">' + escHtml(r.label) + '</span></div>').join('');`
   becomes
   `wgSet(list, rows.map((r, i) => wgEl('div', { class: 'it', 'data-i': i, title: r.title || '' }, wgEl('span', { class: 'k' }, r.label))));`
   An empty `title=""` stays an attribute (`''` is a value); `null` and `false` leave one off.
5. **Tables.** `wgEl('table', { class: 'edT' }, wgEl('tbody', null, rows.map(...)))`: `tr`/`td` are made directly,
   so the parser's repairs (an unclosed `</tbody>`, a `<tr>` in a `<div>`) are *not* applied: the golden of the old
   DOM shows what the parser had made, so match that, not the string.
6. **Text with newlines.** `escHtml(t).replace(/\n/g, '<br>')` becomes `wgLines(t)` as a child.
7. **Built elsewhere** (`x.innerHTML = this.render(r)`, `= h`, `= html`): convert the builder to return a Node or a
   fragment *and* every caller, in one slice. While you do, keep the old string builder in the test as an
   **oracle**: render the same fixtures through old and new and compare
   `G.sigOf(parsedOldString, {layout:true})` with `G.sigOf(newNode, {layout:true})` across the fixtures and the
   hostile strings; delete the oracle when the golden file is made from it. Never leave an adapter that accepts a
   string and parses it: that is `innerHTML` again.
8. **SVG built from numbers** (charts, curves): see D3. If it is converted: `wgEl('svg:svg', { viewBox: '0 0 2 2' }, wgEl('svg:path', { d: ... }))`;
   attribute names keep their case (`viewBox`).
9. **`T()` text in markup** (10 places, `05_text.js`'s `data-tx`): see D1; not before it is decided.
10. **`insertAdjacentHTML` / `outerHTML`**: `el.append(node)`, `el.prepend(node)`, `el.before/after(node)`,
    `el.replaceWith(node)`.

## Traps

- **Whitespace.** An indented template is full of text nodes that DOM calls do not make; between two inline things
  (two buttons) a space is *drawn*. `layout: true` drops the first kind and keeps the second; when a space is meant
  between two inline children, put `' '` between them in the call.
- **`value`, `checked`, `selected` are properties.** `wgEl` sets them as properties; an `<option>` takes `selected`
  only once it is in its `<select>`; set `select.value` after the options are in.
- **Entities.** `&nbsp;` is `'\u00a0'`; `&middot; &times; &rarr; &hellip;` are the characters. Text that went
  through `escHtml` *and* held an intended entity was double-handled in the old code: the old DOM (golden) says
  what it came out as; match that.
- **Helpers that take markup as an argument** (`this.row('Ground', '<select ...>')`): their callers change with
  them. Do the leaves first and keep to one slice.
- **Readers of the markup.** Code that reads `.innerHTML` back, or finds children by position (`children[2]`),
  breaks if the structure moves. grep before.
- **Ids.** Literal `{ id: 'x' }` only (the guard reads them). Two elements must not get one id.
- **`title` and `data-*`.** A `title` may hold newlines; a `data-fooBar` attribute is `data-foobar` in HTML and
  `dataset.foobar`: keep the name the reader uses.
- **Big lists.** `wgSet` builds into a fragment and swaps once; do not append to a live node in a loop.
- **Focus, scroll and selection** are lost on a rebuild exactly as before. Do not "improve" that here.
- **`escHtml` stays** while anything unconverted uses it; remove an import only when `grep` says nothing does.
- **The harness stubs** `$`, `$$`, `T`, `escHtml`, `toast` and loads only the modules a test names: a test that loads
  a converted module needs `src/04_dom.js` (Slice 1's harness change does that for all of them).
- **Robin's parts.** Smallest possible diff; keep his header and layout; list it in the hand-off.

## Decisions for Static

Until one is decided, do not do the work that depends on it.

- **D1 (decided 2026-12-03, Static: as recommended): what a language pack's text may be.** *Recommended:* **plain text everywhere.** `T()` output is set with
  `textContent`; the one built-in key that has a `<code>` becomes two keys or a `{code}` variable the call fills
  with an element; `data-tx` elements are set with `textContent`; a pack that has markup in it shows the markup
  as text. The alternative is a small allow-list renderer (`b i code br`, `&amp; &lt; &gt;`) written with DOM
  calls; it keeps packs able to bold a word and costs a parser. 161 keys, one with markup, says the first is
  enough. *Until decided:* leave the 10 `T()` places and `05_text.js` alone.
- **D2 (decided 2026-12-03, as recommended): names and place of the helpers.** *Recommended:* as above (`wgEl`, `wgSet`, `wgKids`, `wgLines`, `wgHint`,
  `wgOptions` in `src/04_dom.js`).
- **D3 (decided 2026-12-03, as recommended): places that are only numbers.** Some places build SVG or markup from numbers the page itself formats
  (curves, bars). *Recommended:* convert everything that can carry text first; leave number-only ones for last,
  and if kept, mark each with `// html-ok: numbers only` and list it in this file under **Left alone**, so the
  baseline can still end at "only these, each said why".
- **D4 (decided 2026-12-03, as recommended): Robin's parts.** *Recommended:* convert the places in them that show data, minimal diff, one patch for all
  of his parts at the end of Phase 4, with a note per part, so Static can send it as a page-source patch.
- **D5 (decided 2026-12-03, Static: changed from the recommendation): `escHtml` afterwards.** It does not stay. The
  few hand-built attribute values that remain are built with DOM calls too, so `escHtml` (`03_core.js`) and `loEsc`
  (`59_wg_loadorder.js`), and `tests/escape.test.js`, are deleted in Phase 6 once nothing calls them. (Today they
  are called only in the files that still have sinks.)
- **D6 (decided 2026-11-30): `WgUI.sectionsHtml` is converted in four slices, not one.** The chain is too big for
  one patch (the sections builder, its bar, the build summary, the reference dialog, the record dialog's inputs,
  forms and frame). Slices **A** (the build summary), **B** (the reference dialog), **C1** (the record dialog's
  inputs and forms) and **C2** (the record dialog's frame) are in **Next**, in that order.
- **D7 (decided 2026-11-30): the old string builders may stay beside the new node builders until their last caller
  is converted.** `sectionsHtml` (string) stays beside `sectionsEl` (nodes), and the string bar is `sectionBarHtml`
  beside the node `sectionBar`, until C2 deletes them. No adapter parses a string into nodes; the two are separate
  functions and a test compares what they build (Pattern 7).
- **D8 (decided 2026-11-30): `WgForms.html` (`53_wg_record_forms.js`) is converted in C1, together with `input`.**
  They share `E.input`, so the inputs, `listTable`, `fieldRows`/`fieldGroups` and `WgForms.html` go in one slice,
  with a string-versus-node oracle in the test (Pattern 7).

- **D9 (2026-11-30, Static: fix it):** (a) *the textarea's leading newline:* the old HTML parser dropped one
  newline that began a text box's text, so the box showed it without and a change sent back lost it. Fixed:
  `inputEl` keeps the value whole (`record_dom.test.js` holds it). (b) *`data-c`:* the old code left a list
  column's name unescaped in `data-c`; the node builder holds it whole (the names are fixed by the engine, so not
  reachable from a mod).

- **D10 (decided 2026-12-04, Static: the block tree): the Help page's document body.** `62_wg_help.js` wrote `d.body`
  (one `help_doc` answer, the engine's HTML rendering of a markdown file) with `innerHTML`. Three ways were weighed:
  keep it as the one place the page writes markup, with a marked exemption; parse it in the page with `DOMParser`
  and rebuild an allow-list of tags (bending D7, and a second allow-list beside the Rust one); or have the engine
  answer a tree. *Decided:* the tree: `toolscore::docs::render` makes blocks, `help_doc` answers them as JSON
  (`blocks_json`) and the page builds elements from them, because that page's Markdown presentation is to be worked on
  anyway, and the tree is what that work builds on (a better parser, such as `comrak`, would produce the same tree).
  The HTML the Python wrote is still made from the tree (`blocks_html`) for the renderer's tests. Done in slice 43.

- **D11 (decided 2026-12-07, Static: (a), the marked exemption): Mermaid's drawing.** `50_wg_editor_lua.js` `luaShowChart` writes what
  `mermaid.render` answers, a string of SVG markup, with `body.innerHTML=svg`. It is the one place the page writes
  markup that a library made from text that is not ours (a script's function names reach the chart). Mermaid is set to
  `securityLevel:'strict'` (it runs its own DOMPurify over the chart text and encodes labels), and the CSP stops
  script. Three ways: **(a)** keep it as the one marked exemption (`// html-ok: mermaid's own svg, securityLevel
  strict`, listed under **Left alone**, D3's way), recommended: parsing it again with `DOMParser` and an allow-list
  of SVG tags would be a second sanitizer on top of Mermaid's, D10's argument; **(b)** `DOMParser` plus an allow-list
  of tags and attributes, which bends D7; **(c)** drop Mermaid and draw the charts from luacore's tree with `wgEl`
  (`svg:` tags), a rewrite of the chart panel. Decided (a): the place carries `// html-ok: Mermaid's own SVG, made at securityLevel 'strict'` on the line above it, `html_sinks.js` does not count a sink so marked (it lists it, and a mark with no reason does not count), and it is named under **Left alone**.

## Next, in this order

**Next: Phase 3** (below; slices 13 to 56 are in (45 adds the Help page's extensions; 44 reads the Help documents with comrak, D10's tree unchanged in shape; 34 to 38 are the record dialog, settings, Setup, the script editor and the name dialog, each with its golden files; 39 is the object inspector, `24_ori.js`, a part of Robin's; 40 is the full help beside it, `46_wg_tfh.js`, and `Ori.recId`; 41 is the Help page's list and error line, `62_wg_help.js`, whose document body is 43 (D10); 42 is the core of D1, a language pack's words as text (`05_text.js` `Text.apply`, the wording table, the report title); 18 and 23 are tests only; 19 to 22 are `60_wg_conflicts.js`, which is finished; 24 and 25 convert `61_wg_tools.js`, which keeps two places of the page's own fixed text; 46 and 47 are the Scripts panel, `73_wg_scripts.js`, which is finished; 26 and 27 are tests only for the Dialogue window's views: 38 `dvw_*` golden files cover all 14 places of `52_wg_dialogue_views.js`, 28 and 29 convert it, and `52_wg_dialogue_views.js` is finished; 30 and 31 cover and convert the sound player in `63_wg_sound.js`; 32 and 33 cover and convert the rule maker's problems list in `66_wg_rulemaker.js`, which keeps one place of the page's own fixed text): `50_wg_editor_qmenu.js`, `71_wg_walk.js`, `39_wg_coverage.js`, `68_wg_cellgrid.js`, `70_wg_regions.js`, `50_wg_editor_uses.js` and the error line of `50_wg_editor_ref.js`). Phase 2 is finished: slices A, B, C1 and C2 closed the `sectionsHtml` chain. 48 is the four constant panes of `48_wg_tools.js`. 49 is its plugin selects, review line and check list, 50 the last four places, and `48_wg_tools.js` is finished. 51 is the Lua panel, `50_wg_editor_lua.js` (Mermaid's SVG is the marked exemption, D11), 52 and 53 `41_wg_meshview.js`, which is finished, 54 `50_wg_editor_dialogue.js`, which is finished. 56 is Phase 4's conversion: the 10 places in Robin's `11_events.js` and `18_cellpreview.js`, the `Tnode()` companion in `05_text.js`, the built-in wording fixed and `moreHtml` deleted. **Next: the kept fixed-text places (`61_wg_tools.js` 2, `64_wg_setup.js` 1, `66_wg_rulemaker.js` 1) and Phase 6 (`escHtml` goes, D5).**

**Phase 1.** Slice 1 is done (above). **0b (optional,
needs the engine binary):** make `boot.js` write which sinks it ran (`WG_SINKS_OUT`: in `beforeParse`, wrap the
setters like `editor/harness.js` does; `boot.js` evaluates one inline script, so a stack line is a line of the
assembled page: find each part's start offset with `html.indexOf(partText)` to turn it into a file and line), and
merge that into the ledger. Until then `boot.js` reaches places the ledger lists as not reached.

**Phase 2: our parts the tests already reach** (convert, golden and `markup_names`-style tests first): done on
2026-11-30, slices 2-7: `55_wg_messages`, `69_wg_keys`, `76_wg_physics`, `50_wg_editor_cells`,
`50_wg_editor_objects`, `67_wg_land`, `56_wg_workflow`, `59_wg_loadorder` (its warning chips too, slice 7, Static's
call: the kind is a value now), `51_wg_editor_ui` and `50_wg_editor_build`. The drag thumbnail followed (slice 8).
Left in them: `50_wg_editor_build.js` `drawBuild` (built by `WgUI.sectionsHtml`, which other views use too): taken in
the four slices below (D6), done in this order, one patch each:

- **A, the build summary (done 2026-11-30, see Done 9):** `drawBuild` with `WgUI.sectionsEl` and a node `sectionBar`
  beside the string builders.
- **B, the reference dialog (done 2026-11-30, see Done 10):** `50_wg_editor_ref.js` `drawRef` with `doorInputs`, on
  `sectionsEl` and the node `sectionBar`. `sectionBarHtml` stays: the record dialog still calls it, C2 deletes it.
- **C1, the record dialog's inputs and forms (done 2026-11-30, see Done 11):** `inputEl`, `listTableEl`,
  `fieldRowsEl` and `WgForms.el` beside the string `input`, `listTable`, `fieldRows` and `WgForms.html`
  (`53_wg_record_forms.js`), converted together because they share `E.input`; `record_dom.test.js` keeps the string
  builders as the oracle and compares string against node (Pattern 7).
- **C2, the record dialog's frame (done 2026-11-30, see Done 12):** `drawRecord`'s own `h`, the `.edAllFields`
  wrapper and the `INFO` result div built with calls on `sectionsEl`, the node `sectionBar`, `fieldRowsEl` and
  `WgForms.el`; the old string builders (`input`, `listTable`, `fieldRows`, `WgForms.html`, `sectionsHtml`,
  `sectionBarHtml`) deleted, with the oracle halves of `record_dom.test.js` and `sections_dom.test.js`. The
  `sectionsHtml` chain (D6) is finished.

**Phase 3: cover first (its own tests-only patch, passing on old code), then convert:** `60_wg_conflicts` (21, none
reached), `52_wg_dialogue_views` (17), `61_wg_tools` (24), `48_wg_tools` (12), `73_wg_scripts` (10),
`50_wg_editor_lua` (6), `66_wg_rulemaker`, `62_wg_help`, `63_wg_sound`, `64_wg_setup`, `46_wg_tfh`,
`41_wg_meshview`, and the rest of `50_wg_editor_*`. These show record ids, plugin names, script text and cell
names: after Phase 2, they matter most. A tests-only patch for one of them is a good session by itself.

**Phase 4: Robin's parts (D4):** `09_ui` (3), `11_events` (5), `18_cellpreview` (6), `19_settings` (2), `24_ori` (3).

**Phase 5: `T()` and `05_text.js` (D1).** The sweep's `pack` mode becomes meaningful only with the real `T()`
(Phase 1, 0b), and should then be moved into the gate.

**Phase 6: close-out.** The baseline is empty (or holds only D3's marked places), so make `html_sinks.js` fail on
*any* non-literal sink, not just a new one; remove `escHtml` where nothing uses it; put the sweep's `pack`
mode in its gate; move this file's "Done" into `CHANGELOG.md` and delete the plan from `TODO.md`'s list of
open work.

`node sink_inventory.js --next` suggests a file by how few of its places are unreached or built elsewhere; it is
a guide, the order above is the plan.

## Hand-off

- A patch: `git diff` from the zip you were given, with a first line `Suggested-Commit: <one line>`, as
  `tools/apply_patch.ps1` expects. Check it with `git apply --check` against a pristine copy of that zip, and that
  its `CHANGELOG.md` hunk does not touch the lines other patches in flight touch (put the bullet at the end of a
  section nobody else is editing).
- A `CHANGELOG.md` bullet under the current release (bold first sentence; what changed, where, how it was checked;
  N places leave the baseline, 205 -> M; the tests by name; **what was not run**).
- One row in **Done** below.
- Robin-origin parts touched, if any, by file.
- Anything you stopped on.

Commit title shape: `Page: <view> builds its markup with DOM calls (N sinks gone)`; for a tests-only slice,
`Tests: <view> hostile names and golden DOM, before its markup is converted`.

## Left alone on purpose

Literal-only assignments (`innerHTML = ''`, a fixed template): the lint allows them (the sweep counts about 900
runs of them across its six modes). `ui/assets/mermaid.min.js` (vendored). `04_tx_markup.js` (generated by
`tests/gen_tx_markup.js`; it is data, and stays markup until D1). `ui/viewer_only.html`. Number-only places kept
under D3 and D11 are listed here, each marked `// html-ok: <reason>` in the source (`html_sinks.js` leaves a marked sink out of the baseline and prints it):

- `50_wg_editor_lua.js` `luaShowChart`: `body.innerHTML=svg`, Mermaid's own SVG at `securityLevel:'strict'` (D11).

## State of play

Regenerate with `node taint_sweep.js --write-ledger` then `node sink_inventory.js`; the output below is from
2026-11-27, before any slice.

```
known places: 205, reached by a test: 47 (23%)

by kind:
  message    19 place(s),   1 reached
  options    15 place(s),   2 reached
  rows       32 place(s),  10 reached
  template   85 place(s),  23 reached
  variable   44 place(s),  11 reached
  t-markup   10 place(s),   0 reached

by file (places, reached):
  61_wg_tools.js             24   2
  60_wg_conflicts.js         21   0
  52_wg_dialogue_views.js    17   0
  48_wg_tools.js             12   0
  59_wg_loadorder.js         11   7
  56_wg_workflow.js          10   7
  73_wg_scripts.js           10   0
  50_wg_editor_build.js       9   5
  51_wg_editor_ui.js          9   6
  18_cellpreview.js           6   0
  50_wg_editor_lua.js         6   0
  11_events.js                5   0
  41_wg_meshview.js           5   0
  50_wg_editor_dialogue.js    5   1
  50_wg_editor_script.js      4   1
  67_wg_land.js               4   4
  09_ui.js                    3   0
  24_ori.js                   3   0
  46_wg_tfh.js                3   0
  50_wg_editor_cells.js       3   3
  50_wg_editor_qmenu.js       3   1
  50_wg_editor_record.js      3   1
  50_wg_editor_uses.js        3   2
  62_wg_help.js               3   0
  63_wg_sound.js              3   0
  66_wg_rulemaker.js          3   0
  19_settings.js              2   0
  50_wg_editor_objects.js     2   2
  50_wg_editor_ref.js         2   1
  55_wg_messages.js           2   2
  64_wg_setup.js              2   0
  05_text.js                  1   0
  39_wg_coverage.js           1   0
  68_wg_cellgrid.js           1   0
  69_wg_keys.js               1   1
  70_wg_regions.js            1   0
  71_wg_walk.js               1   0
  76_wg_physics.js            1   1

slices to take next (a file at a time; fewest places the tests do not reach, fewest built elsewhere):
  55_wg_messages.js           2 place(s),   2 reached   template 2
  67_wg_land.js               4 place(s),   4 reached   rows 2, template 2
  69_wg_keys.js               1 place(s),   1 reached   variable 1
  76_wg_physics.js            1 place(s),   1 reached   variable 1
  50_wg_editor_cells.js       3 place(s),   3 reached   message 1, template 1, variable 1
  39_wg_coverage.js           1 place(s),   0 reached   options 1
  68_wg_cellgrid.js           1 place(s),   0 reached   template 1
  70_wg_regions.js            1 place(s),   0 reached   template 1
```

## Done

| Slice | Date | What | Places | Baseline |
|---|---|---|---|---|
| 0 | 2026-11-27 | Tooling and this plan: `taint_sweep.js` (six payload modes, sink ledger), `golden/` (DOM shape, hostile strings), `sink_inventory.js`, `editor/golden_sig.test.js`, `editor/markup_names.test.js`; CI runs the sweep | 0 | 205 |
| 1 | 2026-11-30 | `src/04_dom.js` (`wgEl`, `wgSet`, `wgKids`, `wgLines`, `wgHint`, `wgOptions`), the harness loads it, `editor/dom_helpers.test.js` | 0 | 205 |
| 2 | 2026-11-30 | The Messages panel (`55_wg_messages.js`): head and rows built with calls; `editor/messages_dom.test.js` with five golden files | 2 | 203 |
| 3 | 2026-11-30 | The Keys panel (`69_wg_keys.js`) and the Physics panel (`76_wg_physics.js`) built with calls; `editor/keys_dom.test.js` (three golden files) and `editor/physics_dom.test.js` (seven) | 2 | 201 |
| 4 | 2026-11-30 | The Cell View's cell list and references (`50_wg_editor_cells.js`: `drawCells`, `loadRefs`) built with calls; `moreEl`, the "N more" row (`50_wg_editor_objects.js`), with `editor/more_dom.test.js`; `editor/cells_dom.test.js` (19 golden files) | 3 | 198 |
| 5 | 2026-11-30 | The Object Window's tabs and table (`50_wg_editor_objects.js`: `fillTabs`, `drawRows`) built with calls; `editor/objects_dom.test.js` (13 golden files) | 2 | 196 |
| 6 | 2026-11-30 | The Land panel (`67_wg_land.js`: the panel, texture, mask and cell lists), the Workflow panel (`56_wg_workflow.js`: conditions, who can say, the roll, completion, script references, search everything) and the Load order page (`59_wg_loadorder.js`: the layout, rows, data, ages, errors, warnings; not the chips) built with calls; `editor/land_dom.test.js` (35 golden files), `editor/workflow_dom.test.js` (28), `editor/loadorder_dom.test.js` (35); `land_qol.test.js` and `lo_qol.test.js` load `04_dom.js` | 22 | 172 |
| 7 | 2026-11-30 | The Editor's menus, keys sheet, toolbar, popped-out windows, name lists, preview cards and placing banner (`51_wg_editor_ui.js`; `previewEl` replaces `previewHtml`), the Verify, setups, pending and build panels (`50_wg_editor_build.js`), and the Load order warning chips; `editor/editor_ui_dom.test.js` (17 golden files), `editor/build_dom.test.js` (42), the chips' hostile kinds in `loadorder_dom.test.js` | 17 | 155 |
| 8 | 2026-11-30 | The drag thumbnail (`51_wg_editor_ui.js` `dragStart`): its url a value; hostile strings as the thumbnail url, the preview's placed count and Workflow's engine counts | 1 | 154 |
| 9 | 2026-11-30 | Slice A of the section chain (D6): the build summary (`50_wg_editor_build.js` `drawBuild`: hint, carries table, "Where it goes" with its select, input, chips, radios and state line) built with calls; `WgUI.sectionsEl` (nodes) beside `sectionsHtml`, the node `sectionBar` beside `sectionBarHtml` (the record and reference dialogs call the string forms until B and C2); `build_dom.test.js` gains 10 golden files (`build_draw_*`, made on the string code), `editor/sections_dom.test.js` (string-versus-node oracle, wiring) | 1 | 152 |
| 10 | 2026-11-30 | Slice B of the section chain (D6): the reference dialog (`50_wg_editor_ref.js` `drawRef`: header rows, hints, the field table with its rows, vec rows and nudge buttons, bool, grid, number and text inputs; `doorInputs`: checkbox, datalist, number inputs, buttons) built with calls on `WgUI.sectionsEl` and the node `sectionBar`; `ref_dom.test.js` (22 golden files `ref_*`, made on the string code: ordinary, warning and queued, door with and without a destination, door without cells, new reference, every field shape, hostile strings; wiring checks). The old code left a field's path unescaped in `data-rpath` (paths are names the engine fixes, so not reachable from a mod); the DOM escapes it, and the test's hostile path is in a door field, which has no `data-rpath`, so no golden changed. The `:25` message sink in `openRef` is left | 1 | 151 |
| 11 | 2026-11-30 | Slice C1 of the section chain (D6, D8): the record dialog's inputs and forms as nodes, beside the string builders `drawRecord` still calls (D7; no baseline place is converted until C2): `Editor.inputEl` (the six shapes: checkbox, select, box, input with range, step, `maxlength` and datalist, list, group note), `listTableEl` (thead, per-cell range marks, the 300-row cut, Add and remove), `fieldRowsEl`, `fieldGroups` unchanged (it builds no markup), and `WgForms.el` (every part shape: field, flag, enum, radio, group, grid, list, text, color, armor class, art and icon); each returns nodes (an array for `inputEl` and `listTableEl`, `null` for a type with no form). `record_dom.test.js`: 108 golden files `rec_*` made on the string code (every field shape, read-only, hostile, ranges, long lists, all 23 forms, queued and read-only forms, hostile forms) and the oracle (string versus node over those shapes, every form in seven modes, edge-whitespace text, selects, flags, 20 list shapes, hostile strings, the list state `_lists`). Kept as the old code had it: the HTML parser dropped one newline that began a text box's text, so `inputEl` does the same. The old code left a list column's name unescaped in `data-c` (names the engine fixes, so not reachable from a mod); the node builder holds it whole, and the oracle's hostile columns are tested on the nodes only | 0 | 151 |
| 12 | 2026-11-30 | Slice C2 of the section chain (D6), the last of it: the record dialog's frame (`50_wg_editor_record.js` `drawRecord`: the Defined-in row, the whole, new, lossy and kept hints, the button row, the copy and rename row, the `.edAllFields` wrapper with its summary, the `INFO` result div) built with calls on `WgUI.sectionsEl`, the node `sectionBar`, `fieldRowsEl` and `WgForms.el`, set with one `wgSet`; the sink `body.innerHTML=h+...` is gone. Deleted, with no caller left (searched all of `src/`; the `this.input(` of `82_wg_htn.js` and `09_ui.js` are their own methods): `Editor.input`, `listTable`, `fieldRows`, `WgForms.html`, `WgUI.sectionsHtml`, `WgUI.sectionBarHtml`. `record_dom.test.js` and `sections_dom.test.js` lose their string-versus-node halves and keep the node-only checks (every shape and form builds, list state, ranges, the leading-newline rule, hostile cases through `H.inert`, wiring); the 108 `rec_*` golden files and all other goldens are unchanged | 1 | 150 |
| 13 | 2026-12-02 | The cell picker's Heat plugin list (`39_wg_coverage.js` `bindPicker`) built with `wgOptions`; `editor/coverage_dom.test.js` (4 golden files `cov_*`, made on the string code: ordinary names shown and hidden, none, the ten hostile names; the wiring: the first plugin chosen, the focus kept, the list not rebuilt while the count matches, Heat and list `onchange`) | 1 | 149 |
| 14 | 2026-12-02 | The render window's cell labels (`68_wg_cellgrid.js` `build`: name, grid, region) and the cell picker's region bar (`70_wg_regions.js` `bar`: tool buttons, swatch, region list, Make cells) built with calls; `editor/cellgrid_dom.test.js` (3 golden files `cellgrid_*`) and `editor/regions_dom.test.js` (5 golden files `regions_*`), made on the string code: ordinary, blank and trimmed names, an interior skipped, tool and region variants, no Editor, hostile names; wiring | 2 | 147 |
| 15 | 2026-12-02 | The Use Report (`50_wg_editor_uses.js`: `showUses`' reading hint and error, `drawUses`' summary, index and twins hints, records and cells tables, Replace row) and the reference dialog's error line (`50_wg_editor_ref.js` `openRef`) built with calls; `editor/uses_dom.test.js` (22 golden files `uses_*`, `ref_open_error`, made on the string code: reading, error, none, records, one live, index partial and done, twins, cells with and without a cell on screen, only losers, hostile strings; wiring: the Replace row, a row's click, an empty id) | 4 | 143 |
| 16 | 2026-12-02 | The first-person body's panel (`71_wg_walk.js` `draw`: preset list, the eight stat rows with a range and a number box, feet list, footsteps volume, the Levitate and Collision shapes buttons, the speeds line) built with calls; `editor/walk_dom.test.js` (3 golden files `walk_*`, made on the string code: default, levitating with a world, stats out of range; wiring: slider and box, preset, buttons, volume, feet). No text from a mod reaches it (the page's own labels and numbers); converted so the place leaves the baseline without a D3 mark | 1 | 142 |
| 17 | 2026-12-02 | The Q menu's body (`50_wg_editor_qmenu.js` `showMenu`: rules, items with label, key hint and action name, submenus) and the Transform panel (`showTransform`: header, the Move, Turn and Scale rows, Apply and Reset, the snap buttons) built with calls; `editor/qmenu_dom.test.js` (5 golden files `qmenu_*`, made on the string code: ordinary menu, one item, empty submenu, hostile strings, the Transform panel; wiring: an item's action, a submenu's click, Apply, Reset, snap, Scale together, Close, Enter). The panel was reached by no test before | 2 | 140 |
| 18 | 2026-12-02 | Tests only, Phase 3 "cover first": the Conflicts page (`60_wg_conflicts.js`, 21 places) through `editor/conflicts_dom.test.js` (52 golden files `cf_*`, made on the string code: record list, "more" line, cell plugins select, file list and detail, texture comparison, fields and value panel, patch row, terrain view, plugin tree, peers, bulk merge; each with its hostile variant through `H.inert`; wiring checks). Passes on the old code, no hole found; all 21 places reached. The test stands in a canvas context and `ImageData` | 0 | 140 |
| 19 | 2026-12-02 | The Conflicts page's cell plugins' select (`60_wg_conflicts.js` `scan`, `wgOptions`), record list (`draw`: header, rows with the deleted mark, the "N more" line) and file list (rows with the identical and mesh marks) built with calls; the 52 `cf_*` golden files of slice 18 unchanged | 5 | 135 |
| 20 | 2026-12-02 | The Conflicts page's fields table (`60_wg_conflicts.js` `fields`: legend, header, rows, cells, "click to view" links, error line), one file's detail (`file`: providers, mesh note, identical line, Compare button) and the texture comparison's lines (`texture`) built with calls; the 52 `cf_*` golden files unchanged | 5 | 130 |
| 21 | 2026-12-02 | The Conflicts page's value panel (`60_wg_conflicts.js` `showValue`: the numbered table, the `name: value` lines), a LAND record's terrain (`terrain`: error line, the chips, Difference against and Choose the strategy selects, the canvas, the notes) and the patch row (`drawActs`: From select, the buttons, the field box, Terrain and strategies) built with calls; the 52 `cf_*` golden files unchanged | 5 | 125 |
| 22 | 2026-12-02 | The Conflicts page's plugin tree (`60_wg_conflicts.js` `drawTree`: plugin, type and record rows, the "N more" line, the empty line), the peers line (`peers`) and the bulk merge panel (`bulk`: error, nothing-to-take, the intro, the buttons, the field table) built with calls; the 52 `cf_*` golden files unchanged. `60_wg_conflicts.js` has no place left but literals and clears | 6 | 119 |
| 23 | 2026-12-02 | Tests only, Phase 3 "cover first": the Tools page (`61_wg_tools.js`, 24 places) through `editor/tools_dom.test.js` (54 golden files `tools_*`, made on the string code: the Mesh optimizer's table, "more" line, empty, error and not-written lines; Check meshes' table with guesses, sound, none, error and not-written; the Merge settings form and Your mods list; Merge to master's and tes3cmd's plugin lists; tes3cmd's record changes with kind chips, filter, undone and the 2000 cap; Journal quests and stages; Save Check's dependency lines; the masters list; Backups; Lint's chips and warnings; each with its hostile variant through `H.inert`; wiring checks). Passes on the old code, no hole found; the JSON answers go through the harness engine so the sweep taints them. A change's `kind` (tes3cmd) and a Mesh optimizer row's numbers are the engine's own words and numbers, which the old code writes unescaped: the test keeps them to the engine's vocabulary, as the `data-c` note in Phase 2 does | 0 | 119 |
| 24 | 2026-12-02 | The Tools page's Mesh optimizer (`61_wg_tools.js` `moRun`, `moDraw`, `moWrite`: error line, the table, the "more" line, the not-written lines), Check meshes (`mcRun`, `mcDraw`, `mcWrite`: error, the empty line, the table with each fault and its guess mark, not-written) and Merge settings (`mergeMine` select, `mergeOpen` form) built with calls; the 54 `tools_*` golden files of slice 23 unchanged | 9 | 110 |
| 25 | 2026-12-02 | The rest of the Tools page's dynamic markup (`61_wg_tools.js`): the Merge to master and tes3cmd plugin lists (`m2Draw`, `t3Draw`), tes3cmd's results (`t3ResDraw`: the plugin select, the kind chips, the changes table and its "more" line), the Journal (`drawQuests`; `showQuest`'s stages with their conditions, effects, Also sets links and Set by rows), Save Check's dependency lines, the masters list, Backups and Lint (`drawLint`: chips, the empty line, each warning) built with calls; the 54 `tools_*` golden files unchanged. Two places stay in the file, both the page's own fixed text: the whole-page template in `build` (its Tools list is the constant `TOOLS`) and the record-type boxes in `obInit` (the constant `OB_TYPES`) | 13 | 97 |
| 26 | 2026-12-02 | Tests only, Phase 3 "cover first": the Dialogue window's view switch, Flow and Map (`52_wg_dialogue_views.js`: `attach`, `flow`, `map`) through `editor/dialogue_views_dom.test.js` (15 golden files `dvw_*`, made on the string code: the switch, a Flow with every chip kind, choices and answers, an orphan, an edited and a modified response, the edges, empty, one response, no topic, reading, error; the Map with every node and edge kind, two steps and capped, alone, no topic, reading, error; each with its hostile variant through `H.inert`; wiring checks). Passes on the old code, no hole found. Left for slice 27: the Flags view and the In game view (8 places); `err` and `textHtml` are shared helpers that return markup, so the conversion changes their callers together | 0 | 97 |
| 27 | 2026-12-02 | Tests only, the other half of the Dialogue window's views: the Flags blackboard (`flags`: the table, its filter and 800 cap, a name's writers and readers, the reading line and errors) and the In game rehearsal (`play`, `fillLists`, `fillNpcs`, `drawTopics`, `drawLog`) added to `editor/dialogue_views_dom.test.js`: 38 golden files `dvw_*` in all (23 new: flags, filtered, no match, cap, none, detail with and without rows, both errors, reading; the play form default, set, from where the speaker is, no lists; topics, none; the log with an error, a goodbye, lines with assumptions, journal and goodbye notes, empty lines and choices; after a choice; each with hostile variants through `H.inert`; wiring: a row, back, Goodbye, a choice, a topic). Passes on the old code, no hole found; every place of `52_wg_dialogue_views.js` is reached | 0 | 97 |
| 28 | 2026-12-02 | The Dialogue window's view switch (`52_wg_dialogue_views.js` `attach`), Flow (`flow`: reading line, error, the cards with their chips, choices and answers, the edges, the top) and Flags (`flags`: the table and its filter, a name's writers and readers, the error lines) built with calls, and the Map's reading and error lines; `err` now gives the message (no markup) and `textNodes` is the line's text as nodes, `textHtml` staying for the In game log until slice 29; the 38 `dvw_*` golden files unchanged | 11 | 86 |
| 29 | 2026-12-02 | The rest of the Dialogue window's views (`52_wg_dialogue_views.js`): the Map's header and SVG (`map`: edges, nodes with their titles, the legend, the controls, built with `svg:` elements), the In game form (`play`: the speaker, cell, player and game boxes and selects), its lists (`fillLists`, `fillNpcs`), the topics (`drawTopics`) and the conversation log (`drawLog`) built with calls; `textHtml` removed (`textNodes` serves the log); the 38 `dvw_*` golden files unchanged. `52_wg_dialogue_views.js` has no place left but literals | 6 | 80 |
| 30 | 2026-12-02 | Tests only, Phase 3 "cover first": the record dialog's sound player (`63_wg_sound.js` `player`, 3 places) through `editor/sound_player_dom.test.js` (10 golden files `snd_*`, made on the string code: the player, clip, silent, stereo and six-channel, one source and none, reading, error; each with its hostile variant through `H.inert`; Play, Stop and the volume checked). Passes on the old code, no hole found; all 3 places reached | 0 | 80 |
| 31 | 2026-12-02 | The record dialog's sound player (`63_wg_sound.js` `player`: the reading line, the error line, the facts, where the file comes from, the clip and silent warnings, the waveform and the controls) built with calls; the 10 `snd_*` golden files unchanged. `63_wg_sound.js` has no place left but literals | 3 | 77 |
| 32 | 2026-12-02 | Tests only, Phase 3 "cover first": the rule maker (`66_wg_rulemaker.js`, 3 places) through `editor/rulemaker_dom.test.js` (7 golden files `rm_*`, made on the string code: the window as built, the problems list with none, errors and warnings, the engine's error; hostile variants through `H.inert`; wiring checks). Passes on the old code, no hole found; all 3 places reached. The window's template (`build`) holds only the page's own `KINDS` and `PRIORITY` text and is covered by its golden file, no hostile variant | 0 | 77 |
| 33 | 2026-12-02 | The rule maker's problems list (`66_wg_rulemaker.js` `refresh`: each problem's severity, message and source, "No problems.", the engine's error line) built with calls; the 7 `rm_*` golden files unchanged. The window's template in `build` stays (its `KINDS` and `PRIORITY` are the page's own text) | 2 | 75 |
| 34 | 2026-12-03 | The record dialog's two string places (`50_wg_editor_record.js`): the Edit record / Edit reference row `decorateOri` puts in the preview's object panel, and `openRecord`'s engine-error line (`wgHint`); `editor/record_ori_dom.test.js` (3 golden files `rec_ori_placed`, `rec_ori_base`, `rec_open_error`, made on the string code before the conversion; wiring: both buttons, the row in front, nothing added without a type or an id; the hostile error text). Nothing from the object is drawn in the row, so it is for the baseline; the error line is the real one | 2 | 73 |
| 35 | 2026-12-03 | The old settings' two string places (`19_settings.js`): the language line under the picker (`Lang.note`: where packs go and what is known about the chosen one, with a pack's name, author, file, error and problem lines) and the theme list's rows (`Themes.fill`: the name and the tag of an unknown code); `editor/settings_dom.test.js` (11 golden files `set_*`, made on the string code before the conversion: the line with no pack, a missing one, a broken one, a good one, with problems past the fourth, no known packs; the rows, an unknown code, none; wiring: the rows' click and aria; hostile text in every field). The language line is the real one (a pack is a file anyone can write); a theme's label is the page's own or a pack's | 2 | 71 |
| 36 | 2026-12-03 | The Setup page's check lines (`64_wg_setup.js` `check`: what the engine says under each field, with the paths and names it found); `editor/setup_dom.test.js` (3 golden files `setup_checks`, `setup_checks_empty`, `setup_checks_hostile`, made on the string code before the conversion: every level, a box that comes back empty and is cleared, the ten hostile strings in every line). The page template of the same file (`build`, from the constant `SECTIONS`) stays for the constant templates, last | 1 | 70 |
| 37 | 2026-12-03 | The script editor's four string places (`50_wg_editor_script.js`): `openScript`'s error line, `checkResult`'s error line and compiler messages, `drawFindings` (the findings and "No problems found"); `editor/script_dom.test.js` (10 golden files `scr_*`, made on the string code before the conversion: findings in line order with errors marked, none, the open error; the result script's messages with and without the speaker's script, "It compiles", empty, reading, error; the ten hostile strings in every message; wiring: a finding's click selects its line). A compiler message and an engine error carry names and text from the script, so these are real | 4 | 66 |
| 38 | 2026-12-03 | The name dialog and the hint line of the page's helpers (`09_ui.js`): `askName`'s built window and its body line, and `hint`; `editor/askname_dom.test.js` (4 golden files `ask_*`: the window, its defaults, the hint made on the string code before the conversion and unchanged by it; the window with hostile words recorded on the fixed code, since the old code could not hold them). **A hole found and closed:** the window wrote `T('dlg.cancel')`, the page's own word for Cancel, into its markup unescaped, so a language pack could put an element there (the sweep's `pack` mode is report-only and the Editor tests stub `T`, which is why it never showed). `o.body` is text now, its two callers in `19_settings.js` hand over the words unescaped, and `hint(text, tip)` takes text (it has no callers). Wiring: Go, Cancel, the cross, Esc, Enter, the taken warning | 3 | 63 |
| 39 | 2026-12-03 | The object inspector (`24_ori.js`, Robin's part: `Ori.show`'s error line and panel, `Ori.render` as a list of nodes, `Ori.conflictBtn` as a node, `OriAcc.apply`'s heading moved instead of copied); `editor/ori_dom.test.js` (8 golden files `ori_*`, made on the string code before the conversion and unchanged by it: plain and linked ids, a door with and without a way through, sparse answers, the error, a closed section, the ten hostile strings in every place; wiring: the buttons, the door, the plugin links, a closed section kept). `Ori.recId` stays a string for `Tfh` | 3 | 60 |
| 40 | 2026-12-03 | The full help (`46_wg_tfh.js`: `Tfh.show`, `render`, `renderList`, `tile`, `renderDialogue`, its error line) built with calls, and `Ori.recId` (`24_ori.js`, Robin's part) answering a node; `editor/tfh_dom.test.js` (16 golden files `tfh_*`: 15 made on the string code before the conversion and unchanged by it, plus `tfh_hostile_numbers` recorded on the fixed code: the numbers the engine sends (an AI value, a rank, a lock, a count, an entry's level, a line count) were written into the markup unescaped and are text now; wiring: record links, tiles, View contents, Go through, the dialogue) | 3 | 57 |
| 41 | 2026-12-03 | The Help page's documents and contents list (`62_wg_help.js` `drawSide`) and its error line (`open`) built with calls; `editor/help_dom.test.js` (7 golden files `hp_*`, made on the string code and unchanged by it: the list with an open document, a missing one and the contents, fewer than three headings, none open, none found, the error, the hostile names, titles, headings, anchors and error; wiring: a document link asks for the document, a contents link only scrolls). The document body (`open`, one place) is the engine's escaped rendering of a markdown file and waits on D10; no test runs it | 2 | 55 |
| 42 | 2026-12-03 | D1, the core: a language pack's words are plain text. `Text.apply` compares and sets a `data-tx` element with `textContent` (it set `innerHTML`, so a pack could put an element in any `data-tx` element: closed), the wording table `04_tx_markup.js` holds text (`report.title` is "Load order & asset report", not `&amp;`), `gen_tx_markup.js` makes it from `textContent`, and the report dialog's title (`11_events.js`) is set as text. `editor/text_apply_dom.test.js`: the ten hostile strings through `Text.apply`, a rewritten element left alone, English back with its ampersand, `T()` handing the words back whole. The `<code>` in `gardenfell.<code>.toml` (three keys) was already text since slices 35 and 38 and stays text. 9 `T()`-in-markup places are left: 11_events (4), 18_cellpreview (5) | 2 | 53 |
| 43 | 2026-12-04 | D10, the Help page's document body, as a tree: `toolscore::docs` reads a document into blocks and inlines (`render`, `blocks_json`), `help_doc` answers `blocks` (not `body`), and `62_wg_help.js` builds elements from them (`WgHelp.blocks`) and nothing else; the HTML the Python wrote is made from the tree (`blocks_html`) so the renderer's tests and the Python comparison still hold, and old and new give the same HTML for all 40 Markdown files in the project and the page the same elements from either. A hole closed in the renderer: a list item that began with `<` was passed through as markup. `editor/help_body_dom.test.js` (4 golden files `hb_*`, the sample made on the string page and unchanged by the conversion; hostile strings in every kind; links and images vetted again; kinds the page does not know), `editor/help_sample.json` (made by the Rust renderer, pinned by `the_pages_fixture_is_current`); four Rust tests added to `docs.rs` | 1 | 52 |
| 44 | 2026-12-04 | The Help page's Markdown is read by **comrak** (`toolscore/Cargo.toml`, `Cargo.lock`, BSD-2-Clause, default features off) instead of the hand-written subset parser: `docs.rs` maps its syntax tree onto the page's blocks, so the JSON the page builds from is the same shape plus what the four GitHub extensions need (a hard break `br`, `check` on a task item, `start` on an ordered list, `align` per table column). The HTML the Python wrote, the byte-for-byte comparison with it, `body` and `escape` are gone (D10 had kept them for the tests). Raw HTML in a document is text everywhere; a link or image address is vetted in Rust and again in the page. Heading ids are made as before (markup characters left out), and a Rust test checks every `#anchor` link of the three shipped documents has its heading. `help_body_dom.test.js`: the sample grew and its goldens were made again (`hb_doc`, `hb_ext`), the page takes only left, center and right for alignment, a number for a start and a true or false for a box. `License/comrak`, `CREDITS.md`, `deny.toml` (`Unicode-DFS-2016`, finl_unicode's data license). Reads differently from the old parser in 16 of the 40 Markdown files here, none of them a Help document in a way that loses words: `FUN_0045a3f0`, `A*`, a table with an empty last cell, indented code and a link ending in a space were read wrongly before | 0 | 52 |
| 45 | 2026-12-05 | The Help page's extensions that add and do not take away: alerts, footnotes and inline footnotes, definition lists, highlight, subscript, superscript, math in backticks (shown as its source), wiki links, multi-line quotes, front matter (dropped), CJK-friendly emphasis (`toolscore/src/docs.rs`: new `Inline`, `Block`, `AlertKind`, `DescItem`, `Footnote`; the JSON kinds `mark`, `sup`, `sub`, `math`, `fnref`, `alert`, `dl`, `footnotes`; `62_wg_help.js`: the builder and its styles). Measured on the 40 files and on plain text first: `insert` and `math_dollars` stay off (they broke `**+ New**` and `$PATH, ($a)`), as `underline`, spoiler, greentext and the rest do, each with its reason in `options()`. Rust tests: three shipped documents read the same with the extensions as without, markup in every new place is text, `^` and `~` escapes, what is left off stays as it was. `help_body_dom.test.js`: `hb_doc` extended at its end (its first 16 nodes are slice 44's), `hb_ext2` new with hostile and malformed values; no new dependency | 0 | 52 |
| 46 | 2026-12-04 | Half of the Scripts panel (`73_wg_scripts.js`), tests first: a MessageBox's buttons (`drawMsg`), the log (`drawLogNow`), the player's health and what they carry (`drawPlayer`), and the live summary with its OpenMW Lua line and the actors (`drawLive`: the counts, `Not run`, Lua's status, failing scripts and note, the OpenMW folder button, each actor); `editor/scripts_dom.test.js` (18 golden files `spn_*`, recorded on the string code before the conversion and unchanged by it: every state of each, the 40-actor cap, the 200-line log, no Lua, Lua off and starting; wiring: a button chooses, the player's fields set, Set carries or drops an item; the ten hostile strings in every name, message, id, group, note and path). Left in the file for slice 47: the Which list (`drawWhich`) and the state panel (`drawStateNow` and its globals list). The × and · in the log and the player's items are kept as the characters they were | 6 | 45 |
| 47 | 2026-12-07 | The rest of the Scripts panel (`73_wg_scripts.js`), tests first: the Which scripts run list (`drawWhich`: the filter, All, None and By file/By script buttons, the built-ins and MWSE rows, a Lua script row, a file row, an MWScript row with its error-and-time badge slot, the hints) and the Game state panel (`drawStateNow`: the date, From a save, the globals filter and list, the journal and its line, Fight on sight, Head tracking, Topics added; the globals list's rows or `No global matches.`); `editor/scripts_state_dom.test.js` (22 golden files `wch_*` and `stt_*`, recorded on the string code before the conversion and unchanged by it: no Lua, Lua on and partly off, a filter that shows some and none, an empty list with and without Lua's note, no MWScripts, by file with a part-on file, the badges by script and by file, the plain state, full, with the settings swapped, 230 globals cut to 200, a filtered and an empty list, hostile; wiring: a switch, All, None, By file, the filter, a date, a global's float and long, From a save, the two settings, the journal; the ten hostile strings in every script path, flag, file, note, MWScript name, filter, global, journal id and topic). The checkboxes' `checked` and the filter's `value` are properties as the goldens read them. `73_wg_scripts.js` has no baseline place left | 3 | 42 |
| 48 | 2026-12-07 | The Preview's four tool panes (`48_wg_tools.js` `buildPanes`: Review with its mod select, With/Without, the five check buttons and stats; Landscape with the Ground select and Mark contested; Overlays with seven switches, the navmesh row and Measure; Links with the spot and report buttons, Views, Where used and Plugin's cells) built with calls; `row` and `sw`, which only `buildPanes` calls (the other `this.row`s are other objects'), return nodes now. Fixed text only, nothing from a mod goes into them, so no hostile strings; `editor/tools_build_dom.test.js` (4 golden files `tpn_*`, recorded on the string code and unchanged by the conversion; wiring: every id once, the hidden and empty parts, the selects' options, each handler). Slice 48 was cut to the 4 constant templates to stay under the size cap: the other 8 places of the file (`:232` `:238` `:267` `:293` `:393` `:681` `:922` `:944`/`:952`) are slice 49 | 4 | 38 |
| 49 | 2026-12-07 | The Review and check drawings of `48_wg_tools.js`, tests first: the Review mod select and the map's plugin select (`fillPluginLists`, `wgOptions`; the review added last when the list lacks it, the second select drawn again only when its length changes and its choice kept), the review's state line (`reviewMarks`: the counts and colored keys with it and without it) and the check list (`runCheck`: rows with title, label and note, the 300 cut, a row that opens its object or runs its action); `editor/tools_review_dom.test.js` (13 golden files `trv_*`, recorded on the string code and unchanged by the conversion; wiring; the ten hostile strings in every plugin name, review name, label, note and title). Kept as it was: a review whose name matches a plugin only without case is neither added nor selected | 4 | 34 |
| 50 | 2026-12-07 | The last four places of `48_wg_tools.js`, tests first: the Landscape info line (`landInfo`: the cell, its editors, the merged-lands counts, the load-order note), the navmesh agent select (`overlay('navmesh')`: the shapes named, the agent in use `selected`), the where-used list (`whereUsed`: rows with `data-i`, ground and count, the 400 cut, a row goes to its place) and the providers list under an inspector's asset (`decorateOri`: the winner in bold with a check mark, the others indented with two no-break spaces, lines joined by `br`, Compare); `editor/tools_lists_dom.test.js` (20 golden files `tli_*`, `tlu_*`, `tlp_*`, recorded on the string code and unchanged by the conversion; wiring; the ten hostile strings in every cell name, plugin name, shape, label and path). `48_wg_tools.js` keeps two literal-only assignments the lint allows (a clear and the Providers/Where used button bar); no baseline place is left in it | 4 | 30 |
| 51 | 2026-12-07 | The Lua panel (`50_wg_editor_lua.js`), tests first, five of its six places: `showLua`'s two hints (not an OpenMW setup, the scan's error), `drawLua` (the note and OpenMW lines, the findings table, the scripts table with its Source, Flowchart and Calls buttons) as nodes, the chart panel's error line with its `pre`, and a script's source with line numbers and its findings on their lines; `editor/lua_dom.test.js` (15 golden files `lua_*`, recorded on the string code and unchanged by the conversion; wiring: the three buttons only for a script with a file, a finding scrolls to its script; the ten hostile strings in every script path, flag, handler, finding, note, error, chart text and source line). The sixth, `body.innerHTML=svg` (Mermaid's own SVG), is **D11**, for Static. One edge that is not reachable: a chart that began with a newline lost it in the old parser's `pre`; luacore's charts begin with a keyword | 5 | 25 |
| 52 | 2026-12-07 | Half of the mesh viewer (`41_wg_meshview.js`), tests first: the selected block's fields (`select`: editable inputs, the read-only `details`, pending edits marked dirty, `No fields`), the maps' switches (`mapList`), the shapes list (`shapeList`: version headings, the solo mark) and the textures list `render` writes (one version, several, an error, nothing to draw); `editor/meshview_dom.test.js` (20 golden files `mvf_*`, `mvm_*`, `mvs_*`, `mvt_*`, recorded on the string code and unchanged by the conversion; wiring: an edit queues and a bad number does not, a map switch, a shape isolates; the ten hostile strings in every block type, field name, kind and value, pending value, shape name, version label, texture and error). Left for slice 53: `panel` with `treeHtml` and `drawOrderHtml` (`:157`, one chain, Pattern 7). **D11 applied here**: `luaShowChart`'s `body.innerHTML=svg` is marked `// html-ok: ...` and `html_sinks.js` now understands the mark (new: a marked sink is not counted, is printed, and needs a reason) | 4 | 20 |
| 53 | 2026-12-07 | The rest of the mesh viewer (`41_wg_meshview.js`), tests first: `panel` (the versions with their layout buttons, checkboxes and links, the View, Light, Maps, Alpha and Collision controls, the Shapes and Textures holders, Save and the read-only note), with its two string builders turned into node builders in the same slice (Pattern 7): `treeHtml` into `treeEl` (the block tree) and `drawOrderHtml` into `drawOrderEl` (the draw-order table, the degenerate and duplicate warning, Optimize); the old builders deleted (no other caller); `editor/meshview_dom.test.js` gains 12 golden files `mvp_*` (one version, editable, Optimize queued, read-only and incomplete, no tree, nothing to gain, no draw order, two versions as one, side by side and overlaid, hostile), recorded on the string code and unchanged by the conversion; wiring: the tree selects, the layout, view and alpha buttons, a light slider, the collision switch, Optimize, Save, a version link; the ten hostile strings in every label, path, block type, name, note, shape and skip reason. Not escaped in the old code: a block's index and its vertex, triangle and unused-vertex counts in a draw-order row's `title` (numbers from the engine, not reachable from a mod); the nodes hold them whole, tested on the nodes only. `41_wg_meshview.js` keeps one literal-only assignment (the panel's shell) | 1 | 19 |
| 54 | 2026-12-07 | The Dialogue window's own lists (`50_wg_editor_dialogue.js`), tests first: the error line when the topics cannot be read, the kind tabs, the topics list with its "N more" row (`moreEl`), a topic's responses (the Topic and the Journal shapes: the quest header, the Index or Who column, orphan, deleted and new marks, the 90-character cut, the add buttons, the copy row) and the error line of a topic that cannot be read; `editor/dialogue_dom.test.js` (14 golden files `dlg_*`, recorded on the string code and unchanged by the conversion; wiring: a tab, Add at top, Add after, Copy, a double click, the drag hint; the ten hostile strings in every topic id, kind, speaker, text, plugin, winner, quest and error). The test builds on answers the sweep taints and does not throw under it. `moreHtml` has no page caller left (`more_dom.test.js` still compares it with `moreEl`); the file keeps three literal-only assignments | 5 | 14 |
| 55 | 2026-12-07 | Phase 4, tests only: the ten places in Robin's `11_events.js` and `18_cellpreview.js` that write the language's words into markup, reached and recorded on the string code with the real `T()` (`05_text.js`) and the built-in English wording. `editor/events_dom.test.js` (11 golden files `evt_*`: the load-order report with the order line, one plugin, none found, missing plugins (two, twelve, one), hostile; `start`'s no-engine note, with `vp.noengine_body`'s `&rsquo;` as the character it parses to; `boot`'s no-WebGL note, plain and hostile) and `editor/cellpreview_dom.test.js` (14 golden files `cpv_*`: the door tip (interior, exterior, hostile), the no-ground-textures hint, `drawCellStats` (plain, full with water and every optional row, no water, Real cell with the history arrows, the star and the moths row, hostile), the no-cell-chosen card, the mode hint both ways, the cell picker's dialog); the ten hostile strings in every plugin name, order source, error, cell name, door target and water source. `11_events.js` ends by calling `start()`: the test cuts that line. Nothing in the pages changes | 0 | 14 |
| 56 | 2026-12-07 | Phase 4, the conversion (D4: one patch with 55): the 10 places in Robin's `11_events.js` (4: the no-WebGL note, the load-order line, the missing-plugins box, the no-engine note) and `18_cellpreview.js` (6: the door tip, the no-ground-textures hint, `drawCellStats`'s card, no-cell card and the cell picker's dialog, the mode hint as `textContent`) are `wgEl`/`wgSet` calls. New `Tnode(key, vars)` in `05_text.js`: a Node variable (`{source}`, `{cell}`, a bold element) goes where its name stands, every other variable and a pack's words are text (a NUL in a string is dropped). Built-in wording fixed: `report.missing_plugins` and `report.order_none` hold the bold opening only, new keys `report.missing_plugins_tail` and `report.order_none_rest` the rest; `vp.noengine_body` has a real apostrophe, not `&rsquo;`. `moreHtml` deleted (`more_dom.test.js` checks `moreEl` directly). `editor/tnode_dom.test.js` is new. The 25 golden files of slice 55 are unchanged. `04_tx_markup.js` needed no change (it reads the markup only). Robin-origin parts touched: `05_text.js`, `11_events.js`, `18_cellpreview.js`. The catalogue copies (`viewcore/data/catalog.json`, `lang.en.toml`, Gardenfell's) are not changed here | 10 | 0 |

## After the plan: the Help page's Markdown (not part of the DOM API work)

Slice 44 turned on the four GitHub extensions the documents use (strikethrough, tables, task lists, autolinks) and
slice 45 the rest that are wanted. The extensions were measured on 2026-12-04 against the 40 Markdown files in the
repository (none changes any of the three Help documents) and again against plain text that uses each one's
characters. What `options()` in `docs.rs` has, and why:

- **On** (Static, 2026-12-05: "add these"): alerts, footnotes and inline footnotes, definition lists, highlight,
  subscript, superscript, math written in backticks, wiki links, multi-line quotes, front matter, CJK-friendly
  emphasis. Each has a kind in `docs.rs`, in the JSON and in the builder in `62_wg_help.js`, with a golden file.
  Hazards that stay: `^` and `~` pair up (a caret or tilde in plain text is written `\^`, `\~`), `==>` between
  two `==` marks, a line that starts with a colon under a plain line is a definition.
- **Off, because it takes from text that is only text** (measured): `insert` (`**+ New**` lost its bold), `math_dollars`
  (`$PATH, ($a)` and `*$x*` became maths: maths is written in backticks instead), `underline` (`__x__` is strong in
  CommonMark), `greentext` (7 of the 40 files change), `spoiler` (3), Phoenix HEEx (3).
- **Off, as not wanted**: subtext, emoji shortcodes (adds the `emojis` crate), grid tables (adds `unicode-width`),
  header-id prefixes (the ids are made in `docs.rs`, as they always were), block directives, the Obsidian ones, and
  every `attributes` extension (`{...}` would put classes and ids on elements from a document).
- **Not there to turn on**: nothing typesets maths (the page has no renderer); `math` is shown as its source in a
  monospace span. A renderer would be its own decision.
