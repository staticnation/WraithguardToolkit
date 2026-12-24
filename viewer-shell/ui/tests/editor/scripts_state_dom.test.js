/* The Scripts panel's Which list and Game state panel (src/73_wg_scripts.js `drawWhich`, `drawStateNow` and its
   globals list), kept as golden files made on the string-built code (DOM API slice 47, DOM-API-PLAN.md): every row
   kind of the Which list (the built-ins, MWSE, a Lua script with and without flags, a file, an MWScript, the hints),
   the filter, by script and by file, the badges; the state panel's date, journal, the two settings (Fight on sight,
   Head tracking), topics and globals (float, long, short, the 200 cut, none matching); every script path, file, flag,
   note, global, journal id and topic shown as text whatever it holds; the wiring (a switch, All, None, By file, the
   filter, a date, a global, the journal, the two settings). */
'use strict';
const { page, source } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const X = (i) => H.HOSTILE[i % H.HOSTILE.length].text;

module.exports = async (t) => {
  const { w, d } = page({ modules: [], engine: () => ({}), answer: () => ({}),
    html: '<div id="scr"><div id="wgScrState"></div><div id="wgScrWhich"></div><div id="wgScrPlayer"></div></div>' });
  w.eval(source('src/73_wg_scripts.js').replace(/^const (\w+)\s*=/mg, 'var $1='));
  const S = w.WgScripts;
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  S._el = d.getElementById('scr');
  const $ = (id) => d.getElementById(id);
  const said = [];
  S.say = (...a) => said.push(a.join('|'));
  S.actorOf = () => ({ hp: 10, mp: 10, fp: 10, items: new Map(), dead: false });
  S.fromSave = () => { w.__save = 1; };

  // ---- Which scripts run
  const box = () => $('wgScrWhich');
  const off = new Set(), setCalls = [];
  const LUA = [
    { path: 'scripts/Mod_A/global.lua', flags: ['GLOBAL'], files: ['mod_a.omwscripts'] },
    { path: 'scripts/Mod_A/player.lua', flags: ['PLAYER', 'CUSTOM'], files: ['mod_a.omwscripts'] },
    { path: 'scripts/Mod_B/npc.lua', flags: [], files: ['mod_b.omwaddon'] },
    { path: 'scripts/Mod_C/none.lua', flags: ['NPC'], files: [] }];
  const luaOn = (o) => { w.WgLua = Object.assign({ _note: '', running: true, scriptList: async () => LUA, isOff: (p) => off.has(p), setOff: (ps, on) => { setCalls.push([ps.join(','), on]); for (const p of ps) { if (on) off.add(p); else off.delete(p); } },
    withNeeds: async (ps) => [ps, []], errs: new Map(), cost: new Map(), key: (k) => k }, o); return w.WgLua; };
  const which = async (q) => { S._whichQ = q || ''; await S.drawWhich(true); return box(); };
  S.inst = new Map([[1, { script: 'ScriptA' }], [2, { script: 'ScriptA' }], [3, { script: 'ScriptB' }]]);
  S.globalRun = new Map([['global_one', {}]]);
  S.mwOff = new Set(['scriptb']);
  w.localStorage.setItem('wgWhichByFile', '0');

  delete w.WgLua;
  golden('wch_nolua', G.sigOf(await which(), L));
  t.ok(box().querySelector('#wgWhichByFile').textContent === 'By script' && box().querySelectorAll('input[type=checkbox]').length === 5, 'no Lua: the built-ins and MWSE rows, the three MWScripts');
  luaOn({});
  golden('wch_lua', G.sigOf(await which(), L));
  t.ok(box().querySelectorAll('input[data-kind=lua]').length === 6 && box().querySelector('input[data-key="scripts/Mod_A/global.lua"]').checked === true, 'Lua rows: built-ins, MWSE, four scripts');
  off.add('scripts/Mod_B/npc.lua'); off.add('@mwse');
  golden('wch_lua_off', G.sigOf(await which(), L));
  golden('wch_filter', G.sigOf(await which('mod_a'), L));
  golden('wch_filter_none', G.sigOf(await which('zzzz'), L));
  luaOn({ scriptList: async () => [], _note: 'LuaJIT not found' });
  golden('wch_empty_note', G.sigOf(await which(), L));
  luaOn({ scriptList: async () => [] });
  golden('wch_empty', G.sigOf(await which(), L));
  S.inst = new Map(); S.globalRun = new Map();
  golden('wch_nomw', G.sigOf(await which(), L));
  S.inst = new Map([[1, { script: 'ScriptA' }], [3, { script: 'ScriptB' }]]); S.globalRun = new Map([['global_one', {}]]);

  // by file, one part on
  luaOn({}); off.clear(); off.add('scripts/Mod_A/player.lua');
  w.localStorage.setItem('wgWhichByFile', '1');
  golden('wch_byfile', G.sigOf(await which(), L));
  const fcb = (k) => box().querySelector('input[data-kind=luafile][data-key="' + k + '"]');
  t.ok(fcb('mod_a.omwscripts').indeterminate === true && fcb('mod_b.omwaddon').indeterminate === false && fcb('(registered elsewhere)').checked === true && box().querySelector('#wgWhichByFile').textContent === 'By file', 'by file: a part-on file shows as neither');
  golden('wch_byfile_filter', G.sigOf(await which('npc'), L));

  // the badges (filled by drawBadges)
  w.localStorage.setItem('wgWhichByFile', '0'); off.clear();
  luaOn({}); w.WgLua.errs.set('scripts/Mod_A/global.lua', 2); w.WgLua.cost.set('scripts/Mod_A/global.lua', 1.234); w.WgLua.errs.set('@mwse', 1); w.WgLua.cost.set('scripts/Mod_B/npc.lua', 0.02);
  S.mwErr = new Map([['scripta', 3]]); S.mwCost = new Map([['scriptb', 0.5]]);
  golden('wch_badges', G.sigOf(await which(), L));
  w.localStorage.setItem('wgWhichByFile', '1');
  golden('wch_badges_file', G.sigOf(await which(), L));
  w.localStorage.setItem('wgWhichByFile', '0');

  // wiring
  luaOn({}); off.clear(); setCalls.length = 0; await which();
  const cbOf = (k) => box().querySelector('input[data-key="' + k + '"]');
  cbOf('scripts/Mod_A/global.lua').checked = false; cbOf('scripts/Mod_A/global.lua').onchange();
  t.ok(setCalls.length === 1 && setCalls[0][0] === 'scripts/Mod_A/global.lua' && setCalls[0][1] === true, 'a Lua switch turns the script off');
  cbOf('scriptb').checked = true; cbOf('scriptb').onchange();
  t.ok(!S.mwOff.has('scriptb'), 'an MWScript switch turns it on');
  await which(); box().querySelector('#wgWhichNone').onclick(); await new Promise((r) => setTimeout(r, 10));
  t.ok(off.has('scripts/Mod_A/player.lua') && S.mwOff.has('scripta') && S.mwOff.has('scriptb'), 'None turns off every script shown');
  box().querySelector('#wgWhichAll').onclick(); await new Promise((r) => setTimeout(r, 10));
  t.ok(off.size === 0 && S.mwOff.size === 0, 'All turns them on');
  box().querySelector('#wgWhichByFile').onclick(); await new Promise((r) => setTimeout(r, 10));
  t.ok(w.localStorage.getItem('wgWhichByFile') === '1' && box().querySelector('#wgWhichByFile').textContent === 'By file', 'By file toggles and draws again');
  w.localStorage.setItem('wgWhichByFile', '0'); await which();
  const q = box().querySelector('#wgWhichQ'); q.value = 'npc'; q.oninput();
  await new Promise((r) => setTimeout(r, 400));
  t.ok(S._whichQ === 'npc' && box().querySelectorAll('input[data-kind=lua]').length === 1 && box().querySelector('#wgWhichQ').value === 'npc', 'the filter narrows the list');
  S.mwOff = new Set();

  // hostile strings
  const hostLua = (x, i) => ({ path: 'scripts/' + x, flags: [X(i + 1)], files: [X(i + 2)] });
  for (const h of H.HOSTILE) {
    off.clear();
    luaOn({ _note: h.text, scriptList: async () => [{ path: 'scripts/' + h.text, flags: [h.text], files: [h.text] }] });
    S.inst = new Map([[1, { script: h.text }]]); S.globalRun = new Map([[h.text, {}]]);
    H.inert(t, 'which, by script, ' + h.id, await which(), [h.text]);
    w.localStorage.setItem('wgWhichByFile', '1');
    H.inert(t, 'which, by file, ' + h.id, await which(), [h.text]);
    w.localStorage.setItem('wgWhichByFile', '0');
    luaOn({ scriptList: async () => [] , _note: h.text });
    H.inert(t, 'which, note, ' + h.id, await which(), [h.text]);
    luaOn({}); S.inst = new Map(); S.globalRun = new Map();
    H.inert(t, 'which, filter, ' + h.id, await which(h.text), []);
  }
  luaOn({ scriptList: async () => H.HOSTILE.map(hostLua) });
  S.inst = new Map(H.HOSTILE.map((h, i) => [i, { script: h.text }])); S.globalRun = new Map(H.HOSTILE.map((h) => [h.text + '!', {}]));
  golden('wch_hostile', G.sigOf(await which(), L));
  w.localStorage.setItem('wgWhichByFile', '1');
  golden('wch_hostile_file', G.sigOf(await which(), L));
  S._whichQ = X(0); w.localStorage.setItem('wgWhichByFile', '0');
  golden('wch_hostile_q', G.sigOf(await which(X(0)), L));
  delete w.WgLua; w.localStorage.setItem('wgWhichByFile', '0');

  // ---- the game state
  const st = () => $('wgScrState');
  const AI = { fightNear: false, headTrack: true, setHeadTrack: (v) => { AI.headTrack = v; }, setFightNear: (v) => { AI.fightNear = v; } };
  S.state = { day: 16, month: 7, year: 427, globals: new Map(), journal: new Map() };
  S.topics = new Set();
  w.eval('this.WgAI = undefined; delete this.WgAI');
  delete w.WgAI;
  S.drawStateNow();
  golden('stt_plain', G.sigOf(st(), L));
  t.ok(st().querySelector('#wgScrFightNear').checked === false && st().querySelector('#wgScrHeadTrack').checked === false && st().querySelector('#wgScrGlobals').textContent === 'No global matches.', 'no AI: both settings off, no globals');
  w.WgAI = AI;
  S.state.globals = new Map([['fargoth_level', { name: 'Fargoth_Level', kind: 'l', v: 4 }], ['day_count', { name: 'DayCount', kind: 'f', v: 1.5 }], ['x_short', { name: 'x_short', kind: 's', v: -3 }], ['odd', { name: 'Odd', kind: 'f', v: NaN }]]);
  S.state.journal = new Map([['a1_quest', 10], ['b2_quest', 100]]);
  S.topics = new Set(['ancestors', 'blight']);
  S.drawStateNow();
  golden('stt_full', G.sigOf(st(), L));
  AI.fightNear = true; AI.headTrack = false; S.drawStateNow();
  golden('stt_swapped', G.sigOf(st(), L));
  t.ok(st().querySelector('#wgScrFightNear').checked === true && st().querySelector('#wgScrHeadTrack').checked === false && st().querySelectorAll('#wgScrGlobals .orirow').length === 4, 'the settings show what the AI has; four globals');
  S.state.globals = new Map(Array.from({ length: 230 }, (_, i) => ['g' + String(i).padStart(3, '0'), { name: 'G' + i, kind: 'l', v: i }]));
  S.drawStateNow();
  t.ok(st().querySelectorAll('#wgScrGlobals .orirow').length === 200, 'two hundred globals at most');
  golden('stt_many', G.sigOf($('wgScrGlobals'), L));
  // the filter, and the scroll and filter kept over a redraw
  const gf = () => st().querySelector('#wgScrGF');
  gf().value = 'g01'; gf().oninput();
  t.ok(st().querySelectorAll('#wgScrGlobals .orirow').length === 10, 'the filter narrows the globals');
  golden('stt_filtered', G.sigOf($('wgScrGlobals'), L));
  S.drawStateNow(); t.ok(gf().value === 'g01' && st().querySelectorAll('#wgScrGlobals .orirow').length === 10, 'the filter stays over a redraw');
  gf().value = 'nothing'; gf().oninput();
  golden('stt_nomatch', G.sigOf($('wgScrGlobals'), L));
  gf().value = ''; gf().oninput();
  // wiring
  S.state.globals = new Map([['dc', { name: 'DC', kind: 'f', v: 1.5 }], ['lv', { name: 'LV', kind: 'l', v: 2 }]]); S.drawStateNow();
  const gi = (k) => st().querySelector('[data-g="' + k + '"]');
  gi('dc').value = '2.75'; gi('dc').onchange(); gi('lv').value = '7.9'; gi('lv').onchange();
  t.ok(S.state.globals.get('dc').v === 2.75 && S.state.globals.get('lv').v === 7, 'a float keeps its fraction, a long is cut');
  st().querySelector('[data-st="day"]').value = '9.7'; st().querySelector('[data-st="day"]').onchange();
  t.ok(S.state.day === 9, 'the day is set, whole');
  st().querySelector('#wgScrSave').onclick(); t.ok(w.__save === 1, 'From a save asks for a save');
  st().querySelector('#wgScrHeadTrack').checked = true; st().querySelector('#wgScrHeadTrack').onchange({ target: st().querySelector('#wgScrHeadTrack') });
  st().querySelector('#wgScrFightNear').checked = false; st().querySelector('#wgScrFightNear').onchange({ target: st().querySelector('#wgScrFightNear') });
  t.ok(AI.headTrack === true && AI.fightNear === false, 'the two settings go to the AI');
  // The player-status test switches (cs-ghidra/archive/r27.md 6) go to the AI; Chameleon as the AI keeps it (clamped).
  AI.playerInvisible = false; AI.playerChameleon = 0; AI.setPlayerInvisible = (v) => { AI.playerInvisible = v; }; AI.setPlayerChameleon = (v) => { AI.playerChameleon = Math.min(100, +v); };
  S.drawStateNow();
  st().querySelector('#wgScrPInvis').checked = true; st().querySelector('#wgScrPInvis').onchange({ target: st().querySelector('#wgScrPInvis') });
  st().querySelector('#wgScrPCham').value = '250'; st().querySelector('#wgScrPCham').onchange({ target: st().querySelector('#wgScrPCham') });
  t.ok(AI.playerInvisible === true && AI.playerChameleon === 100 && st().querySelector('#wgScrPCham').value === '100', 'Player invisible and Chameleon go to the AI, and the field shows what it kept');
  t.ok(/fight tests/.test(st().querySelector('#wgScrPInvis').parentNode.title) && /fight tests/.test(st().querySelector('#wgScrPCham').title), 'the tooltips say they model the game\'s tests');
  delete AI.playerInvisible; delete AI.playerChameleon; delete AI.setPlayerInvisible; delete AI.setPlayerChameleon;
  st().querySelector('#wgScrJId').value = ' New_Quest '; st().querySelector('#wgScrJIx').value = '30'; st().querySelector('#wgScrJSet').onclick();
  t.ok(S.state.journal.get('new_quest') === 30 && /new_quest 30/.test(st().querySelector('.hint').textContent), 'the journal is set and drawn again');
  S.state.journal = new Map();

  // hostile strings
  for (const h of H.HOSTILE) {
    S.state.globals = new Map([[h.text, { name: h.text, kind: 'f', v: 1 }]]); S.state.journal = new Map([[h.text, 3]]); S.topics = new Set([h.text, h.text + '2']);
    S.drawStateNow(); H.inert(t, 'state, ' + h.id, st(), [h.text]);
  }
  S.state.globals = new Map(H.HOSTILE.map((h, i) => [h.text, { name: X(i + 3), kind: ['f', 'l', 's'][i % 3], v: i }]));
  S.state.journal = new Map(H.HOSTILE.map((h, i) => [h.text, i]));
  S.topics = new Set(H.HOSTILE.map((h) => h.text));
  S.drawStateNow(); golden('stt_hostile', G.sigOf(st(), L));
  t.ok(st().querySelectorAll('#wgScrGlobals [data-g]').length === H.HOSTILE.length, 'every hostile global is a row');
  delete w.WgAI;
};
