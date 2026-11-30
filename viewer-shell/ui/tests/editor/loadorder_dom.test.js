/* The Load order page's markup (src/59_wg_loadorder.js): the built panel, the plugin and data
   rows, the empty and error lines, the rule ages, the warning chips, rows and full text, kept as
   golden files made on the string-built code (DOM API, DOM-API-PLAN.md); and every name, folder
   and warning the engine sends shown as text whatever it holds. */
'use strict';
const { page } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L2 = { layout: true };

module.exports = async (t) => {
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const MODS = ['src/13_mo2.js', 'src/59_wg_loadorder.js'];
  const sortedFor = (kind, extra) => Object.assign({
    kind, was: ['Morrowind.esm', 'A.esp', 'B.esp'], order: ['Morrowind.esm', 'B.esp', 'A.esp'],
    moved: [{ name: 'B.esp', from: 3, to: 2 }, { name: 'A.esp', from: 2, to: 3 }],
    conflicts: [['A.esp', 'B.esp']], notes: ['a note'],
    data: kind === 'openmw' ? ['/g/base', '/g/b', '/g/a'] : [], dataMoved: kind === 'openmw' ? [{ name: '/g/b', from: 3, to: 2 }] : [],
  }, extra || {});
  const mk = (sorted, over) => {
    const p = page({
      modules: MODS,
      engine: (c, a) => {
        if (over && over[c]) return over[c](a);
        if (c === 'loadorder_plain_sort') return typeof sorted === 'function' ? sorted(a) : sorted;
        if (c === 'loadorder_rule_ages') return [];
        if (c === 'setup_runs') return { kind: 'openmw', openmw: true, cfg: null };
        return {};
      },
    });
    p.w.Element.prototype.scrollIntoView = function () { };
    p.L = p.w.WgLoadOrder; p.L.build();
    p.$ = (s) => p.d.querySelector(s);
    p.set = (id, v) => { p.$(id).value = v; p.$('#wgLO').dispatchEvent(new p.w.Event('input')); };
    return p;
  };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const sig = (p, sel) => G.sigOf(p.$(sel), L2);

  // The built panel, as it comes.
  {
    const p = mk(sortedFor('openmw'));
    golden('loadorder_built', G.sigOf(p.$('#wgLO'), L2));
    t.ok(p.$('#wgLO h3') && p.$('#loSort') && p.$('#lo_cfg') && p.$('#lo_rules').tagName === 'TEXTAREA', 'the panel is built');
  }

  // An openmw.cfg with Plain mlox: rows on and off, moved, conflicts, notes, data folders.
  {
    const p = mk(sortedFor('openmw'));
    p.set('#lo_cfg', 'C:/Users/me/Documents/My Games/OpenMW/openmw.cfg');
    p.$('#lo_plainMlox').checked = true; p.$('#wgLO').dispatchEvent(new p.w.Event('change'));
    await p.L.sort();
    golden('loadorder_content_on', sig(p, '#loContent'));
    golden('loadorder_data_openmw', sig(p, '#loData'));
    golden('loadorder_warn_plain', sig(p, '#loWarn')); golden('loadorder_chips_plain', sig(p, '#loChips'));
    t.ok(p.$('#loContent').querySelectorAll('input:checked').length === 3, 'every plugin ticked');
    // a row off, a row picked, a data folder new
    p.L.content[1].on = false; p.L.content[2].sel = true; p.L.data[0].isNew = true; p.L.data[1].on = false; p.L.content[0].mine = true; p.L.content[1].bad = true;
    p.L.drawOrders();
    golden('loadorder_content_mixed', sig(p, '#loContent'));
    golden('loadorder_data_mixed', sig(p, '#loData'));
    const li = p.$('#loContent li:nth-child(2)'), box = li.firstChild;
    t.ok(box.tagName === 'INPUT' && box.checked === false && !box.hasAttribute('checked') && li.className.includes('off'), 'a ticked-off row: no checked attribute');
    t.ok([...p.$('#loContent').querySelectorAll('li')].every((l, i) => l.firstChild.hasAttribute('checked') === p.L.content[i].on && l.firstChild.checked === p.L.content[i].on), 'the checked attribute and property both follow the row');
    // the box still works, and the row is its own li
    box.checked = true; box.onchange({ target: box });
    t.ok(p.L.content[1].on === true && p.$('#loContent li:nth-child(2) input').checked, 'ticking a box puts the plugin back on');
    // the warnings by chip, full text
    p.L.filter = 'rule_conflict'; p.L.drawWarnings();
    golden('loadorder_warn_filtered', sig(p, '#loWarn')); golden('loadorder_chips_filtered', sig(p, '#loChips'));
    p.$('#loChips .chip:nth-child(1)').onclick();
    t.ok(p.L.filter === 'all', 'a chip picks its kind');
    p.$('#loText').checked = true; p.$('#loText').onchange({ target: p.$('#loText') });
    golden('loadorder_warn_text', sig(p, '#loWarn'));
    p.$('#loText').checked = false; p.$('#loText').onchange({ target: p.$('#loText') });
    p.$('#loWarn a').onclick();
    t.ok(p.$('#loContent li.hit, #loData li.hit'), 'a warning link finds its plugin');
  }

  // The empty data line for an MO2 profile, and a Morrowind.ini install; the empty warnings both ways.
  for (const [name, cfg, kind] of [['mo2', 'mo2:C:/MO2|Main', 'mo2'], ['vanilla', 'C:/Games/Morrowind/Morrowind.ini', 'vanilla']]) {
    const p = mk(sortedFor(kind, { conflicts: [], notes: [], moved: [] }));
    p.set('#lo_cfg', cfg);
    await p.L.sort(); await tick();
    golden('loadorder_data_' + name, sig(p, '#loData'));
    golden('loadorder_content_' + name, sig(p, '#loContent'));
    golden('loadorder_warn_none_' + name, sig(p, '#loWarn'));   // a report, no warning: "No warnings."
    golden('loadorder_chips_none_' + name, sig(p, '#loChips'));
  }
  {
    const p = mk(sortedFor('mo2'));
    p.L.report = []; p.L.drawWarnings();
    golden('loadorder_warn_empty', sig(p, '#loWarn'));   // no report at all: "-"
  }

  // Several warning kinds, with and without names, one of an unknown kind.
  {
    const p = mk(sortedFor('mo2'));
    p.L.report = [
      { kind: 'section', text: 'Sorted' }, { kind: 'subsection', text: 'Sub' },
      { kind: 'line', text: '\n\nLine with leading newlines', warning: 'master', names: ['A.esp', 'B.esp'] },
      { kind: 'line', text: 'Two\nlines', warning: 'drift', names: [] },
      { kind: 'line', text: 'Rule text', warning: 'rule', names: ['C.esp'] },
      { kind: 'line', text: 'Another rule', warning: 'rule' },
      { kind: 'line', text: 'Unknown kind', warning: 'mystery_kind' },
      { kind: 'log', text: 'a log line' }, { kind: 'scans', text: 'scans' }, { kind: 'line', text: 'plain line' },
    ];
    p.L.filter = 'all'; p.L.drawWarnings();
    golden('loadorder_warn_kinds', sig(p, '#loWarn')); golden('loadorder_chips_kinds', sig(p, '#loChips'));
    p.L.filter = 'rule'; p.L.drawWarnings();
    golden('loadorder_chips_kinds_rule', sig(p, '#loChips'));
    p.L.filter = 'mystery_kind'; p.L.drawWarnings();
    golden('loadorder_warn_mystery', sig(p, '#loWarn'));
    p.L.filter = 'all'; p.L.showText = true; p.L.drawWarnings();
    golden('loadorder_log_pre', sig(p, '#loWarn'));
    t.ok(p.$('#loWarn pre') && !/a log line|scans/.test(p.$('#loWarn pre').textContent), 'the full text without log, scans and preview lines');
  }

  // The rule ages box.
  {
    const p = mk(sortedFor('mo2'), { loadorder_rule_ages: () => [['mlox_base.txt', 3], ['mine.txt', 1], ['gone.txt', null]] });
    p.$('#lo_rules').value = 'mlox_base.txt\nmine.txt\ngone.txt';
    await p.L.ages();
    golden('loadorder_ages', sig(p, '#loAges'));
  }

  // The error lines: the engine throws on a plain sort; the engine throws and refuses on the MOMW sort.
  {
    const p = mk(null, { loadorder_plain_sort: () => { throw new Error('plain broke <i>'); } });
    p.set('#lo_cfg', 'mo2:C:/MO2|Main');
    await p.L.sort();
    golden('loadorder_err_plain', sig(p, '#loContent'));
    t.ok(!p.$('#loSort').disabled, 'Sort comes back on after an error');
  }
  {
    const p = mk(null, { loadorder_compute: () => { throw new Error('compute broke & so'); } });
    p.w.eval('unpackTables=x=>x;');
    p.w.eval("Engine.bytes=async (c,a)=>{ if(window.__loBytes) return window.__loBytes(c,a); throw new Error('compute broke & so'); };");
    p.set('#lo_cfg', 'C:/Docs/openmw.cfg');
    await p.L.sort();
    golden('loadorder_err_momw', sig(p, '#loContent'));
    p.w.eval("window.__loBytes=async ()=>({head:[[1,'Refused: the \"list\" <is> missing',0,0]], report:[['line','why',1,'drift']]});");
    await p.L.sort();
    golden('loadorder_err_refused', sig(p, '#loContent'));
    golden('loadorder_warn_refused', sig(p, '#loWarn'));
  }

  // Whatever a name holds is text: the ten strings as plugin names, folders, warning text and kinds.
  for (const h of H.HOSTILE) {
    const plugin = 'Mod ' + h.text + '.esp', folder = '/g/' + h.text;
    const p = mk(sortedFor('openmw', {
      was: ['Morrowind.esm', plugin], order: ['Morrowind.esm', plugin], moved: [{ name: plugin, from: 3, to: 2 }],
      conflicts: [[plugin, 'B ' + h.text + '.esp']], notes: ['a note: ' + h.text], data: [folder, '/g/base'], dataMoved: [{ name: folder, from: 2, to: 1 }],
    }), { loadorder_rule_ages: () => [[h.text, 2]] });
    p.set('#lo_cfg', 'C:/Users/me/Documents/My Games/OpenMW/openmw.cfg');
    p.$('#lo_plainMlox').checked = true; p.$('#wgLO').dispatchEvent(new p.w.Event('change'));
    p.$('#lo_rules').value = 'x.txt';
    await p.L.ages();
    await p.L.sort();
    H.inert(t, 'plain sort, ' + h.id, p.$('#wgLO'), [plugin, folder, h.text]);
    p.L.showText = true; p.L.drawWarnings();
    H.inert(t, 'full text, ' + h.id, p.$('#loWarn'), [plugin]);
    p.L.showText = false;
    // a warning's text, and its names (a link each)
    p.L.report = [{ kind: 'line', text: 'About ' + h.text, warning: 'rule', names: [h.text] }];
    p.L.filter = 'all'; p.L.drawWarnings();
    H.inert(t, 'warning row, ' + h.id, p.$('#loWarn'), ['About ' + h.text, h.text]);
    if (h.id === 'lines') golden('loadorder_hostile_row', sig(p, '#loWarn'));
    // an unknown kind is shown as it is: text in the chip (the kind's own text, the label)
    p.L.report = [{ kind: 'line', text: 'x', warning: 'k' + h.text.replace(/[^\w]/g, ''), names: [] }];
    p.L.filter = 'all'; p.L.drawWarnings();
    H.inert(t, 'warning kind (word chars), ' + h.id, p.$('#wgLO'));
    // The kind itself, whatever it holds: a value on its chip, and the chip filters to it (the
    // string-built chip read it as markup: a quote ended the attribute, an entity came back decoded).
    p.L.report = [{ kind: 'line', text: 'odd kind', warning: h.text, names: [] }, { kind: 'line', text: 'a rule', warning: 'rule', names: [] }];
    p.L.filter = 'all'; p.L.drawWarnings();
    H.inert(t, 'warning kind, ' + h.id, p.$('#wgLO'), [h.text]);
    const chip = [...p.$('#loChips').querySelectorAll('.chip')].find((c) => c.dataset.k === h.text);
    t.ok(!!chip, 'the chip holds the kind whole: ' + h.id);
    if (chip) { chip.onclick(); t.ok(p.L.filter === h.text && p.$('#loWarn').textContent.includes('odd kind') && !p.$('#loWarn').textContent.includes('a rule'), 'and filters to it: ' + h.id); }
    // the engine's own error line
    const e = mk(null, { loadorder_plain_sort: () => { throw new Error(h.text); } });
    e.set('#lo_cfg', 'mo2:C:/MO2|Main');
    await e.L.sort();
    H.inert(t, 'error line, ' + h.id, e.$('#loContent'), [h.text]);
  }
  {
    const all = H.HOSTILE.map((h) => h.text);
    const p = mk(sortedFor('openmw', { order: ['Morrowind.esm'].concat(all.map((x) => x + '.esp')), data: all.map((x) => '/' + x) }));
    p.set('#lo_cfg', 'C:/Users/me/Documents/My Games/OpenMW/openmw.cfg');
    p.$('#lo_plainMlox').checked = true; p.$('#wgLO').dispatchEvent(new p.w.Event('change'));
    await p.L.sort();
    golden('loadorder_hostile_rows', sig(p, '#loContent')); golden('loadorder_hostile_data', sig(p, '#loData'));
    p.L.report = all.map((x) => ({ kind: 'line', text: x, warning: 'rule', names: [x] })).concat([{ kind: 'line', text: 'y', warning: 'drift', names: [] }]);
    p.L.filter = 'all'; p.L.drawWarnings();
    golden('loadorder_hostile_warns', sig(p, '#loWarn')); golden('loadorder_hostile_chips', sig(p, '#loChips'));
    p.L.showText = true; p.L.drawWarnings();
    golden('loadorder_hostile_pre', sig(p, '#loWarn'));
  }
};
