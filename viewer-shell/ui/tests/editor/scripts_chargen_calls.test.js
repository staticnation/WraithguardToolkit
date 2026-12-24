/* The load order's character-creation calls reach Play (73_wg_scripts.js -> 95_wg_play_chargen.js): EnableNameMenu,
   EnableRaceMenu and the rest each hand themselves to WgChargen.script, and EnableTeleporting / DisableTeleporting
   only turn Mark, Recall and the Interventions on and off. A regression put the teleport cases between the chargen
   labels, so every chargen call fell through to EnableTeleporting: the race menu never opened in a new game, and the
   inventory stayed locked. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const hour = { value: '12', dispatchEvent() {} };
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Event: function (n) { this.type = n; },
    performance: { now: () => Date.now() + 1e6 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    document: { activeElement: null }, $: s => s === '#p_hour' ? hour : null, escHtml: s => String(s),
    schedulePreview() {}, App: { _scene: { origin: [0, 0], cells: [] }, R: null },
    Engine: { async call() { return {}; }, async bytes() { return new Uint8Array(0); } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('73_wg_scripts.js'), ctx);
  const S = ctx.WgScripts;
  S.drawLog = S.drawState = S.drawMsg = () => {};
  // Play's chargen, stood in for: what reached it, and what it has turned off.
  const C = ctx.WgChargen = { got: [], off: new Set(), script(fn) { this.got.push(fn); } };

  const CHARGEN = ['EnableNameMenu', 'EnableRaceMenu', 'EnableClassMenu', 'EnableBirthMenu', 'EnableStatReviewMenu',
    'EnableStatsMenu', 'EnableInventoryMenu', 'EnableMagicMenu', 'EnableMapMenu',
    'EnablePlayerFighting', 'DisablePlayerFighting', 'EnablePlayerMagic', 'DisablePlayerMagic',
    'EnablePlayerJumping', 'DisablePlayerJumping', 'EnablePlayerViewSwitch', 'DisablePlayerViewSwitch',
    'EnableVanityMode', 'DisableVanityMode', 'EnableRest'];

  // 1. Each call, as a script line, reaches WgChargen.script and leaves teleporting as it was.
  for (const name of CHARGEN) {
    C.got = []; C.off = new Set(['teleport']);
    const id = 'cg_' + name.toLowerCase();
    S.learn(id, { id, text: 'begin ' + id + '\n' + name + '\nend' });
    const g = { script: id, locals: null, key: 'global:' + id }; S.globalRun.set(id, g);
    S.runOne(g, null);
    t.ok(C.got.length === 1 && C.got[0] === name.toLowerCase(), name + ' reaches Play\'s chargen: ' + JSON.stringify(C.got));
    t.ok(C.off.has('teleport'), name + ' does not turn teleporting back on');
  }

  // 2. The race menu from the game's own CharGen script shape: a state check, then the call.
  C.got = []; C.off = new Set();
  S.learn('chargenrace', { id: 'chargenrace', text: 'begin chargenrace\nshort done\nif ( done == 0 )\n  EnableRaceMenu\n  set done to 1\nendif\nend' });
  const race = { script: 'chargenrace', locals: null, key: 'global:chargenrace' }; S.globalRun.set('chargenrace', race);
  S.runOne(race, null);
  t.ok(C.got.length === 1 && C.got[0] === 'enableracemenu', 'EnableRaceMenu inside an if opens the race menu: ' + JSON.stringify(C.got));

  // 3. Teleporting is its own switch and hands nothing to the chargen menus.
  C.got = []; C.off = new Set(['teleport']);
  S.learn('tp_on', { id: 'tp_on', text: 'begin tp_on\nEnableTeleporting\nend' });
  const on = { script: 'tp_on', locals: null, key: 'global:tp_on' }; S.globalRun.set('tp_on', on);
  S.runOne(on, null);
  t.ok(!C.off.has('teleport') && C.got.length === 0, 'EnableTeleporting turns teleporting on and opens no menu');
  S.learn('tp_off', { id: 'tp_off', text: 'begin tp_off\nDisableTeleporting\nend' });
  const off = { script: 'tp_off', locals: null, key: 'global:tp_off' }; S.globalRun.set('tp_off', off);
  S.runOne(off, null);
  t.ok(C.off.has('teleport') && C.got.length === 0, 'DisableTeleporting turns teleporting off and opens no menu');
};
