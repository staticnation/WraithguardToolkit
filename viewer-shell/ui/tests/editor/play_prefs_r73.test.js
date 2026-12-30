/* Options' Preferences sliders under the difficulty (r73 5.1, cs-ghidra/ui_menus_and_video.md 14.3; src/95_wg_play_options.js
   `helpDelay`, `menuAlpha`, `aiDistance`): always shown, the game's defaults (0, 0.8, 1/6), kept in the browser; Help Delay
   x 0.02 seconds before a menu's tooltip (src/95_wg_play_menus.js `tip`); Menu Transparency the alpha of every window's back
   at once (src/95_wg_play_look.js `paint`); AI Distance 1000 + 6000 x the fraction, past which an actor that wanders or has no
   package, and is not fighting or arresting, is run every other frame with the time it missed (src/73_wg_scripts.js `aiTurns`,
   `fillProcessLists` 0x571190, r87 2). */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { page } = require('./harness');

const DATA = () => ({ items: {}, ench: {}, spells: {}, effects: {}, races: {}, classes: {}, signs: {}, factions: {}, skills: {}, heads: {}, player: {}, gmst: {}, effectNames: [] });
const sleep = ms => new Promise(r => setTimeout(r, ms));

module.exports = async (t) => {
  const J = JSON.stringify;
  // ---- the page: the sliders, the tooltip's wait and the windows' backs
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play.js', 'src/95_wg_play_options.js'],
    html: '<div id="vpwrap"></div>', engine: (c) => (c === 'play_data' ? JSON.stringify(DATA()) : {}) });
  w.eval(`var VFS={read:async()=>null}; var WgWalk={st:{encumbrance:0}};
    var WgScripts={actors:new Map(), placed:[], weapons:new Map(), log:[], _logged:new Set(), RETURN:{}, inst:new Map(),
      actorOf(){ let A=this.actors.get('player'); if(!A){ A={key:'player', attr:[50,50,50,50,50,50,50,50], items:new Map(), equipped:new Set(), spells:new Set(), pcSkills:new Array(27).fill(30), hp:50, max:[50, 20, 100]}; this.actors.set('player', A); } return A; },
      posOf(){ return [0,0,0]; }, cellOf(){ return ''; }, refByKey(k){ return {key:k}; }};
    var WgPlayFight={_d:0, difficulty(){ return this._d; }, setDifficulty(v){ this._d=Math.round(v); }, bestAttack(){ return false; }, setBestAttack(){}, stuck(){ return false; }, begin(){}};
    var WgTalk={_subs:false, open:false, subtitles(){ return !!this._subs; }, allTopics(){ return false; }};`);
  w.HTMLCanvasElement.prototype.getContext = () => null;
  const P = w.WgPlay, M = w.WgMenus, O = w.WgPlayOptions, L = w.WgLook;
  await M.load();
  M.player();
  const bg = () => d.documentElement.style.getPropertyValue('--gm-background');

  // Defaults (0x40dac0): help delay 0, menu alpha 0.8, AI distance 1/6 = 2000 units.
  const v = O.values();
  t.ok(v.helpDelay === 0 && v.menuAlpha === 80 && Math.abs(v.aiDistance - 100 / 6) < 1e-9, 'the game\'s defaults: ' + J(v));
  t.ok(O.helpDelay() === 0 && O.menuAlpha() === 0.8 && Math.abs(O.aiDistance() - 2000) < 1e-9, 'no wait, alpha 0.8, AI distance 2000: ' + [O.helpDelay(), O.menuAlpha(), O.aiDistance()]);
  L.paint();
  t.ok(bg().replace(/\s/g, '') === 'rgba(0,0,0,0.8)', 'the windows\' back is color_background at 0.8: ' + bg());

  // The math: help delay x 0.02 seconds, AI distance 1000 + 6000 x the fraction; kept to 0..100 and in the browser.
  t.ok(O.set('helpDelay', 50) && O.helpDelay() === 1 && w.localStorage.getItem('wgPlayHelpDelay') === '50', 'help delay 50: one second, kept');
  t.ok(O.set('helpDelay', 250) && O.helpDelay() === 2 && O.set('helpDelay', -3) && O.helpDelay() === 0, 'held to 0..2 seconds');
  t.ok(O.set('aiDistance', 100) && O.aiDistance() === 7000 && O.set('aiDistance', 0) && O.aiDistance() === 1000 && O.set('aiDistance', 50) && O.aiDistance() === 4000, 'AI distance 1000 to 7000');
  t.ok(O.set('menuAlpha', 40) && O.menuAlpha() === 0.4 && bg().replace(/\s/g, '') === 'rgba(0,0,0,0.4)', 'Menu Transparency sets every window\'s back at once: ' + bg());
  t.ok(O.set('menuAlpha', 100) && bg().replace(/\s/g, '') === 'rgb(0,0,0)', 'at 100: solid');
  t.ok(/#wgTip\{[^}]*background:var\(--gm-background,#000\)/.test(fs.readFileSync(path.join(__dirname, '..', '..', 'src', '95_wg_play_menus.js'), 'utf8')), 'the tooltip\'s back takes it too');
  for (const k of ['helpDelay', 'menuAlpha', 'aiDistance']) w.localStorage.removeItem(O.PREFS[k][0]);

  // The Preferences page: the three sliders under the difficulty, always shown, with the game's ends.
  P.on = true; P.session = { started: true }; P._held = {};
  t.ok(O.show(), 'Options opens');
  const box = d.querySelector('[data-dlg=MenuPrefs]');
  t.ok([...box.querySelectorAll('input[type=range]')].map(e => e.dataset.opt).join() === 'difficulty,helpDelay,menuAlpha,aiDistance', 'Preferences: the difficulty, then the three sliders');
  const r = k => box.querySelector('[data-opt=' + k + ']'), ends = k => r(k).nextSibling.textContent;
  t.ok(r('helpDelay').max === '100' && r('helpDelay').value === '0' && ends('helpDelay') === 'FastSlow', 'Help Delay 0 to 100, Fast to Slow, at 0');
  t.ok(r('menuAlpha').value === '80' && ends('menuAlpha') === 'FullNone', 'Menu Transparency at 80, Full to None');
  t.ok(r('aiDistance').value === '17' && ends('aiDistance') === 'NearFar', 'AI Distance at 1/6, Near to Far: ' + r('aiDistance').value);
  r('menuAlpha').value = '25'; r('menuAlpha').oninput();
  t.ok(O.menuAlpha() === 0.25 && bg().replace(/\s/g, '') === 'rgba(0,0,0,0.25)', 'moving the slider sets the windows\' back at once');
  r('aiDistance').value = '100'; r('aiDistance').oninput();
  t.ok(O.aiDistance() === 7000, 'and the AI distance');
  O.close();
  for (const k of ['helpDelay', 'menuAlpha', 'aiDistance']) w.localStorage.removeItem(O.PREFS[k][0]);

  // The tooltip's wait.
  const el = d.createElement('div'); d.body.appendChild(el);
  M.tip(el, () => ['Hello']);
  const move = () => el.dispatchEvent(new w.MouseEvent('pointermove', { clientX: 10, clientY: 10, bubbles: true }));
  const leave = () => el.dispatchEvent(new w.MouseEvent('pointerleave', {}));
  const tipUp = () => { const x = d.getElementById('wgTip'); return !!x && !x.hidden && x.textContent === 'Hello'; };
  move();
  t.ok(tipUp(), 'no delay (the default): the tooltip shows at once');
  leave(); t.ok(!tipUp(), 'and goes when the pointer leaves');
  O.set('helpDelay', 3);                         // 0.06 s
  move();
  t.ok(!tipUp(), 'with a delay it waits');
  await sleep(20); move();
  t.ok(!tipUp(), 'a move meanwhile does not show it early');
  await sleep(90);
  t.ok(tipUp(), 'it shows once the delay is out');
  move(); t.ok(tipUp(), 'and follows the pointer after');
  leave(); move(); await sleep(15); leave(); await sleep(90);
  t.ok(!tipUp(), 'left before the delay: it never shows');
  move(); M.hideTip(); await sleep(90);
  t.ok(!tipUp(), 'hidden while waiting (a click, a window shut): the wait is dropped');
  w.localStorage.removeItem('wgPlayHelpDelay');

  // ---- the AI distance's turns, in a bare vm
  const UI = path.join(__dirname, '..', '..');
  const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 1, cancelAnimationFrame() {}, setTimeout, clearTimeout,
    localStorage: { getItem() { return null; }, setItem() {} }, document: { activeElement: null, querySelector: () => null, getElementById: () => null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: null, R: null }, unpackTables: b => b,
    Engine: { async bytes() { return new Uint8Array(0); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '73_wg_scripts.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts;
  S.say = () => {}; S.drawState = () => {}; S.redraw = () => {}; S.modelOfKey = () => null;
  S.actorDefs.set('npc', { tag: 'NPC_', stats: [100, 100, 100] });
  const at = { near: [500, 0, 0], far1: [3000, 0, 0], far2: [0, 2500, 0], fight: [5000, 0, 0], travel: [0, 0, 4000], arrest: [-4000, 0, 0] };
  for (const k of Object.keys(at)) S.actorOf({ key: k, id: 'npc', pos: at[k] }, true);
  S.posOf = o => (o && o.player ? [0, 0, 0] : (o && o.pos) || [0, 0, 0]);
  S.cellHere = () => true; S.settleActor = () => {};
  S.actors.get('fight').combat = { foe: 'player' };
  S.actors.get('travel').ai = { kind: 'travel', goal: [0, 0, 0] };
  S.actors.get('arrest')._arrest = true;
  S.actors.get('far1').ai = { kind: 'wander', range: 0, idle: [] };
  const steps = {};
  S.actorStep = (A, dt) => { (steps[A.key] = steps[A.key] || []).push(+dt.toFixed(3)); if (A.key === 'far1') A._moved = true; };
  const run = n => { for (let i = 0; i < n; i++) S.actorsFrame(0.1); };
  run(4);
  t.ok(Object.keys(at).every(k => J(steps[k]) === '[0.1,0.1,0.1,0.1]'), 'outside Play: every actor every frame (the Preview\'s): ' + J(steps));
  for (const k of Object.keys(steps)) delete steps[k];
  ctx.WgPlay = { on: true }; ctx.WgPlayOptions = { aiDistance: () => 2000 };
  run(4);
  const sum = a => +(a || []).reduce((x, y) => x + y, 0).toFixed(3);
  t.ok(J(steps.near) === '[0.1,0.1,0.1,0.1]', 'within the AI distance: every frame');
  const pair = J([J(steps.far1), J(steps.far2)].sort());
  t.ok(pair === J(['[0.1,0.2]', '[0.2,0.2]']) && S.actors.get(J(steps.far1) === '[0.1,0.2]' ? 'far1' : 'far2')._owed === 0.1, 'a wanderer and one with no package past it: every other frame, with the time missed: ' + J(steps));
  t.ok(J(steps.fight) === '[0.1,0.1,0.1,0.1]' && J(steps.travel) === '[0.1,0.1,0.1,0.1]' && J(steps.arrest) === '[0.1,0.1,0.1,0.1]', 'one fighting, travelling or arresting: every frame, however far');
  for (const k of Object.keys(steps)) delete steps[k];
  const seen = [];
  S.actorStep = (A, dt) => { if (A.key === 'far1' || A.key === 'far2') seen.push(A.key); if (A.key === 'far1') A._moved = true; };
  run(1); const first = seen.slice(); run(1);
  if (seen[1] === 'far1') run(1);                // so the last frame was not far1's turn
  t.ok(J(seen.slice(0, 2).sort()) === '["far1","far2"]' && first.length === 1, 'half of them each frame: ' + J(seen));
  t.ok(S.actors.get('far1')._moved === true, 'a frame not its turn keeps how it was moving');
  ctx.WgPlayOptions = { aiDistance: () => 7000 };
  for (const k of Object.keys(steps)) delete steps[k];
  S.actorStep = (A, dt) => { (steps[A.key] = steps[A.key] || []).push(+dt.toFixed(3)); };
  run(2);
  t.ok(sum(steps.far1) === 0.2 && steps.far1.length >= 1 && J(steps.far2) === '[0.1,0.1]', 'the slider\'s distance is the one used: ' + J(steps));
};
