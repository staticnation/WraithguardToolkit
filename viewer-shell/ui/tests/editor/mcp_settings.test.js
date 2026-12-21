/* The MCP bridge's settings (src/94_wg_mcp.js `settings`; 19_settings.js `applyKeys`, `setByKey`; PLAN
   merge-back step 7): the settings read with what can be changed, a plan that checks a value against
   the control and changes nothing, and an apply that sets the control as a click does (its listener
   hears it, the page saves). Each request is answered through `mcp_gui_answer`. */
'use strict';
const { page, EDITOR, source } = require('./harness');

module.exports = async (t) => {
  const answers = [];
  const p = page({
    modules: EDITOR,
    html: '<input type="range" id="p_hour" min="0" max="24" value="12"><input type="checkbox" id="p_ssao"><select id="p_lights"><option>night</option><option>day</option></select>' +
      '<input type="text" id="su_cfg"><input type="text" id="su_listName"><input type="text" id="su_exclude"><textarea id="su_groundcover"></textarea><textarea id="su_rules"></textarea>',
    engine: (c, a) => { if (c === 'mcp_gui_answer') { answers.push(a); return {}; } return {}; },
    answer: () => ({}),
  });
  const { w, d } = p;
  w.eval(source('src/19_settings.js').replace(/^const PrevSettings=/m, 'var PrevSettings='));
  const P = w.PrevSettings;
  // The real key list and setter, over three real controls; native() stands in (it reads the whole page).
  const heard = [];
  for (const id of ['p_hour', 'p_ssao', 'p_lights']) d.getElementById(id).addEventListener(id === 'p_ssao' ? 'change' : 'input', () => heard.push(id));
  P.applyKeys = ((real) => () => real.call(P).filter((a) => ['hour', 'ssao', 'lights'].includes(a[0])))(P.applyKeys);
  const profile = { language: '', theme: '' };
  P.native = () => ({ language: profile.language, theme: profile.theme, viewport: [
    { key: 'hour', value: +d.getElementById('p_hour').value }, { key: 'ssao', value: d.getElementById('p_ssao').checked },
    { key: 'lights', value: d.getElementById('p_lights').value }, { key: 'panel_left', value: 300 }] });
  let flushed = 0; P.flush = async () => { flushed++; };
  w.Profiles = { activeName: () => 'Wraithguard' };
  // The Settings window's pickers and the Setup page, as they answer: the pack and theme chosen go into the profile,
  // and the Setup page's own save is what writes its fields.
  const chosen = [], saved = [];
  w.Lang = { known: { packs: [{ code: 'nb', name: 'Norsk' }, { code: 'xx', name: 'Broken', error: 'no' }] }, list: async () => {}, choose: async (c) => { chosen.push('lang:' + c); profile.language = c; } };
  w.Themes = { all: [{ code: '' }, { code: 'velothi' }, { code: 'firmament' }], choose: (c) => { chosen.push('theme:' + c); profile.theme = c; } };
  const SU = { cfg: '/x/openmw.cfg', listName: 'total-overhaul', exclude: '', groundcover: 'Grass A.esp', rules: '/r/mlox_base.txt' };
  w.WgSetup = {
    SECTIONS: [['Your install', [['cfg', 'The install', 'cfg', 'help']]], ['Sorting', [['rules', 'Rule files', 'lines', 'h'], ['listName', 'List name', 'plain', 'h'], ['groundcover', 'Grass plugins', 'lines', 'h']]], ['Tools', [['exclude', 'Leave out of scans', 'plain', 'h']]]],
    state: { fields: SU }, _dirty: false, build() {}, async fill() { for (const k in SU) d.getElementById('su_' + k).value = SU[k]; },
    async save() { for (const k of ['cfg', 'listName', 'exclude', 'groundcover', 'rules']) SU[k] = d.getElementById('su_' + k).value; saved.push({ ...SU }); return true; },
  };
  w.eval(source('src/94_wg_mcp.js').replace(/^const WgMcp=/m, 'var WgMcp='));
  const M = w.WgMcp;
  const ask = async (args) => {
    answers.length = 0;
    await M.request({ id: 3, op: 'settings', args });
    t.ok(answers.length === 1 && answers[0].id === 3, 'answered once');
    const a = answers[0];
    return { ok: a.ok, v: a.ok ? JSON.parse(a.text) : a.text };
  };

  let r = await ask({ step: 'read' });
  const by = Object.fromEntries(r.v.viewport.map((x) => [x.key, x]));
  t.ok(r.ok && r.v.profile === 'Wraithguard' && by.hour.settable && by.hour.max === 24 && by.ssao.kind === 'bool' && by.lights.options.join() === 'night,day' && !by.panel_left.settable, 'read: ' + JSON.stringify(r.v));
  t.ok(r.v.setup[0].name === 'cfg' && r.v.setup[0].value === '/x/openmw.cfg', 'the Setup fields, as read');

  // A plan checks against the controls and changes nothing.
  r = await ask({ step: 'plan', changes: [{ key: 'hour', value: 9.5 }, { key: 'ssao', value: true }, { key: 'lights', value: 'day' }] });
  t.ok(r.ok && r.v.changes.length === 3 && r.v.changes[0].from === 12 && r.v.changes[0].to === 9.5, 'plan: ' + JSON.stringify(r.v));
  t.ok(heard.length === 0 && d.getElementById('p_hour').value === '12', 'a plan touches no control');
  for (const [c, want] of [[{ key: 'hour', value: 99 }, /from 0 to 24/], [{ key: 'ssao', value: 'yes' }, /true or false/], [{ key: 'lights', value: 'dusk' }, /one of night, day/],
    [{ key: 'panel_left', value: 5 }, /read only/], [{ key: 'nope', value: 1 }, /no such setting/], [{ key: 'hour', value: '9' }, /a number/]]) {
    r = await ask({ step: 'plan', changes: [c] });
    t.ok(!r.ok && want.test(r.v), JSON.stringify(c) + ': ' + r.v);
  }

  // Apply sets the controls as a click does, then the page saves; the answer is what the page holds.
  r = await ask({ step: 'apply', changes: [{ key: 'hour', value: 9.5 }, { key: 'ssao', value: true }, { key: 'lights', value: 'day' }] });
  t.ok(r.ok && r.v.applied.find((x) => x.key === 'hour').value === 9.5 && r.v.applied.find((x) => x.key === 'ssao').value === true, 'apply: ' + JSON.stringify(r.v));
  t.ok(d.getElementById('p_ssao').checked && d.getElementById('p_lights').value === 'day', 'the controls took them');
  t.ok(heard.join() === 'p_hour,p_ssao,p_lights', 'their own listeners heard each one: ' + heard.join());
  t.ok(flushed === 1, 'the page saves the profile itself');
  r = await ask({ step: 'apply', changes: [{ key: 'hour', value: 99 }] });
  t.ok(!r.ok && flushed === 1, 'a bad value changes nothing');
  r = await ask({ step: 'plan', changes: [] });
  t.ok(!r.ok, 'no changes: refused');

  // The language and the theme: in the list, with the packs and themes there are (a broken pack is not one).
  r = await ask({ step: 'read' });
  const by2 = Object.fromEntries(r.v.viewport.map((x) => [x.key, x]));
  t.ok(by2.language.settable && by2.language.options.join() === ',nb' && by2.theme.options.join() === ',velothi,firmament', 'language and theme: ' + JSON.stringify([by2.language, by2.theme]));
  const su = Object.fromEntries(r.v.setup.map((x) => [x.name, x]));
  t.ok(su.cfg.settable === false && su.listName.settable && su.listName.key === 'setup_listname' && su.exclude.key === 'setup_exclude' && su.listName.value === 'total-overhaul', 'Setup rows: ' + JSON.stringify(r.v.setup));
  for (const [c, want] of [[{ key: 'language', value: 'fr' }, /one of "" \(the default\), nb/], [{ key: 'language', value: 'xx' }, /one of/], [{ key: 'theme', value: 'purple' }, /one of/],
    [{ key: 'setup_cfg', value: '/etc/x.cfg' }, /read only/], [{ key: 'setup_listname', value: '../x' }, /not a path/], [{ key: 'setup_exclude', value: 'C:\\x' }, /not a path/],
    [{ key: 'setup_exclude', value: 'a/b' }, /not a path/], [{ key: 'setup_listname', value: 'a\nb' }, /not a path/]]) {
    r = await ask({ step: 'plan', changes: [c] });
    t.ok(!r.ok && want.test(r.v), JSON.stringify(c) + ': ' + r.v);
  }
  r = await ask({ step: 'plan', changes: [{ key: 'language', value: 'nb' }, { key: 'theme', value: 'velothi' }, { key: 'setup_listname', value: 'expanded-vanilla' }, { key: 'setup_exclude', value: '*Patch*, Mine.esp' }] });
  t.ok(r.ok && r.v.changes.map((c) => c.from + '>' + c.to).join('|') === '>nb|>velothi|total-overhaul>expanded-vanilla|>*Patch*, Mine.esp', 'plan: ' + JSON.stringify(r.v));
  t.ok(chosen.length === 0 && saved.length === 0 && profile.language === '', 'a plan changes nothing');
  // Apply goes through the page's own pickers and the Setup page's save.
  const flushedBefore = flushed;
  r = await ask({ step: 'apply', changes: [{ key: 'language', value: 'nb' }, { key: 'theme', value: 'velothi' }, { key: 'setup_listname', value: 'expanded-vanilla' }, { key: 'setup_exclude', value: '*Patch*' }] });
  t.ok(r.ok && r.v.applied.map((x) => x.key + '=' + x.value).join('|') === 'language=nb|theme=velothi|setup_listname=expanded-vanilla|setup_exclude=*Patch*', 'apply: ' + JSON.stringify(r.v));
  t.ok(chosen.join() === 'lang:nb,theme:velothi', 'the pickers: ' + chosen.join());
  t.ok(saved.length === 1 && saved[0].listName === 'expanded-vanilla' && saved[0].exclude === '*Patch*' && saved[0].cfg === '/x/openmw.cfg', 'the Setup page saved all its fields, the path as it was: ' + JSON.stringify(saved));
  t.ok(flushed === flushedBefore + 1, 'and the profile is saved');
  // The grass plugins: a list of names, one a line, settable; the rule files (paths) are not.
  r = await ask({ step: 'read' });
  const su2 = Object.fromEntries(r.v.setup.map((x) => [x.name, x]));
  t.ok(su2.groundcover.settable && su2.groundcover.key === 'setup_groundcover' && su2.groundcover.kind === 'lines' && su2.rules.settable === false, 'grass settable, rules not: ' + JSON.stringify(r.v.setup));
  for (const [c, want] of [[{ key: 'setup_rules', value: 'a.txt' }, /read only/], [{ key: 'setup_groundcover', value: 'A.esp\n../B.esp' }, /not paths/],
    [{ key: 'setup_groundcover', value: 'C:\\Mods\\A.esp' }, /not paths/], [{ key: 'setup_groundcover', value: 'mods/A.esp' }, /not paths/],
    [{ key: 'setup_groundcover', value: 'A.esp, B.esp' }, /without commas/], [{ key: 'setup_groundcover', value: 'x'.repeat(101) }, /not paths/],
    [{ key: 'setup_groundcover', value: true }, /text/]]) {
    r = await ask({ step: 'plan', changes: [c] });
    t.ok(!r.ok && want.test(r.v), JSON.stringify(c) + ': ' + r.v);
  }
  const savedBefore = saved.length;
  r = await ask({ step: 'plan', changes: [{ key: 'setup_groundcover', value: ' Grass B.esp \r\n\n Grass C.esp\n' }] });
  t.ok(r.ok && r.v.changes[0].from === 'Grass A.esp' && r.v.changes[0].to === 'Grass B.esp\nGrass C.esp' && saved.length === savedBefore, 'plan: ' + JSON.stringify(r.v));
  r = await ask({ step: 'apply', changes: [{ key: 'setup_groundcover', value: 'Grass B.esp\nGrass C.esp' }] });
  t.ok(r.ok && r.v.applied[0].value === 'Grass B.esp\nGrass C.esp' && saved.length === savedBefore + 1 && saved[saved.length - 1].groundcover === 'Grass B.esp\nGrass C.esp' && saved[saved.length - 1].rules === '/r/mlox_base.txt', 'the page saved the list: ' + JSON.stringify(saved));
  // Unsaved edits on the Setup page are never overwritten.
  w.WgSetup._dirty = true;
  r = await ask({ step: 'plan', changes: [{ key: 'setup_listname', value: 'x' }] });
  t.ok(!r.ok && /not saved/.test(r.v), 'a dirty Setup page: ' + r.v);
  r = await ask({ step: 'plan', changes: [{ key: 'language', value: '' }] });
  t.ok(r.ok, 'the profile settings do not wait for it');
};
