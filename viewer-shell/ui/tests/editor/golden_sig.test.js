/* golden/golden.js: the shape of a DOM, the way DOM-API-PLAN.md's slices compare a view before and
   after its markup is built another way. Same tree built differently must be the same shape;
   what the page can see differently must not be. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { page } = require('./harness');
const G = require('../golden/golden');

module.exports = async (t) => {
  const { d, w } = page({});
  const box = () => { const e = d.createElement('div'); d.body.appendChild(e); return e; };
  const html = (s) => { const e = box(); e.innerHTML = s; return G.sigOf(e); };
  const same = (label, a, b) => { const x = G.diff(a, b); t.ok(x === null, label + ': ' + x); };
  const differs = (label, a, b) => t.ok(G.diff(a, b) !== null, label + ' went unseen');

  // The same tree, built a string and a DOM way: one shape.
  const viaDom = box();
  const row = d.createElement('div'); row.className = 'it b'; row.setAttribute('data-i', '3'); row.style.cssText = 'color: red; margin: 0';
  const k = d.createElement('span'); k.className = 'k'; k.textContent = 'a<b>&"\'';
  row.append(k, ' ', 'tail');
  viaDom.appendChild(row);
  same('string and DOM', html(`<div data-i="3" class="b  it" style="color:red;margin:0"><span class="k">a&lt;b&gt;&amp;"'</span> tail</div>`), G.sigOf(viaDom));
  // Entities and quotes in text are the same text however they were written.
  same('entities', html('<i>&lt;&amp;&gt; &quot; &#39;</i>'), html('<i>&#60;&#38;&#62; " \'</i>'));
  // Text nodes split differently are one text.
  const split = box(); split.append('he', 'llo'); same('split text', G.sigOf(split), html('hello'));
  // A comment is nothing.
  same('comment', html('<p>a<!-- x -->b</p>'), html('<p>ab</p>'));

  // What differs must show.
  differs('text', html('<b>a</b>'), html('<b>b</b>'));
  differs('a tag', html('<b>a</b>'), html('<i>a</i>'));
  differs('an attribute', html('<b id="x">a</b>'), html('<b id="y">a</b>'));
  differs('a missing attribute', html('<b id="x">a</b>'), html('<b>a</b>'));
  differs('a class', html('<b class="a">a</b>'), html('<b class="a c">a</b>'));
  differs('child order', html('<b>1</b><i>2</i>'), html('<i>2</i><b>1</b>'));
  differs('an extra child', html('<b>1</b>'), html('<b>1</b><b>1</b>'));
  // The space between two inline buttons is something you see.
  differs('whitespace between elements', html('<button>a</button> <button>b</button>'), html('<button>a</button><button>b</button>'));
  differs('style declarations in another order (a shorthand and a longhand can depend on it)', html('<b style="margin:0;color:red">a</b>'), html('<b style="color:red;margin:0">a</b>'));
  differs('a title', html('<b title="x">a</b>'), html('<b>a</b>'));

  // Layout reading: the indentation of a template is not in a DOM built by calls; the space
  // between two inline things is, and stays.
  const L = { layout: true };
  const lay = (s) => { const e = box(); e.innerHTML = s; return G.sigOf(e, L); };
  const calls = box(); { const a = d.createElement('div'); a.className = 'x'; a.append('one'); const b = d.createElement('div'); b.append('two'); calls.append(a, b); }
  same('indented template, layout reading', lay('\n    <div class="x">\n      one\n    </div>\n    <div>two</div>\n  '), G.sigOf(calls, L));
  differs('the same, read strictly', html('\n    <div class="x">\n      one\n    </div>\n    <div>two</div>\n  '), G.sigOf(calls));
  same('a run of spaces', lay('<p>a   b</p>'), lay('<p>a b</p>'));
  same('a space between inline things is one space', lay('<button>a</button>   <button>b</button>'), lay('<button>a</button> <button>b</button>'));
  differs('no space between inline things', lay('<button>a</button> <button>b</button>'), lay('<button>a</button><button>b</button>'));
  differs('a word and a bold, spaced and not', lay('<p>a <b>b</b></p>'), lay('<p>a<b>b</b></p>'));
  same('a space inside a block, at its ends', lay('<p> a </p>'), lay('<p>a</p>'));
  differs('text that differs, layout reading', lay('<p>a b</p>'), lay('<p>a c</p>'));
  differs('<pre> keeps its whitespace', lay('<pre>a  b</pre>'), lay('<pre>a b</pre>'));

  // Form controls by property: <option selected> is option.selected = true.
  const sel1 = box(); sel1.innerHTML = '<select><option value="a">A</option><option value="b" selected>B</option></select>';
  const sel2 = box(); sel2.innerHTML = '<select><option value="a">A</option><option value="b">B</option></select>';
  sel2.querySelectorAll('option')[1].selected = true;
  same('selected option', G.sigOf(sel1), G.sigOf(sel2));
  sel2.querySelectorAll('option')[0].selected = true;
  differs('which option is selected', G.sigOf(sel1), G.sigOf(sel2));
  const in1 = box(); in1.innerHTML = '<input type="checkbox" checked>';
  const in2 = box(); in2.innerHTML = '<input type="checkbox">'; in2.firstChild.checked = true;
  same('checked', G.sigOf(in1), G.sigOf(in2));
  in2.firstChild.checked = false; differs('unchecked', G.sigOf(in1), G.sigOf(in2));
  const ta1 = box(); ta1.innerHTML = '<textarea>hi</textarea>';
  const ta2 = box(); ta2.innerHTML = '<textarea></textarea>'; ta2.firstChild.value = 'hi';
  same('textarea', G.sigOf(ta1), G.sigOf(ta2));
  const iv1 = box(); iv1.innerHTML = '<input value="x">';
  const iv2 = box(); iv2.innerHTML = '<input>'; iv2.firstChild.value = 'x';
  same('input value', G.sigOf(iv1), G.sigOf(iv2));

  // SVG keeps its namespace.
  const svg1 = box(); svg1.innerHTML = '<svg viewBox="0 0 2 2"><path d="M0 0"/></svg>';
  const svg2 = box(); const s = d.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 2 2');
  const p = d.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M0 0'); s.appendChild(p); svg2.appendChild(s);
  same('svg', G.sigOf(svg1), G.sigOf(svg2));
  const html1 = box(); html1.innerHTML = '<svg></svg>'; const html2 = box(); html2.appendChild(d.createElement('svg'));
  differs('svg made in the HTML namespace', G.sigOf(html1), G.sigOf(html2));

  // The fixture file: made on old code, compared after.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wg-golden-'));
  try {
    const shape = html('<ul><li class="x">one</li><li>two</li></ul>');
    t.ok(/is missing/.test(G.check('t1', shape, { dir }) || ''), 'a missing fixture is said');
    process.env.WG_GOLDEN_UPDATE = '1';
    t.ok(G.check('t1', shape, { dir }) === null, 'written');
    delete process.env.WG_GOLDEN_UPDATE;
    t.ok(G.check('t1', shape, { dir }) === null, 'and read back the same');
    const bad = G.check('t1', html('<ul><li class="x">one</li><li>2</li></ul>'), { dir });
    t.ok(bad && /two/.test(bad) && /ul/.test(bad), 'a difference says where: ' + bad);
  } finally {
    delete process.env.WG_GOLDEN_UPDATE;
    fs.rmSync(dir, { recursive: true, force: true });
  }
  void w;
};
