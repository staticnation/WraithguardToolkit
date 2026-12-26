/* OpenMW Lua mods in Play (src/95_wg_play_lua.js, viewer-shell/PLAY_LUA.md), the page's side: what of Play's player goes
   to the scripts, what they do to it, the menus as UI modes, the activation, the skill use and the blow asked of them
   first, their save, and Play as it was with no mod on. The Lua's side is viewcore's `play_...` tests (luarun.rs).
   WG_LUA_BRIDGE: a program that answers lines `[function, argument]` with the real prelude; then `play_lua_mods.js`'s
   four small mods run on it too. */
'use strict';
const { page, sceneTables, source } = require('./harness');

const DATA = {
  items: { dagger: { t: 'WEAP', id: 'dagger', n: 'Dagger', st: 0, w: 3, v: 10, health: 400, dmg: [4, 5, 4, 5, 5, 5] }, helm: { t: 'ARMO', id: 'helm', n: 'Helm', st: 0, w: 3, v: 10, ar: 10, health: 50 },
    ring: { t: 'CLOT', id: 'ring', n: 'Ring', st: 8, w: 0.1, v: 10, ench: 'e1' }, p_heal: { t: 'ALCH', id: 'p_heal', n: 'Potion', w: 1, v: 5 } },
  ench: { e1: { type: 3, fx: [[79, -1, 0, 0, 0, 0, 5, 5]] } }, spells: { night: { type: 0, fx: [] }, sturdy: { type: 1, fx: [[90, -1, -1, 0, 0, 0, 50, 50]] } }, effects: {}, races: {},
  classes: { acrobat: { id: 'acrobat', n: 'Acrobat', major: [20], minor: [19], spec: 2 } }, signs: {}, factions: {}, skills: Object.fromEntries(Array.from({ length: 27 }, (_, i) => [i, { use: [i + 1, 2, 3, 4], attr: 3, spec: 2 }])),
  heads: {}, player: {}, gmst: { fencumbrancestrmult: 5 }, effectNames: [] };

