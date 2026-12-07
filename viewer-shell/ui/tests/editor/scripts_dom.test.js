/* The Scripts panel's smaller drawings (src/73_wg_scripts.js `drawMsg`, `drawLogNow`, `drawPlayer`, `drawLive`): a
   MessageBox's buttons, the log, the player's health and what they carry, and the live summary with the OpenMW Lua
   line and the actors, kept as golden files made on the string-built code (DOM API slice 46, DOM-API-PLAN.md); every
   script name, message, item id, actor id, animation group, Lua note and path shown as text whatever it holds; the
   wiring (a button chooses, a field sets). */
'use strict';
const { page, source } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const X = (i) => H.HOSTILE[i % H.HOSTILE.length].text;

module.exports = async (t) => {
  const { w, d } = page({ modules: [], engine: () => ({}), answer: () => ({}),
    html: '<div id="scr"><div id="wgScrMsg"></div><div id="wgScrLog"></div><div id="wgScrPlayer"></div><div id="wgScrLive"></div><div id="wgScrActors"></div></div>' });
  w.eval(source('src/73_wg_scripts.js').replace(/^const (\w+)\s*=/mg, 'var $1='));
  const S = w.WgScripts;
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  S._el = d.getElementById('scr');
  const $ = (id) => d.getElementById(id);

  // ---- a MessageBox waiting for the person
  const said = [];
  S.say = (...a) => said.push(a.join('|'));
  S.msg = null; S.drawMsg();
  t.ok($('wgScrMsg').hidden === true && $('wgScrMsg').innerHTML === '', 'no message: hidden and empty');
  S.msg = { run: { script: 'fargoth_script' }, text: 'Take the ring?', buttons: ['Yes', 'No', 'Maybe'] }; S.drawMsg();
  golden('spn_msg', G.sigOf($('wgScrMsg'), L));
  t.ok($('wgScrMsg').hidden === false && $('wgScrMsg').querySelector('button.pri').textContent === 'Yes' && $('wgScrMsg').querySelectorAll('button').length === 3, 'three buttons, the first the main one');
  $('wgScrMsg').querySelector('[data-b="1"]').onclick();
  t.ok(S.msg === null && $('wgScrMsg').hidden === true && said[0] === 'fargoth_script|do|chose No', 'a button chooses it, the box goes, the script is told');
  S.msg = { run: { script: 's' }, text: 'Only one', buttons: ['OK'] }; S.drawMsg();
  golden('spn_msg_one', G.sigOf($('wgScrMsg'), L));
  for (const h of H.HOSTILE) {
    S.msg = { run: { script: h.text }, text: h.text, buttons: [h.text, h.text + '2'] }; S.drawMsg();
    H.inert(t, 'message box, ' + h.id, $('wgScrMsg'), [h.text]);
  }
  S.msg = { run: { script: X(0) }, text: X(1), buttons: H.HOSTILE.map((h) => h.text) }; S.drawMsg();
  golden('spn_msg_hostile', G.sigOf($('wgScrMsg'), L));
  S.msg = null; S.drawMsg();

  // ---- the log
  S.log = []; S.drawLogNow();
  t.ok($('wgScrLog').innerHTML === '', 'an empty log is empty');
  S.log = [{ kind: 'do', script: 'a', text: 'said hello', n: 1 }, { kind: 'warn', script: 'b', text: 'odd', n: 3 }, { kind: 'error', script: 'c', text: 'failed' }, { kind: 'skip', script: 'd', text: 'skipped', n: 2 }, { kind: 'other', script: 'e', text: 'plain' }];
  S.drawLogNow();
  golden('spn_log', G.sigOf($('wgScrLog'), L));
  t.ok($('wgScrLog').firstChild.textContent.startsWith('e: plain') && $('wgScrLog').children.length === 5, 'newest first');
  S.log = Array.from({ length: 230 }, (_, i) => ({ kind: 'do', script: 's' + i, text: 'm' + i, n: 1 }));
  S.drawLogNow();
  t.ok($('wgScrLog').children.length === 200 && $('wgScrLog').firstChild.textContent.startsWith('s229'), 'the last 200');
  for (const h of H.HOSTILE) { S.log = [{ kind: 'warn', script: h.text, text: h.text, n: 2 }]; S.drawLogNow(); H.inert(t, 'log, ' + h.id, $('wgScrLog'), [h.text]); }
  S.log = H.HOSTILE.map((h, i) => ({ kind: ['do', 'warn', 'error', 'skip'][i % 4], script: h.text, text: h.text, n: i % 3 + 1 }));
  S.drawLogNow(); golden('spn_log_hostile', G.sigOf($('wgScrLog'), L));
  S.log = [];

  // ---- the player's health and what they carry
  const P = { hp: 80.4, mp: 20.6, fp: 100, items: new Map([['gold_001', 120], ['ring_a', 1]]), dead: false };
  S.actorOf = () => P;
  const pl = () => $('wgScrPlayer');
  S.drawPlayer();
  golden('spn_player', G.sigOf(pl(), L));
  t.ok([...pl().querySelectorAll('[data-pf]')].map((i) => i.value).join() === '80,21,100', 'health, magicka, fatigue rounded');
  P.items = new Map(); P.dead = true; S.drawPlayer();
  golden('spn_player_empty_dead', G.sigOf(pl(), L));
  P.items = new Map([['gold_001', 5]]); P.dead = false; S.drawPlayer();
  pl().querySelector('#wgScrPItem').value = ' Ring_B '; pl().querySelector('#wgScrPN').value = '3'; pl().querySelector('#wgScrPAdd').onclick();
    t.ok(P.items.get('ring_b') === 3 && /ring_b \u00d73/.test(pl().textContent), 'Set carries an item, lower case, and draws again');
  pl().querySelector('#wgScrPItem').value = 'ring_b'; pl().querySelector('#wgScrPN').value = '0'; pl().querySelector('#wgScrPAdd').onclick();
  t.ok(!P.items.has('ring_b'), 'a count of nothing takes it off');
  const hp = pl().querySelector('[data-pf="hp"]'); hp.value = '0'; hp.onchange(); P.dead = true; hp.value = '12'; hp.onchange();
  t.ok(P.hp === 12 && P.dead === false, 'health set; above nothing is not dead');
  for (const h of H.HOSTILE) { P.items = new Map([[h.text, 2]]); S.drawPlayer(); H.inert(t, 'player items, ' + h.id, pl(), [h.text]); }
  P.items = new Map(H.HOSTILE.map((h, i) => [h.text, i + 1])); P.dead = true; S.drawPlayer();
  golden('spn_player_hostile', G.sigOf(pl(), L));
  P.items = new Map(); P.dead = false;

  // ---- the live summary, the OpenMW Lua line and the actors
  const live = () => $('wgScrLive'), actors = () => $('wgScrActors');
  S.inst = new Map([[1, { script: 'ScriptA' }], [2, { script: 'ScriptA' }], [3, { script: 'ScriptB' }]]);
  S.globalRun = new Map([['global_one', {}], ['global_two', {}]]);
  S.parsed = new Map([['bad_script', { error: 'syntax' }], ['loading_one', { error: 'loading' }], ['ok_one', {}]]);
  S.disabled = new Set(['x']); S.moved = new Set(['a', 'b']); S.placed = [1, 2, 3];
  S.posOf = (x) => (x && x.player) ? [0, 0, 0] : (x && x.at) || [0, 0, 0];
  S.refOf = (x) => (x && x.ref) || null;
  w.eval('var WgLua = undefined; var localStorage_ = 0;');
  delete w.WgLua; w.eval('this.WgLua = undefined; delete this.WgLua');
  S.actors = new Map();
  S.drawLive();
  golden('spn_live', G.sigOf(live(), L));
  t.ok(/3 objects with scripts, 2 global scripts \(global_one, global_two\)\./.test(live().textContent) && /Not run: bad_script/.test(live().textContent) && !/loading_one/.test(live().textContent), 'the counts, the scripts that did not run, not the ones still loading');
  golden('spn_actors_none', G.sigOf(actors(), L));
  S.inst = new Map([[1, { script: 'One' }]]); S.globalRun = new Map(); S.parsed = new Map(); S.disabled = new Set(); S.moved = new Set(); S.placed = [];
  S.drawLive();
  golden('spn_live_singular', G.sigOf(live(), L));

  // the actors
  const act = (o) => Object.assign({ key: 'k1', id: 'fargoth', tag: 'NPC_', hp: 40.4, max: [50, 0, 0], items: new Map(), spells: new Set(), t: { at: [10, 0, 0], ref: { pos: [10, 0, 0] } } }, o);
  const withAct = (list) => { S.actors = new Map(list.map((a) => [a.key, a])); };
  w.App._liveRefs = new Set(['k2']);
  withAct([act({}), act({ key: 'k2', id: 'arrille', dead: true, hp: 0, ai: { kind: 'wander', range: 512.4, done: false }, _state: 'idle', t: { at: [0, 5, 0], ref: { pos: [3, 4, 0] } } }),
    act({ key: 'k3', id: 'guard', combat: { player: true }, anim: { group: 'idle2' }, spells: new Set(['a', 'b']), items: new Map([['x', 1]]) }),
    act({ key: 'k4', id: 'chest', tag: 'CONT', ai: { kind: 'follow', who: { id: 'fargoth' }, done: false } }),
    act({ key: 'k5', id: 'thief', combat: { id: 'guard' }, ai: { kind: 'escort', who: { player: true }, done: false } }),
    act({ key: 'k6', id: 'idler', ai: { kind: 'travel', done: true } }), act({ key: 'player', id: 'player' })]);
  S.drawLive();
  golden('spn_actors', G.sigOf(actors(), L));
  t.ok(actors().children.length === 6, 'the player is not listed');
  withAct(Array.from({ length: 45 }, (_, i) => act({ key: 'm' + i, id: 'a' + i })));
  S.drawLive(); t.ok(actors().children.length === 40, 'forty at most');
  for (const h of H.HOSTILE) {
    const x = h.text;
    withAct([act({ id: x, anim: { group: x }, combat: { id: x }, ai: { kind: 'follow', who: { id: x }, done: false } })]);
    S.drawLive(); H.inert(t, 'actors, ' + h.id, actors(), [x]);
  }
  withAct(H.HOSTILE.map((h, i) => act({ key: 'h' + i, id: h.text, anim: i % 2 ? { group: h.text } : null, combat: i % 3 === 0 ? { id: h.text } : null, ai: i % 3 === 1 ? { kind: 'follow', who: { id: h.text }, done: false } : null })));
  S.drawLive(); golden('spn_actors_hostile', G.sigOf(actors(), L));
  S.actors = new Map();

  // the OpenMW Lua line
  const lua = (o) => { w.WgLua = Object.assign({ backend: 'LuaJIT 2.1 - from OpenMW 0.49', note: '', resources: '', running: true, status: () => ({ global: 2, player: 1, local: 3, mwse: 0, timers: 0, failing: [] }), chooseOpenMW() { w.__omw = (w.__omw || 0) + 1; } }, o); S.drawLive(); return live(); };
  w.localStorage.setItem('wgOpenMWDir', 'C:\\Games\\OpenMW');
  golden('spn_live_lua', G.sigOf(lua({}), L));
  live().querySelector('#wgScrOmw').onclick(); t.ok(w.__omw === 1, 'the OpenMW folder button chooses it');
  golden('spn_live_lua_busy', G.sigOf(lua({ status: () => ({ global: 1, player: 0, local: 1, mwse: 2, timers: 1, failing: ['a.lua', 'b.lua'] }), note: 'a note', resources: 'C:\\OpenMW\\resources' }), L));
  golden('spn_live_lua_off', G.sigOf(lua({ status: () => null, note: 'LuaJIT not found', running: false }), L));
  golden('spn_live_lua_starting', G.sigOf(lua({ status: () => null, note: '', running: true }), L));
  for (const h of H.HOSTILE) {
    const x = h.text;
    w.localStorage.setItem('wgOpenMWDir', x);
    H.inert(t, 'live Lua line, ' + h.id, lua({ backend: x + ' - rest', note: x, resources: x, status: () => ({ global: 1, player: 1, local: 1, mwse: 1, timers: 1, failing: [x] }) }), [x]);
    H.inert(t, 'live Lua line (off), ' + h.id, lua({ status: () => null, note: x }), [x]);
  }
  S.inst = new Map([[1, { script: 'One' }]]); S.globalRun = new Map(H.HOSTILE.map((h) => [h.text, {}])); S.parsed = new Map(H.HOSTILE.map((h) => [h.text, { error: 'x' }]));
  w.localStorage.setItem('wgOpenMWDir', X(2));
  golden('spn_live_hostile', G.sigOf(lua({ backend: X(3) + ' - rest', note: X(4), resources: X(5), status: () => ({ global: 1, player: 1, local: 1, mwse: 1, timers: 1, failing: H.HOSTILE.map((h) => h.text) }) }), L));
  for (const h of H.HOSTILE) { S.globalRun = new Map([[h.text, {}]]); S.parsed = new Map([[h.text, { error: 'x' }]]); S.drawLive(); H.inert(t, 'live summary, ' + h.id, live(), [h.text]); }
  delete w.WgLua;
};
