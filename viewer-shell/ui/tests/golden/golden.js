/* Golden DOM: the shape of what a view put on the page, kept in a file, so a change to how the view
   is built (innerHTML string -> createElement) is proved to leave what it builds the same.

   See DOM-API-PLAN.md ("The loop"). In short, for a slice:

     1. On the OLD code, a test renders the view with fixtures and calls
          G.check('name', G.sigOf(container))      with WG_GOLDEN_UPDATE=1  -> golden/name.json
        (run it without the variable and it must pass: the fixture is the old code's).
     2. The code is changed. The same test, the fixture untouched, must still pass.

   The shape is the DOM, not its text: the same tree built another way is the same shape, and
   what matters to the page is kept. Compared and recorded:
     - tags (and the namespace of an SVG element), text (adjacent text nodes are one; a text node of
       only whitespace counts: it is the space between two inline buttons),
     - attributes by name, `class` as a sorted set of tokens, `style` as the browser reads it
       (its declarations in the order given: a shorthand and a longhand can depend on it),
     - for form controls, the properties and not the attributes: value, checked, selected
       (`<option selected>` and `option.selected = true` are the same option),
     - a textarea by its value, not its child text.
   Comments are dropped. Event handlers are not part of a DOM and are not seen: a slice that moves
   one has its own test for it (a click on the element, and what is sent).

   Strict is the default: whitespace is kept exactly. Templates are usually written indented over
   several lines, so the whitespace between two blocks in the old string is not in a DOM built by
   calls and the strict shapes differ for no reason a person can see. `{ layout: true }` reads
   whitespace the way the page lays it out: a run is one space; a space at the start or end of a
   block, or beside a block, is dropped; the space between two inline things (two buttons, a word
   and a <b>) stays, since that one is drawn; <pre> is untouched. It is an approximation of CSS, on
   purpose a little stricter than it: whatever it says differs, differs or may. Use the same option
   to write the fixture and to check it.

     sig(node[, o])          a node as a plain value
     sigOf(container[, o])   what a container holds: the list of its children's shapes
     diff(a, b)              null when the same, else a line saying where they differ first
     check(name, shape[, o]) compare with golden/<name>.json (o.dir to keep them elsewhere);
                             WG_GOLDEN_UPDATE=1 writes it. Returns null, or what is wrong. */
'use strict';
const fs = require('fs');
const path = require('path');

const XHTML = 'http://www.w3.org/1999/xhtml';
const FORM_PROPS = { INPUT: ['value', 'checked'], TEXTAREA: ['value'], SELECT: ['value'], OPTION: ['value', 'selected'] };
const BY_PROP = new Set(['value', 'checked', 'selected']);
const BLOCK = new Set(['address', 'article', 'aside', 'blockquote', 'body', 'caption', 'col', 'colgroup', 'dd', 'details', 'dialog', 'div', 'dl', 'dt',
  'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'legend', 'li', 'main', 'nav', 'ol',
  'optgroup', 'option', 'p', 'pre', 'section', 'select', 'summary', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul', 'textarea',
  'script', 'style', 'template']);
const isBlock = (x) => x !== null && typeof x === 'object' && BLOCK.has(x.t);

function kids(node, o = {}) {
  let out = [];
  for (const n of node.childNodes) {
    if (n.nodeType === 3) {
      if (typeof out[out.length - 1] === 'string') out[out.length - 1] += n.data; else out.push(String(n.data));
    } else if (n.nodeType === 1) {
      out.push(sig(n, o));
    }
  }
  if (o.layout && node.localName !== 'pre') {
    const edge = BLOCK.has(node.localName);
    out = out.map((x) => (typeof x === 'string' ? x.replace(/[ \t\r\n\f]+/g, ' ') : x));
    out = out.map((x, i) => {
      if (typeof x !== 'string') return x;
      if (i === 0 ? edge : isBlock(out[i - 1])) x = x.replace(/^ /, '');
      if (i === out.length - 1 ? edge : isBlock(out[i + 1])) x = x.replace(/ $/, '');
      return x;
    });
    out = out.filter((x) => x !== '');
    const merged = [];
    for (const x of out) { if (typeof x === 'string' && typeof merged[merged.length - 1] === 'string') merged[merged.length - 1] += x; else merged.push(x); }
    out = merged;
  }
  return out.filter((x) => x !== '');
}

function sig(node, opts = {}) {
  if (node.nodeType === 3) return String(node.data);
  const o2 = opts;
  const o = { t: node.localName };
  if (node.namespaceURI && node.namespaceURI !== XHTML) o.ns = node.namespaceURI;
  const a = {};
  const props = FORM_PROPS[node.tagName];
  for (const at of node.attributes) {
    if (props && BY_PROP.has(at.name)) continue;
    let v = at.value;
    if (at.name === 'class') v = [...new Set(v.split(/\s+/).filter(Boolean))].sort().join(' ');
    else if (at.name === 'style' && node.style) v = node.style.cssText;
    a[at.name] = v;
  }
  if (Object.keys(a).length) o.a = Object.fromEntries(Object.keys(a).sort().map((k) => [k, a[k]]));
  if (props) o.p = Object.fromEntries(props.map((k) => [k, node[k]]));
  if (node.tagName !== 'TEXTAREA') {
    const c = kids(node, o2);
    if (c.length) o.c = c;
  }
  return o;
}

function sigOf(container, o = {}) {
  return container.tagName === 'TEXTAREA' ? [] : kids(container, o);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function diff(a, b, at = '') {
  if (same(a, b)) return null;
  if (typeof a === 'string' || typeof b === 'string') return (at || 'root') + ': text ' + JSON.stringify(a) + ' became ' + JSON.stringify(b);
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return (at || 'root') + ': a list and a node';
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (i >= a.length) return at + '[' + i + ']: an extra child ' + JSON.stringify(b[i]).slice(0, 100);
      if (i >= b.length) return at + '[' + i + ']: a missing child ' + JSON.stringify(a[i]).slice(0, 100);
      const d = diff(a[i], b[i], at + '[' + i + ']');
      if (d) return d;
    }
  }
  const here = at + '<' + a.t + '>';
  if (a.t !== b.t || a.ns !== b.ns) return at + ': <' + a.t + '> became <' + b.t + '>';
  if (!same(a.a, b.a)) return here + ' attributes ' + JSON.stringify(a.a || {}) + ' became ' + JSON.stringify(b.a || {});
  if (!same(a.p, b.p)) return here + ' properties ' + JSON.stringify(a.p) + ' became ' + JSON.stringify(b.p);
  return diff(a.c || [], b.c || [], here);
}

function check(name, shape, o = {}) {
  const file = path.join(o.dir || __dirname, name + '.json');
  const now = JSON.parse(JSON.stringify(shape));
  if (process.env.WG_GOLDEN_UPDATE) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(now, null, 1) + '\n');
    return null;
  }
  if (!fs.existsSync(file)) return 'golden/' + name + '.json is missing: on the OLD code, run with WG_GOLDEN_UPDATE=1 to make it';
  const d = diff(JSON.parse(fs.readFileSync(file, 'utf8')), now);
  return d ? 'golden/' + name + ': ' + d : null;
}

module.exports = { sig, sigOf, diff, check };