function make(lua) {
  const cell = { kind: 'ext', gx: 0, gy: 0, name: 'Town', refs: [{ id: 'chest', key: 'c1', pos: [0, 200, 0], rot: [0, 0, 0], scale: 1 }, { id: 'rat', key: 'r1', pos: [0, 300, 0], rot: [0, 0, 0], scale: 1 }] };
  const calls = [], frames = [];
  const P = page({ modules: [],
    html: '<div id="brand"><i>x</i></div><button id="btnEditor"></button><button id="btnPlay"></button><div id="vpwrap"><canvas id="cv"></canvas></div>',
    engine: async (c, a) => {
      if (c === 'play_data') return JSON.stringify(DATA);
      if (c === 'scene_scripts') return sceneTables({ objects: {}, scripts: {}, start: [], globals: [], actors: { rat: { tag: 'CREA', items: [], stats: [20, 0, 50] }, chest: { tag: 'CONT', items: [['helm', 1]] } } });
      if (c === 'lua_run_start') { calls.push(['start', a]); return { backend: 'Lua', note: '', answer: await lua('start', a) }; }
      if (c === 'lua_run_step') { const f = JSON.parse(a.frame); frames.push(f); return lua('step', f); }
      if (c === 'lua_run_stop') { calls.push(['stop']); return {}; }
      return {};
    } });
  const { w, d } = P;
  // Two of these are strict, and a strict eval keeps its names to itself.
  for (const f of ['38_wg_cellkey', '73_wg_scripts', '74_wg_lua', '75_wg_luaui', '77_wg_ai', '92_wg_combat', '93_wg_magic', '95_wg_play', '95_wg_play_look', '95_wg_play_talk', '95_wg_play_services', '95_wg_play_fight', '95_wg_play_menus', '95_wg_play_chargen', '95_wg_play_rest', '95_wg_play_lua']) w.eval(source('src/' + f + '.js').replace(/^['"]use strict['"];/m, ''));
  w.HTMLCanvasElement.prototype.getContext = () => null;
  w.__cell = cell;
  w.eval(`var App={_scene:{origin:[0,0], cells:[__cell], centre:__cell}, R:{cam:{tx:0,ty:0,tz:116,dist:0,el:0,az:-Math.PI/2}, cv:document.getElementById('cv'), walk:true, walkSt:{ground:true}, fly:{keys:{}, vel:[0,0,0]}, thirdDist:0, pickables:[], groundZ:()=>0, _eye(){ return this.cameraEye(); },
    cameraEye(){ const c=this.cam; return [c.tx,c.ty,c.tz]; }, cameraLook(){ const c=this.cam; return [-Math.cos(c.el)*Math.cos(c.az), -Math.cos(c.el)*Math.sin(c.az), -Math.sin(c.el)]; }, pickRay(){ return null; }}};
    var VFS={read:async()=>null}; var WgWalk={st:{speed:50, athletics:30}}; var GameData={grid:new Map(), cellList(){ return []; }};
    WgScripts.say=()=>{}; WgScripts.drawState=WgScripts.drawLog=WgScripts.drawLive=WgScripts.drawWhich=WgScripts.flushScene=()=>{}; WgScripts.los=()=>true; WgScripts.on=true;`);
  return Object.assign(P, { calls, frames, A: null });
}
const STATUS = o => ({ global: 1, player: 1, local: 0, failing: [], timers: 0, play: Object.assign({ paused: false, skill: true, hit: ['r1'], activate: true, ui: true, scale: 1 }, o) });

module.exports = async (t) => {
  const J = JSON.stringify;
  let answer = [], status = {};
  const lua = async () => { const effects = answer; answer = []; return { effects, log: [], status: STATUS(status) }; };
  const { w, d, frames, calls } = make(lua);
  const S = w.WgScripts, L = w.WgPlayLua, F = w.WgPlayFight, M = w.WgMenus, Lu = w.WgLua, wait = ms => new Promise(r => setTimeout(r, ms || 0));
  S._globalsRead = true;
  await S.gather();
  const A = S.actorOf({ player: true }, true);
  Object.assign(A, { name: 'Nerev', race: 'Dark Elf', cls: 'acrobat', sex: 'm', level: 2, attr: [40, 41, 42, 43, 44, 45, 46, 47], hp: 50, mp: 40, fp: 100, max: [60, 40, 160], items: new Map([['dagger', 1], ['ring', 1], ['p_heal', 2]]), equipped: new Set(['ring', 'dagger']), spells: new Set(['night', 'sturdy']) });
  await M.load();
  F.spawned(A, null);
  A._enchDid = [['attr', 0, 5]]; A.attr[0] = 45;      // the ring's Fortify Strength, as the fight puts it on
  w.WgPlay.session = { started: true, form: {}, plan: { third: false, skills: { sneak: 30 }, attr: [40, 40, 40, 40, 40, 40, 40, 40] } };

  // ---- no mod turned on: Play as it was.
  w.WgPlay.on = true;
  t.ok((await L.begin()) === false && !calls.length, 'no mod on: no Lua is started');
  t.ok(L.stands(false, 0.1) === false && L.stands(true, 0.1) === true && L.scaled(0.1) === 0.1, 'and the world stands for the menus only');
  F.skillUse = () => {}; const uses = []; w.WgPlay.skillUse = (i, n) => uses.push([i, n]);
  F.used(20, 0); t.ok(J(uses) === '[[20,21]]', 'a skill\'s use is Play\'s: ' + J(uses));

  // ---- started: what the scripts get.
  // Play's own switches: every mod of the load order on at first (Static 2026-12-25), the Preview's kept apart.
  Lu.on = new w.Set(['scripts/preview/only.lua']); L._previewOn = null;
  await L.leave();
  Lu.scriptList = async () => [{ path: 'scripts/a/p.lua', flags: [], files: ['a.omwscripts'] }];
  t.ok(await L.begin(), 'a mod in the load order: on at first in Play, and the Lua runs');
  t.ok(Lu.on.has('scripts/a/p.lua') && Lu.on.has('@builtins') && !Lu.on.has('@mwse') && !Lu.on.has('scripts/preview/only.lua'), 'Play\'s switches, not the Preview\'s: ' + J([...Lu.on]));
  const st = calls[0][1].extra.state, p = st.play;
  t.ok(p && p.name === 'Nerev' && p.class === 'acrobat' && p.level === 2 && p.classRec.major[0] === 20 && st.actors.player.hp === 50, 'the player is there before the first script: ' + J(p).slice(0, 200));
  t.ok(J(st.actors.player.attributes[0]) === '[40,5,0]' && J(st.actors.player.attributes[1]) === '[41,0,0]', 'an enchantment is a modifier, not the base: ' + J(st.actors.player.attributes));
  t.ok(J(p.equipped) === '[[12,"ring"],[16,"dagger"]]' && p.gains[2][0] === 3 && p.capacity === 225, 'what is worn, by OpenMW\'s slots; a use\'s worth; the capacity');
  t.ok(p.fx.some(e => e[0] === 79 && e[1] === 0 && e[2] === 5 && e[3] === 'ring' && e[8] === 1) && p.fx.some(e => e[0] === 90 && e[8] === 2), 'the ring\'s effect and the ability: ' + J(p.fx));
  await Lu.frame(0.05); await Lu.frame(0.05);
  t.ok(frames.length === 2 && frames[0].objects.c1 && J(Object.keys(frames[1].play)) === '[]', 'then only what changed: ' + J(frames[1] && frames[1].play));

  // ---- what scripts change.
  const idle = async () => { while (Lu.busy) await wait(1); };
  const done = async list => { await idle(); answer = list; await Lu.frame(0.05); await wait(); };
  const tell = async () => { await idle(); await Lu.frame(0.05); };
  await done([{ k: 'plStat', key: 'player', kind: 'attributes', i: 0, f: 'base', v: 60 }, { k: 'plStat', key: 'player', kind: 'attributes', i: 1, f: 'modifier', v: 10 }, { k: 'plStat', key: 'player', kind: 'skills', i: 5, f: 'damage', v: 4 }]);
  t.ok(A.attr[0] === 65 && A.attr[1] === 51 && A.pcSkills[5] === 26, 'base under the ring, a modifier, damage: ' + J([A.attr, A.pcSkills[5]]));
  await done([]);
  { const a = frames[frames.length - 1].actors.player; t.ok(J(a.attributes[0]) === '[60,5,0]' && J(a.attributes[1]) === '[41,10,0]' && J(a.skills[5]) === '[30,0,4]', 'and read back the same: ' + J(a.attributes.slice(0, 2))); }
  await done([{ k: 'plEquip', ids: ['dagger'] }, { k: 'plLevel', f: 'progress', v: 3 }, { k: 'plProgress', i: 20, v: 0.5 }, { k: 'plCrime', v: 40 }, { k: 'plFaction', id: 'guild', rank: 2, rep: 5, out: false }, { k: 'plSpell', id: 'night', on: false }, { k: 'plSwitch', what: 'jumping', on: false }]);
  t.ok(J([...A.equipped]) === '["dagger"]' && A.levelProgress === 3 && Math.abs(A.skillXp[20] / F.requirement(A, 20) - 0.5) < 1e-9 && S.bounty() === 40 && A.factions.get('guild') === 1 && !A.spells.has('night') && w.WgChargen.off.has('jumping'), 'equipment, progress, bounty, faction, spell, a switch');
  await done([{ k: 'inv', key: 'player', id: 'dagger', n: -1 }]);
  t.ok(!A.items.has('dagger') && !A.equipped.has('dagger'), 'an item taken away is not worn');
  await done([{ k: 'plEffect', key: 'player', op: 'modify', e: 40, arg: -1, v: 30 }]);
  t.ok(w.WgMagic.mag(A, 'chameleon') === 30, 'Chameleon by a script');
  await done([{ k: 'plEffect', key: 'player', op: 'remove', e: 40, arg: -1, v: 0 }]);
  t.ok(!w.WgMagic.mag(A, 'chameleon'), 'and off');

  // ---- the menus are modes.
  await done([{ k: 'plModes', modes: ['Interface'] }]); await wait(5);
  t.ok(M.open && J(L.modes()) === '["Interface"]' && L.windows().includes('Map'), 'setMode opens Menu Mode: ' + J(L.modes()));
  await done([{ k: 'plWindow', window: 'Inventory', off: true }]);
  t.ok(!d.querySelector('[data-el=MenuInventory]') && d.querySelector('[data-el=MenuStat]') && !L.windows().includes('Inventory'), 'a window a mod draws is left out');
  status = { paused: true }; await done([]);
  t.ok(L.stands(true, 0.05) === true, 'the world stands under it');
  status = { paused: false }; await done([]); L._modeAt -= 1000;
  t.ok(L.stands(true, 0.05) === false, 'and goes on when the scripts do not pause for that mode');
  await done([{ k: 'plModes', modes: ['Journal'] }]);
  t.ok(!M.open && J(L.modes()) === '["Journal"]' && M.holds(), 'a mode Play has no window for is open for the scripts');
  { const e = new w.KeyboardEvent('keydown', { code: 'Escape', bubbles: true, cancelable: true }); w.document.body.dispatchEvent(e); }
  t.ok(!L.modes().length && !M.holds(), 'Esc shuts it');
  M.show(); await wait(5); await tell();
  t.ok(J(frames[frames.length - 1].play.modes) === '["Interface"]', 'a menu the player opens is told');
  L._sent.set('modes', '[]'); L.setModes([]);
  t.ok(M.open, 'a mode list worked out before it opened leaves it');
  await tell();
  M.close();

  // ---- keys and buttons by what they mean in Play.
  w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true }));
  w.document.getElementById('cv').dispatchEvent(new w.MouseEvent('pointerdown', { button: 0, buttons: 1, bubbles: true }));
  w.document.getElementById('cv').dispatchEvent(new w.WheelEvent('wheel', { deltaY: -100, bubbles: true }));
  await tell();
  { const q = frames[frames.length - 1].play; t.ok(q.actions.includes(7) && q.actions.includes(10) && q.held.includes(7) && J(q.mouse) === '[[1,true]]' && J(q.wheel) === '[1,0]' && q.buttons[0] === 1, 'forward, use, the wheel: ' + J(q)); }
  w.document.getElementById('cv').dispatchEvent(new w.MouseEvent('pointerup', { button: 0, bubbles: true }));
  F.release();
  await done([{ k: 'plOver', move: true, combat: true, ui: true }, { k: 'plControls', c: { m: -1, s: 0, run: true, move: true } }]);
  t.ok(w.App.R.fly.keys.S === true && !w.App.R.fly.keys.W && w.WgPlay.walking() === false && w.WgPlay.keyHook({ code: 'KeyW', type: 'keydown' }) === null, 'a script walks the player backward, running');
  t.ok(F.toggle() === false && (await M.toggle()) === false && !M.open, 'its overrides hold the fight\'s and the menus\' keys');
  await done([{ k: 'plControls', c: { m: 0, s: 0, use: false, move: false } }]);
  t.ok(!w.App.R.fly.keys.S && L.ctl, 'the keys it held are let go when only its other controls stay');
  await done([{ k: 'plOver' }, { k: 'plControls', c: false }]);
  t.ok(!w.App.R.fly.keys.S && w.WgPlay.keyHook({ code: 'KeyW', type: 'keydown' }) === 'W', 'and let go');

  // ---- asked first: a skill's use, a blow, an activation.
  uses.length = 0; F.used(20, 0, 2); await tell();
  t.ok(!uses.length && J(frames[frames.length - 1].play.events) === '[{"e":"skill","i":20,"use":0,"scale":2}]', 'a skill\'s use goes to the scripts: ' + J(frames[frames.length - 1].play.events));
  const R = S.actorOf({ key: 'r1', id: 'rat' }, true); R.hp = 20;
  L.blow(A, R, { about: { source: 'melee' } }, () => S.hurt(R, 8, A, null));
  t.ok(R.hp === 20, 'a blow a mod watches waits');
  await tell();
  const hit = frames[frames.length - 1].play.events.find(e => e.e === 'hit');
  await done([{ k: 'plHit', id: hit.id, key: 'r1', by: 'player', hit: true, hp: 4 }]);
  t.ok(R.hp === 16 && R.enemies.length === 1, 'and lands as the mod left it: ' + R.hp);
  L.blow(A, R, { about: {} }, () => S.hurt(R, 3, A, null)); [...L._blows.values()][0].t -= 5000; L.tick();
  t.ok(R.hp === 13, 'one the scripts never answered lands anyway');
  // MWSE's report-only events (luaplay.lua `MW_BUILD`): sent only for the names a running MWSE mod registered.
  { const was = status; status = Object.assign({}, was || {}, { mwse: ['damaged', 'exerciseSkill'] }); await done([]);
    S.hurt(R, 2, A, null); F.used(20, 0, 2); await tell();
    const ev = frames[frames.length - 1].play.events.filter(e => e.e === 'mw');
    t.ok(ev.some(e => e.n === 'damaged' && e.key === 'r1' && e.by === 'player' && e.hp === 2) && ev.some(e => e.n === 'exerciseSkill' && e.i === 20) && !ev.some(e => e.n === 'death'),
      'MWSE hears the damage and the skill use it asked for, nothing else: ' + J(ev));
    status = was; await done([]); }
  let opened = 0; M.activate = () => { opened++; return true; }; F.activateHook = () => false;
  w.App.R.pickRay = () => ({ t: 50, obj: { refKey: 'c1', id: 'chest' } });
  w.WgPlay.activate(); t.ok(opened === 0, 'an activation is asked first'); await tell();
  t.ok(J(frames[frames.length - 1].activations) === '[{"key":"c1","by":"player"}]', 'told to the scripts');
  await done([{ k: 'activate', key: 'c1', by: 'player' }]);
  t.ok(opened === 1, 'and done when they let it');

  // ---- a raise with its source, and the services' uses, go to the scripts when OpenMW's skill scripts answer.
  status = { raise: true }; await done([]);
  { const was = A.pcSkills[8], ev = () => frames[frames.length - 1].play.events || [];
    t.ok(w.WgPlaySvc.trainPoint(A, 8, A.pcSkills, { attribute: 4 }) === null && A.pcSkills[8] === was, 'a trainer\'s point is the scripts\'');
    uses.length = 0; w.WgPlaySvc.useSkill(25, 3, 1, 1); w.WgPlaySvc.useSkill(24, 2, 0, 0.5);
    t.ok(w.WgTalk.jailSkills(A, { skills: A.pcSkills.map(v => v + 1), gains: [18], drawn: [18, 0] }) === null && A.pcSkills[8] === was, 'and a sentence\'s days');
    await tell();
    t.ok(!uses.length && J(ev()) === J([{ e: 'raise', i: 8, source: 'trainer' }, { e: 'skill', i: 25, use: 1, scale: 1 }, { e: 'skill', i: 24, use: 0, scale: 0.5 }, { e: 'raise', i: 18, source: 'jail' }, { e: 'raise', i: 0, source: 'jail' }]),
      'as I.SkillProgression has them: ' + J(ev()));
    status = { raise: false }; await done([]);
    const sec = A.pcSkills[18];
    t.ok(w.WgTalk.jailSkills(A, { skills: A.pcSkills.map((v, i) => i === 18 ? v + 1 : v), gains: [], drawn: [18] }) === true && A.pcSkills[18] === sec + 1, 'without them a sentence is Play\'s: ' + A.pcSkills[18]);
    status = {}; await done([]); }

  // ---- OpenMW's window ids, the Jail and Loading modes.
  t.ok(J(L.windowsOf('Rest')) === '["WaitDialog"]' && J(L.windowsOf('LevelUp')) === '["LevelUpDialog"]' && !L.windowsOf('ChargenRace').length && J(L.windowsOf('Dialogue')) === '["Dialogue"]', 'a mode\'s windows by OpenMW\'s ids');
  L._jail = 1; t.ok(L.modes().includes('Jail') && L.windows().includes('JailScreen'), 'a sentence served is the Jail mode'); L._jail = 0;
  { const was = w.WgPlay.loadingScreen; w.WgPlay.loadingScreen = () => true;
    t.ok(J(L.modes()) === '["Loading"]' && !L.windows().length, 'a load screen is the Loading mode, with no window: ' + J(L.modes()));
    w.WgPlay.loadingScreen = was; }

  // ---- each copy of a kind its own object: the rows, and what the scripts do to one.
  A.items.set('dagger', 3); A.equipped.add('dagger'); A._spare = new Map([['dagger', [{ c: 100 }]]]);
  { const rows = L.copies(A).dagger || [];
    t.ok(rows.length === 3 && rows[0][0] === 'w' && rows[0][4] === 1 && J(rows[1]) === '["0",1,100,null,0]' && rows[2][0] === 'f' && rows[2][1] === 1, 'one row a copy that differs: ' + J(rows));
    t.ok(!L.copies(A).ring && !L.copies(A).p_heal, 'a kind whose copies are alike is left out'); }
  await done([{ k: 'plCond', id: 'dagger', v: 50, at: '0' }]);
  t.ok(A._spare.get('dagger')[0].c === 50 && A.items.get('dagger') === 3, 'that copy\'s condition: ' + J([...A._spare]));
  await done([{ k: 'plMove', from: 'player', to: 'c1', id: 'dagger', n: 1, at: '0' }]);
  { const C = S.actorOf(Lu.thing('c1'), true); t.ok(A.items.get('dagger') === 2 && C.items.get('dagger') === 1 && !(A._spare.get('dagger') || []).length && J(C._spare.get('dagger')) === '[{"c":50}]', 'moved with it: ' + J([...(C._spare || [])])); }
  await done([{ k: 'inv', key: 'player', id: 'dagger', n: -1, at: 'f' }]);
  t.ok(A.items.get('dagger') === 1 && A.equipped.has('dagger'), 'the copy taken is that one, not the one in use');
  A.items.delete('dagger'); A.equipped.delete('dagger'); A._spare = null;

  // ---- god mode, and a merchant's gold set before it has traded.
  await done([{ k: 'debug', what: 'god', on: true }, { k: 'plGold', key: 'r1', v: 77 }]);
  { const hp = A.hp; S.hurt(A, 9, R, null); t.ok(A.hp === hp, 'nothing hurts the player in god mode'); }
  await tell(); t.ok(frames.some(f => f.actors && f.actors.r1 && f.actors.r1.gold === 77), 'the gold reads back');
  w.WgPlaySvc.who = { A: R, id: 'rat' }; w.WgPlaySvc.data = { speaker: { gold: 5 } };
  t.ok(w.WgPlaySvc.merchant().gold === 77, 'and is what it trades with');
  await done([{ k: 'debug', what: 'god', on: false }]);

  // ---- the player moved, the save, leaving.
  await done([{ k: 'plTeleport', cell: '', pos: [500, 600, 10], rz: 0 }]); await tell();
  t.ok(w.App.R.cam.tx === 500 && frames.some(f => f.play && (f.play.events || []).some(e => e.e === 'teleported')), 'moved at once in a square that is drawn');
  w.localStorage.setItem('wgPlaySession', '{}');
  const kept = L.save(); answer = [{ k: 'plSaved', data: { scripts: { 'player|a': { v: 3 } } } }]; await kept;
  t.ok(frames[frames.length - 1].play.save || frames.some(f => f.play && f.play.save), 'the scripts are asked to save');
  t.ok(JSON.parse(w.localStorage.getItem('wgPlayLua')).data.scripts['player|a'].v === 3, 'and it is kept');
  L.saved = null; calls.length = 0; await L.begin();
  { const s = calls.find(c => c[0] === 'start'); t.ok(s && s[1].extra.state.saved && s[1].extra.state.play.newGame === false, 'and given back'); }
  A.name = 'Another'; calls.length = 0; await L.begin();
  t.ok(!calls.find(c => c[0] === 'start')[1].extra.state.saved, 'not to another character');
  t.ok(L.FIDELITY === undefined && w.WgPlay.FIDELITY.some(x => /OpenMW Lua mods run in Play/.test(x)) && !w.WgPlay.FIDELITY.some(x => /stubs/.test(x)), 'the Fidelity card says so');
  await done([{ k: 'plCam', fov: 0.5 }]); L.reset();
  t.ok(!w.App.R.fovY || w.App.R.fovY() !== 0.5, 'a restart gives the field of view back');
  S.locks.set('c1', 40); Lu.FX.lock.call(Lu, { key: 'c1', level: 0 });
  t.ok(!S.lockState({ key: 'c1' }).locked && S.lockState({ key: 'c1' }).level === 40, 'an unlock keeps the level');
  L.reset(); L.live = false; L.unlisten(); await Lu.stop();

  // ---- Play's Lua mods panel: its own switches, and one tick box for all of them.
  Lu.keepOn = null; Lu.on = new w.Set(); w.localStorage.removeItem('wgPlayLuaOff'); L._offs = null;
  Lu.withNeeds = async (ps) => [ps, []];
  Lu.scriptList = async () => [{ path: 'scripts/a/p.lua', flags: [], files: ['a.omwscripts'] }, { path: 'scripts/b/q.lua', flags: [], files: ['b.omwscripts'] }];
  const box = d.createElement('div'); d.body.appendChild(box);
  await L.drawPanel(box);
  const all = () => box.querySelector('[data-el=wgPlayModsAll] input');
  t.ok(all() && all().checked && !L.isOff('scripts/b/q.lua') && L.isOff('@mwse'), 'at first every mod is on and the All box is ticked; MWSE\'s is off');
  all().checked = false; all().onchange(); await wait(); await wait();
  t.ok(L.isOff('scripts/a/p.lua') && L.isOff('scripts/b/q.lua') && L.isOff('@builtins') && !Lu.on.size && J(JSON.parse(w.localStorage.getItem('wgPlayLuaOff')).sort()) === J(['@builtins', '@mwse', 'scripts/a/p.lua', 'scripts/b/q.lua']),
    'All off: every switch off, kept as Play\'s, the Preview\'s untouched');
  await L.drawPanel(box);
  const rows = [...box.querySelectorAll('label input')];
  rows[2].checked = true; rows[2].onchange(); await wait(); await wait();
  t.ok(!L.isOff('scripts/a/p.lua') && all().indeterminate, 'one mod on: the All box shows some');
  all().checked = true; all().onchange(); await wait(); await wait();
  t.ok(!L.isOff('scripts/b/q.lua') && !L.isOff('@builtins') && all().checked && L.isOff('@mwse'), 'All on: every mod and OpenMW\'s own scripts on, MWSE\'s left as it was');
  box.remove();
};
module.exports.make = make;
