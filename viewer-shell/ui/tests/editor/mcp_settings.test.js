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
    html: '<input type="range" id="p_hour" min="0" max="24" value="12"><input type="checkbox" id="p_ssao"><select id="p_lights"><option>night</option><option>day</option></select>',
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
  P.native = () => ({ language: '', theme: '', viewport: [
    { key: 'hour', value: +d.getElementById('p_hour').value }, { key: 'ssao', value: d.getElementById('p_ssao').checked },
    { key: 'lights', value: d.getElementById('p_lights').value }, { key: 'panel_left', value: 300 }] });
  let flushed = 0; P.flush = async () => { flushed++; };
  w.Profiles = { activeName: () => 'Wraithguard' };
  w.WgSetup = { SECTIONS: [['Your install', [['cfg', 'The install', 'cfg', 'help']]]], state: { fields: { cfg: '/x/openmw.cfg' } } };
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
};
