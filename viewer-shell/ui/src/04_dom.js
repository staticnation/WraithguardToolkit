/* =====================================================================================
   Wraithguard: DOM helpers - markup built with calls, so text from a mod, a plugin or a
   language pack stays text (viewer-shell/DOM-API-PLAN.md). Nothing here reads a string as
   HTML: a string child is a text node, a string attribute is an attribute value, and the
   few ways a string could become code (on* handlers, innerHTML/outerHTML/srcdoc, a script URL
   in href/src/action) throw.
   Copyright (c) 2026 StaticNation.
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
