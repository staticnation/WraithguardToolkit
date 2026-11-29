/* Strings a mod, a plugin, a cell or a language pack could hold, for a test of a view: whatever
   puts one on the page has to show it as text, whole, and make nothing of it.

   Every one carries `data-hostile` where it would make an element, so a test can see whether it did.
   DOM-API-PLAN.md ("The loop", step 3) has each slice's test run its fixtures with these in the
   names and ids and lines a view shows.

     HOSTILE                    the strings: {id, text}
     problems(container)        what in a container the strings made that they must not: an element
                                with data-hostile, any on* attribute, a script/iframe/object/embed,
                                a script URL in href/src/action. [] when none.
     shownAll(container, text)  true when the text is there as text (whitespace aside: a newline may
                                have become a <br>), so a test that finds no problem is not just
                                looking at an empty view.
     inert(t, label, container, texts)  the two together: t.ok for no problem, and for each of `texts`
                                being shown. */
'use strict';

const HOSTILE = [
  { id: 'tag', text: '<b data-hostile="1">x</b>' },
  { id: 'img', text: '<img src=x onerror="1" data-hostile="1">' },
  { id: 'dq', text: '" data-hostile="1" x="' },
  { id: 'sq', text: "' data-hostile='1' x='" },
  { id: 'close', text: '</td></tr></table></div><td data-hostile="1">' },
  { id: 'script', text: '<script data-hostile="1">1</script>' },
  { id: 'entity', text: '&lt;b data-hostile=&quot;1&quot;&gt;x&lt;/b&gt;' },
  { id: 'amp', text: 'a&b&amp;c&#60;' },
  { id: 'url', text: 'javascript:void(0)//' },
  { id: 'lines', text: 'line one\nline two' },
];

function problems(container) {
  const out = [];
  const all = [...container.querySelectorAll('*')];
  for (const e of all) {
    const name = e.localName;
    if (e.hasAttribute('data-hostile')) out.push('<' + name + '> made from a string (data-hostile)');
    for (const a of e.attributes) if (/^on/i.test(a.name)) out.push('<' + name + '> has ' + a.name);
    if (/^(script|iframe|object|embed)$/.test(name)) out.push('a <' + name + '> appeared');
    for (const a of ['href', 'src', 'action', 'formaction', 'xlink:href']) {
      const v = e.getAttribute(a);
      if (v != null && /^(javascript:|data:text\/html)/i.test(v.replace(/[\u0000-\u0020]/g, ''))) out.push('<' + name + '> ' + a + ' is a script URL');
    }
  }
  return out;
}

const squash = (s) => String(s).replace(/\s+/g, '');
const shownAll = (container, text) => squash(container.textContent).includes(squash(text));

function inert(t, label, container, texts = []) {
  const p = problems(container);
  t.ok(p.length === 0, label + ': ' + p.slice(0, 3).join('; '));
  for (const x of texts) t.ok(shownAll(container, x), label + ': not shown as text: ' + JSON.stringify(x));
}

module.exports = { HOSTILE, problems, shownAll, inert };
