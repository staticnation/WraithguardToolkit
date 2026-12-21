/* The MCP bridge driving the page (src/94_wg_mcp.js `controls`, `press`, `setControl`, `highlight`, `capture`;
   PLAN merge-back step 8) and the Claude card's kept-token option: the visible controls with ids that
   come back, a press or a value that runs the page's own handlers, the controls that write refused with the
   tool that does the same, and a picture whose plumbing is checked (the drawing itself needs a browser). */
'use strict';
const { page, EDITOR, source } = require('./harness');

module.exports = async (t) => {
  const answers = [];
  const p = page({
    modules: EDITOR,
    html: '<div id="wgSetup"><input id="su_cfg" type="text" value="/x/openmw.cfg"></div>' +
      '<div id="area"><button id="loSort">Sort</button><button id="tlRun2">Run</button><button id="goHelp">Open help</button><button id="plain">Remove</button>' +
      '<button id="mark" data-mcp-writes="tes3cmd">Fix it</button><input id="filter" type="text" placeholder="Filter"><input id="p_ssao" type="checkbox">' +
      '<label for="cb">Show all</label><input id="cb" type="checkbox"><select id="sel"><option>a</option><option>b</option></select>' +
      '<input id="amt" type="range" min="0" max="10" value="5"><button id="dis" disabled>Off</button><button style="display:none" id="gone">Gone</button><div><button>Anon</button></div></div>',
    engine: (c, a) => { if (c === 'mcp_gui_answer') { answers.push(a); return {}; } return {}; },
    answer: () => ({}),
  });
  const { w, d } = p;
  w.PrevSettings = { applyKeys: () => [['ssao', '#p_ssao', 'bool']] };
  w.eval(source('src/94_wg_mcp.js').replace(/^const WgMcp=/m, 'var WgMcp='));
  const M = w.WgMcp;
  const ask = async (op, args) => {
    answers.length = 0;
    await M.request({ id: 9, op, args });
    t.ok(answers.length === 1 && answers[0].id === 9, op + ': answered once');
    const a = answers[0];
    return { ok: a.ok, v: a.ok ? JSON.parse(a.text) : a.text };
  };
  // jsdom has no layout: every element has "rects" unless it is display:none.
  const rects = w.Element.prototype.getClientRects;
  w.Element.prototype.getClientRects = function () { return w.getComputedStyle(this).display === 'none' ? [] : [{}]; };

  let r = await ask('controls', {});
  const by = Object.fromEntries(r.v.controls.map((c) => [c.id, c]));
  t.ok(r.ok && by['#loSort'] && by['#goHelp'] && !by['#gone'], 'the visible controls: ' + Object.keys(by).join(' '));
  t.ok(by['#loSort'].blocked === 'use tool apply_sort', 'Sort names its tool: ' + by['#loSort'].blocked);
  t.ok(/use tool tes3cmd/.test(by['#mark'].blocked), 'a page can mark one itself');
  t.ok(/looks like an action/.test(by['#plain'].blocked) && !by['#goHelp'].blocked, 'a button that says it removes is refused; one that opens help is free');
  t.ok(/change_program_settings/.test(by['#p_ssao'].blocked), 'a preview setting goes through the settings tool');
  t.ok(/paths/.test(by['#su_cfg'].blocked), 'the Setup page\'s paths are the person\'s');
  t.ok(by['#cb'].label === 'Show all' && by['#cb'].value === false && by['#sel'].options.join() === 'a,b' && by['#amt'].max === 10 && by['#dis'].enabled === false, 'labels, values, options, range, enabled');
  const anon = r.v.controls.find((c) => c.label === 'Anon');
  t.ok(anon && /^#area\|div:\d+\|button:0$/.test(anon.id), 'a control with no id has a path: ' + (anon && anon.id));
  r = await ask('controls', { filter: 'sort' });
  t.ok(r.v.controls.length === 1 && r.v.controls[0].id === '#loSort', 'filtered');

  // A press runs the page's handler; a blocked or disabled or hidden control does not.
  let clicks = 0; d.getElementById('goHelp').addEventListener('click', () => clicks++);
  d.getElementById('loSort').addEventListener('click', () => clicks += 100);
  r = await ask('press', { id: '#goHelp' });
  t.ok(r.ok && r.v.pressed && clicks === 1, 'pressed: ' + JSON.stringify(r.v));
  r = await ask('press', { id: '#loSort' });
  t.ok(!r.ok && /apply_sort/.test(r.v) && clicks === 1, 'Sort refused: ' + r.v);
  for (const [id, want] of [['#dis', /disabled/], ['#gone', /not on screen/], ['#nope', /no control/], ['#filter', /gui_set/], ['#plain', /looks like/]]) {
    r = await ask('press', { id });
    t.ok(!r.ok && want.test(r.v), id + ': ' + r.v);
  }
  r = await ask('press', { id: anon.id });
  t.ok(r.ok, 'a path finds its control again');

  // A set gives the value and the listeners hear it.
  const heard = []; for (const id of ['filter', 'sel', 'amt', 'cb']) for (const e of ['input', 'change']) d.getElementById(id).addEventListener(e, () => heard.push(id + ':' + e));
  r = await ask('set', { id: '#filter', value: 'dwemer' });
  t.ok(r.ok && d.getElementById('filter').value === 'dwemer' && r.v.value === 'dwemer' && heard.join() === 'filter:input,filter:change', 'text: ' + heard.join());
  r = await ask('set', { id: '#sel', value: 'b' });
  t.ok(r.ok && d.getElementById('sel').value === 'b', 'select');
  r = await ask('set', { id: '#amt', value: 7 });
  t.ok(r.ok && d.getElementById('amt').value === '7', 'range');
  r = await ask('set', { id: '#cb', value: true });
  t.ok(r.ok && d.getElementById('cb').checked, 'checkbox');
  r = await ask('set', { id: '#cb', value: true });
  t.ok(r.ok && d.getElementById('cb').checked, 'already so: unchanged');
  for (const [id, value, want] of [['#sel', 'z', /one of a, b/], ['#amt', 99, /from 0 to 10/], ['#cb', 'yes', /true or false/], ['#su_cfg', 'C:\\x', /paths/], ['#p_ssao', true, /change_program_settings/], ['#loSort', 'x', /apply_sort/], ['#filter', 'x'.repeat(501), /500/], ['#goHelp', 'x', /gui_press|looks|pressed/]]) {
    r = await ask('set', { id, value });
    t.ok(!r.ok && want.test(r.v), id + ': ' + r.v);
  }
  t.ok(d.getElementById('su_cfg').value === '/x/openmw.cfg', 'the path is as it was');

  // Highlight: an outline that goes away; none for a hidden control.
  r = await ask('highlight', { id: '#goHelp', ms: 300 });
  t.ok(r.ok && d.querySelector('[data-mcp-highlight]'), 'outlined');
  await p.wait(400);
  t.ok(!d.querySelector('[data-mcp-highlight]'), 'and gone');
  r = await ask('highlight', { id: '#gone' });
  t.ok(!r.ok, 'a hidden control is not outlined');

  // Capture: the picture's plumbing (the drawing needs a browser).
  M.snapshot = async () => ({ canvas: { toBlob: (cb) => cb(new w.Blob([new Uint8Array([1, 2, 3])])) }, method: 'page' });
  M.scaled = async (bytes) => ({ w: 10, h: 5, b64: 'AAAA' + bytes.length });
  r = await ask('capture', { width: 640 });
  t.ok(r.ok && r.v.width === 10 && r.v.height === 5 && r.v.method === 'page' && r.v.png === 'AAAA3', 'capture: ' + JSON.stringify(r.v));
  w.Element.prototype.getClientRects = rects;

  // The Claude card: the kept token is off, says plainly that it is saved on disk, and New token waits for a running kept one.
  const pane = M.pane();
  d.body.appendChild(pane);
  t.ok(!pane.querySelector('#tlMcpKeep').checked && /Keep the same token between starts/.test(pane.textContent), 'the option is there and off');
  t.ok(/saved on disk/.test(pane.textContent) && /only you can read/.test(pane.textContent), 'and says it is saved on disk');
  t.ok(pane.querySelector('#tlMcpNewToken').disabled, 'New token is off until a kept token runs');
  const sent = [];
  w.Engine.call = async (c, a) => { sent.push([c, a]); return c === 'mcp_start' ? { running: true, url: 'u', token: 'T', readOnly: true, setup: 's', claudeCode: 'c', mcpJson: 'j', tokenKept: !!a.keepToken } : { running: false }; };
  M.wire();
  pane.querySelector('#tlMcpKeep').checked = true;
  await M.start();
  t.ok(sent.some((x) => x[0] === 'mcp_start' && x[1].keepToken === true), 'Start passes the option: ' + JSON.stringify(sent));
  t.ok(!pane.querySelector('#tlMcpNewToken').disabled && /saved on disk/.test(pane.querySelector('#tlMcpMode').textContent), 'a running kept token: New token on, and the card says so');
  sent.length = 0;
  await M.newToken();
  t.ok(sent[0] && sent[0][0] === 'mcp_new_token', 'New token asks the program');
};
