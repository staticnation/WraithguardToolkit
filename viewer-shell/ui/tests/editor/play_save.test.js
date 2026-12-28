/* Play's saves and its clean restart (src/95_wg_play_save.js; PLAY_PLAN.md P5, Static 2026-12-24): the codec keeps Maps,
   Sets, typed arrays, numbers JSON cannot hold, keys that begin with $, shared objects and cycles, and leaves out functions,
   class instances and the scene's references; a session gathered from the real Scripts (73_wg_scripts.js) comes back
   through JSON with its globals, journal, script locals, disabled, moved and placed references, actors (an actor's
   `move.items` still its `items`, its fight sheet's attributes still its own, an enemy still the other actor, its item
   weights a function again), spawns, merchants, doors, the Mark and quick keys; `wipe` ends the session cleanly; `load`
   puts the world in the Scripts before the cell is loaded, turns them on, stands the player where the save has it and
   gives the Lua mods what they saved; the slots without IndexedDB, newest first; QuickSave and QuickLoad on their keys;
   saving refused while dead or in dialogue; an import checked; the map's own save and restore (95_wg_play_map.js); the
   main menu's Save and Load wired to the lists (95_wg_play_options.js); and the file's place in ORDER. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const J = JSON.stringify;
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, 0], scale: 1 });
  const cells = [{ kind: 'int', name: 'Seyda Neen, Census Office', refs: [ref('guard', 'g1', [0, 0, 0]), ref('rat', 'r1', [500, 0, 0]), ref('lamp', 'l1', [10, 10, 10])] }];
  const store = new Map();
  const calls = [];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, NaN, isFinite, Date, Uint16Array, Uint8ClampedArray, Float32Array, ArrayBuffer,
    btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'),
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => { f(); return 0; }, clearTimeout() {},
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    document: { activeElement: null, getElementById: () => null, createElement: () => ({ style: {}, appendChild() {} }), body: { appendChild() {} } },
    $: () => null, escHtml: s => String(s), schedulePreview() { calls.push('schedule'); }, toast(m) { calls.push('toast:' + m); },
    App: { _scene: { origin: [0, 0], cells, centre: cells[0] }, hour: 9, setHour(h) { this.hour = h; calls.push('hour:' + h); }, R: { thirdDist: 0, cam: { tx: 100, ty: 200, tz: 316, dist: 1, el: 0, az: 0 }, cameraLook: () => [0, 1, 0], pickables: [] } },
    Sky: { WEATHERS: ['Clear', 'Cloudy', 'Foggy'], weather: 'Cloudy', next: null, blend: 0, setImmediate(i) { this.weather = this.WEATHERS[i]; calls.push('weather:' + this.weather); } },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '73_wg_scripts.js', '95_wg_play_map.js', '95_wg_play_save.js'].map(src).join('\n'), ctx);
  const S = ctx.WgScripts, V = ctx.WgPlaySave, Mp = ctx.WgPlayMap;
  for (const k of ['say', 'drawState', 'drawLog', 'drawMsg', 'drawWhich', 'fade', 'panel']) S[k] = () => {};
  S.gather = async () => {}; S._el = { hidden: true, querySelector: () => null };

  // ---- the codec
  {
    const shared = { n: 1 }, a = { shared, list: [shared], m: new Map([['k', shared], [2, new Set(['x', shared])]]), inf: Infinity, nan: NaN,
      u16: Uint16Array.from([1, 2, 65535]), $odd: 'dollar', fn: () => 1, date: new Date(5) };
    a.self = a;
    const sceneRef = { key: 'g1' };
    a.ref = sceneRef; a.refs = [sceneRef, 3];
    class Thing {}
    a.inst = new Thing();
    const enc = V.encode(a, { skip: v => (v === sceneRef ? 'drop' : null) });
    const d = V.decode(JSON.parse(J(enc)));
    t.ok(d.self === d, 'a cycle comes back as itself');
    t.ok(d.shared === d.list[0] && d.shared === d.m.get('k') && [...d.m.get(2)][1] === d.shared, 'a shared object stays one object across an array, a Map and a Set');
    t.ok(d.m instanceof ctx.Map && d.m.get(2) instanceof ctx.Set, 'Maps and Sets come back as Maps and Sets');
    t.ok(d.inf === Infinity && Number.isNaN(d.nan), 'Infinity and NaN kept');
    t.ok(d.u16 instanceof ctx.Uint16Array && d.u16[2] === 65535, 'a typed array kept with its type');
    t.ok(d.$odd === 'dollar', 'a key that begins with $ kept');
    t.ok(!('fn' in d) && !('inst' in d) && !('ref' in d), 'a function, a class instance and a dropped scene reference are left out');
    t.ok(J(d.refs) === J([null, 3]), 'a dropped one in an array leaves its place empty');
    t.ok(d.date instanceof ctx.Date && d.date.getTime() === 5, 'a date kept');
    const r = V.decode(V.encode({ x: sceneRef }, { skip: v => (v === sceneRef ? { key: 'g1' } : null) }), { ref: q => ({ found: q.key }) });
    t.ok(r.x.found === 'g1', 'a scene reference by key is found again through `ref`');
  }

  // ---- a session from the real Scripts
  const say = [];
  ctx.WgPlay = {
    on: true, session: { started: true, form: { name: 'Nerevar' }, plan: { name: 'Nerevar', newGame: true }, mark: { cell: 'x', pos: [1, 2, 3] }, quick: [null, 'item:a'] },
    _doors: new Map(), _asides: new Map(), _npcAsked: new Set(), _alwaysRun: true,
    walkValues() { return { speed: 60 }; }, say(x) { say.push(x); }, loadingScreen() { return false; }, inWorld() { return true; },
    stop() { calls.push('play.stop'); }, loading() {}, saveSession() { calls.push('saveSession'); },
    async loadCell(spec, pos) { calls.push('loadCell:' + spec + '@' + pos.join(',') + ':on=' + S.on + ':disabled=' + S.disabled.has('l1')); return true; },
    async standing() { return true; }, place(p) { calls.push('place:' + p.pos.join(',') + ':' + p.rot + ':' + p.third); return true; },
    hud() { calls.push('hud'); }, begin() { calls.push('begin'); }, leave() {},
  };
  ctx.WgPlaySpawn = { defOf() { return null; }, made() {}, points: new Map([['lev1', 'scr:1']]), rolls: new Map([['scr:1', { got: ['iron dagger'] }]]), kept: new Map(), states: new Map(), forget() { this.points.clear(); this.rolls.clear(); calls.push('spawn.forget'); } };
  ctx.WgPlaySvc = { merchants: new Map() };
  ctx.WgPlayCraft = { made: { items: { wg_alch_1: { n: 'Potion' } }, spells: {}, ench: {} }, save() { return JSON.parse(J(this.made)); }, load(m) { this.loaded = m; } };
  ctx.WgPlayFight = { _noTrap: new Set(['door1']), _panel: null, reset() { calls.push('fight.reset'); S.reset(false); } };
  ctx.WgTalk = { open: false, _known: new Set(['background']), known() { return this._known; }, forget() { this._known = new Set(); }, close() { calls.push('talk.close'); } };
  ctx.WgPlayBooks = { read: new Set(['bk_a']), forget() { this.read.clear(); } };
  ctx.WgChargen = { off: new Set(['rest']), menu: null, reset() { this.off.clear(); calls.push('chargen.reset'); } };
  ctx.WgMenus = { allowed: { stats: true, magic: false }, _dlg: [], end() { calls.push('menus.end'); }, undialog() {}, word: (k, d) => d };
  ctx.WgPlayLua = { saved: { name: 'Nerevar', data: { mod: 1 } }, SAVE: 'wgPlayLua', running: () => false, reset() {}, forget() { this.saved = null; } };
  ctx.WgWalk = { st: {}, keep() {} };

  S.on = true;
  S.state.globals.set('chargenstate', { name: 'CharGenState', kind: 's', v: -1 });
  S.state.journal.set('a1_1_findspymaster', 10);
  S.state.day = 20;
  S.inst.set('l1', { key: 'l1', id: 'lamp', script: 'lampscript', locals: new Map([['state', { kind: 's', v: 2 }]]), cell: 'seyda neen, census office', _ref: cells[0].refs[2] });
  S.globalRun.set('main', { script: 'main', locals: new Map([['x', { kind: 'f', v: 1.5 }]]), key: 'global:main', resume: [1, 2] });
  S.disabled.add('l1'); S.moved.set('r1', { pos: [600, 0, 0] });
  S.placed.push({ id: 'rat', key: 'scr:1', pos: [9, 9, 9], rot: [0, 0, 0], cell: 'seyda neen, census office' });
  S.actorDefs.set('guard', { tag: 'NPC_', stats: [80, 10, 200, 5, 60], items: [['iron dagger', 1]] });
  S.actorDefs.set('rat', { tag: 'CREA', stats: [10, 0, 50] });
  const G = S.actorOf({ key: 'g1', id: 'guard', ref: cells[0].refs[0] }, true), Rt = S.actorOf({ key: 'r1', id: 'rat', ref: cells[0].refs[1] }, true);
  const P = S.actorOf({ player: true }, true);
  P.name = 'Nerevar'; P.attr = [50, 50, 50, 50, 50, 50, 50, 50]; P.fight.sheet = { attrs: P.attr }; P.items.set('gold_001', 25); P.equipped = new Set(['iron dagger']);
  G.hp = 33; G.enemies = [Rt]; Rt.combat = { target: G };
  t.ok(G.move.items === G.items && typeof G.move.itemWeight === 'function', 'before: an actor\'s burden reads its own inventory');
  ctx.WgPlaySvc.merchants.set('g1', { id: 'guard', stock: G.items, items: G.items, gold: 40 });
  ctx.WgPlay._doors.set('d1', { t: S.inst.get('l1'), a: 0.5, dir: 1 });

  t.ok(V.whyNot() === '', 'a started session may be saved');
  const rec = await V.snapshot('s1', 'First');
  t.ok(rec && rec.format === 'wraithguard-play-save' && rec.version === 1, 'the save names its format and version');
  t.ok(rec.where.cell === 'int:Seyda Neen, Census Office' && rec.where.interior && rec.where.pos.length === 3, 'where: the interior and the position');
  t.ok(rec.meta.player === 'Nerevar' && rec.meta.day === 20 && rec.meta.cell === 'Seyda Neen, Census Office', 'the list\'s meta: player, day, cell');
  t.ok(rec.lua && rec.lua.data.mod === 1, 'what the Lua mods saved goes with it');
  const text = J(rec);
  t.ok(!text.includes('"_ref"') && !/"refs":\[\{"id":"guard"/.test(text), 'the scene\'s references are not written');

  // ---- wipe: a clean end
  ctx.WgPlay._card = { hidden: false };
  store.set('wgPlaySession', '{}');
  V.wipe();
  t.ok(ctx.WgPlay.session === null && ctx.WgPlay._card.hidden, 'wipe: no session, the card hidden');
  t.ok(S.actors.size === 0 && S.inst.size === 0 && S.globalRun.size === 0 && S.state.globals.size === 0 && S.placed.length === 0 && !S.on, 'wipe: the Scripts\' world is reset and off');
  t.ok(!store.has('wgPlaySession'), 'wipe: the kept partial session is forgotten');
  t.ok(['play.stop', 'fight.reset', 'chargen.reset', 'menus.end', 'spawn.forget', 'talk.close'].every(c => calls.includes(c)), 'wipe: Play\'s loops, the fight, character creation, the menus, the spawns and the dialogue are ended');
  t.ok(ctx.WgPlaySvc.merchants.size === 0 && ctx.WgPlayBooks.read.size === 0 && ctx.WgTalk._known.size === 0 && ctx.WgPlayLua.saved === null && ctx.WgPlay._doors.size === 0, 'wipe: merchants, books, topics, the Lua\'s save and the doors forgotten');

  // ---- load
  calls.length = 0;
  const ok = await V.load(JSON.parse(text));
  t.ok(ok, 'the save loads');
  const lc = calls.find(c => c.startsWith('loadCell:'));
  t.ok(lc === 'loadCell:int:Seyda Neen, Census Office@' + rec.where.pos.join(',') + ':on=true:disabled=true', 'the cell is loaded with the save\'s world in the Scripts and the Scripts on (overlay): ' + lc);
  t.ok(calls.indexOf('hud') > calls.indexOf(lc) && calls.indexOf('begin') > calls.indexOf('hud') && calls.some(c => c.startsWith('place:')), 'then the player is placed, the HUD shown and Play begun');
  const P2 = S.actors.get('player'), G2 = S.actors.get('g1'), R2 = S.actors.get('r1');
  t.ok(S.state.globals.get('chargenstate').v === -1 && S.state.journal.get('a1_1_findspymaster') === 10 && S.state.day === 20, 'globals, journal and date back');
  t.ok(S.inst.get('l1').locals.get('state').v === 2 && !('_ref' in S.inst.get('l1')), 'a script instance\'s locals back, its scene reference found again by key');
  t.ok(S.globalRun.get('main').locals.get('x').v === 1.5 && S.globalRun.get('main').resume === null, 'a global script\'s locals back, starting its block again');
  t.ok(S.disabled.has('l1') && S.moved.get('r1').pos[0] === 600 && S.placed[0].key === 'scr:1', 'disabled, moved and placed back');
  t.ok(S._globalsRead === true, 'the load order\'s start scripts are not started again');
  t.ok(G2.hp === 33 && G2.items.get('iron dagger') === 1 && P2.items.get('gold_001') === 25 && P2.equipped.has('iron dagger'), 'actors\' health and inventories back');
  t.ok(G2.move.items === G2.items && typeof G2.move.itemWeight === 'function', 'an actor\'s burden reads its own inventory again');
  t.ok(G2.enemies[0] === R2 && R2.combat.target === G2, 'an enemy is the other actor itself');
  t.ok(P2.fight.sheet.attrs === P2.attr && P2.t.player === true, 'the player\'s sheet holds its own attributes, its target is the player');
  t.ok(G2.t.key === 'g1' && !('ref' in G2.t), 'an actor\'s reference is by key');
  t.ok(ctx.WgPlaySvc.merchants.get('g1').stock === G2.items, 'a merchant\'s stock is the actor\'s inventory again');
  t.ok(ctx.WgPlaySpawn.points.get('lev1') === 'scr:1' && ctx.WgPlaySpawn.rolls.get('scr:1').got[0] === 'iron dagger', 'the spawns back');
  const sess = ctx.WgPlay.session;
  t.ok(sess.started && sess.mark.pos[2] === 3 && sess.quick[1] === 'item:a' && sess.plan.newGame === false && sess.luaBegun, 'the session: Mark, quick keys, no new game\'s start for the Lua');
  t.ok(ctx.WgPlay._doors.get('d1').t === S.inst.get('l1') && ctx.WgPlay._doors.get('d1').dir === 0, 'a door\'s angle back, standing still');
  t.ok(ctx.WgPlayBooks.read.has('bk_a') && ctx.WgTalk._known.has('background') && ctx.WgPlayFight._noTrap.has('door1'), 'books, topics and disarmed traps back');
  t.ok(ctx.WgChargen.off.has('rest') && ctx.WgMenus.allowed.magic === false, 'character creation\'s switches back');
  t.ok(ctx.WgPlayCraft.loaded && ctx.WgPlayCraft.loaded.items.wg_alch_1.n === 'Potion', 'the made records back');
  t.ok(calls.includes('hour:9') && calls.includes('weather:Cloudy'), 'the hour and the weather back');
  t.ok(ctx.WgPlayLua.saved && ctx.WgPlayLua.saved.data.mod === 1, 'the Lua mods get what they saved');
  t.ok(ctx.WgPlay._alwaysRun === true && ctx.WgWalk.st.speed === 60, 'Always Run and the walking body back');
  t.ok(!(await V.load({ format: 'other' })), 'a record of another format is refused');

  // ---- the slots (no IndexedDB here: in memory), newest first
  await V.put(rec);
  const r2 = JSON.parse(text); r2.meta = Object.assign({}, r2.meta, { slot: 's2', name: 'Second', made: '2999-01-01T00:00:00.000Z' });
  await V.put(r2);
  const l = await V.list();
  t.ok(l.length === 2 && l[0].slot === 's2' && l[1].slot === 's1', 'the list, newest first');
  t.ok((await V.get('s1')).meta.name === 'First', 'a slot read back whole');
  await V.remove('s2');
  t.ok((await V.list()).length === 1 && !(await V.get('s2')), 'a slot deleted');

  // ---- refusals, QuickSave and QuickLoad
  ctx.WgTalk.open = true; t.ok(V.whyNot() === 'dialogue', 'no save in dialogue'); ctx.WgTalk.open = false;
  P2.dead = true; t.ok(V.whyNot() === 'dead' && !(await V.quickSave()), 'no save when dead');
  t.ok(say.includes('You cannot save the game right now.'), 'and a line says so'); P2.dead = false;
  const e = { repeat: false, preventDefault() { this.stopped = true; } };
  t.ok(V.key(['quickSave'], e) && e.stopped, 'QuickSave\'s key is taken');
  await new Promise(r => setImmediate(r));
  t.ok(await V.get(V.QUICK), 'QuickSave writes the quicksave slot');
  t.ok(say.includes('Saving...') && (await V.get(V.QUICK)).meta.name === 'Quicksave', 'and says it is saving (sNotifyMessage4), under the game\'s name');
  S.state.globals.get('chargenstate').v = 10;
  t.ok(V.whyNot() === 'chargen', 'no save before character creation is over (CharGenState -1)');
  S.state.globals.get('chargenstate').v = -1;
  ctx.WgPlayOptions = { quickSaveRest: () => false };
  t.ok(!(await V.restSave()) && !(await V.get(V.AUTO)), 'a rest writes no Autosave with Quick save off');
  ctx.WgPlayOptions = { quickSaveRest: () => true };
  t.ok(await V.restSave() && (await V.get(V.AUTO)).meta.name === 'Autosave', 'and one with it on');
  await V.remove(V.AUTO); delete ctx.WgPlayOptions;
  calls.length = 0;
  t.ok(await V.quickLoad() && calls.some(c => c.startsWith('loadCell:')), 'QuickLoad loads it');
  await V.remove(V.QUICK); say.length = 0;
  t.ok(!(await V.quickLoad()) && !say.length, 'QuickLoad with no quicksave does nothing, as the game');

  // ---- an import
  t.ok(V.importText('not json') === null && V.importText(J({ format: 'x' })) === null, 'an import that is not a save is refused');
  const imp = V.importText(text);
  t.ok(imp && imp.meta.slot !== 's1' && imp.meta.name === 'First', 'an import is a new slot with the save\'s name');

  // ---- the map's own save and restore
  Mp.seen.set('0,0', Uint16Array.from(new Array(16).fill(3))); Mp.marked.add('0,0'); Mp.notes.set('0,0', [{ u: 1, v: 2, text: 'hi' }]);
  const mv = J(Mp.save());
  Mp.forget();
  t.ok(Mp.seen.size === 0, 'the map forgotten');
  Mp.restore(JSON.parse(mv));
  t.ok(Mp.seen.get('0,0')[5] === 3 && Mp.marked.has('0,0') && Mp.notes.get('0,0')[0].text === 'hi', 'the map back from its save');

  // ---- the main menu's Save and Load (95_wg_play_options.js)
  const ox = { console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, WgMenus: { _dlg: [], undialog() {} }, WgChargen: { newGame() {} }, WgPlay: {} };
  vm.createContext(ox);
  vm.runInContext(src('95_wg_play_options.js'), ox);
  const O = ox.WgPlayOptions;
  t.ok(O.mainOff('save') !== '' && O.mainOff('load') !== '', 'without the saves file Save and Load stay off');
  const asked = [];
  ox.WgPlaySave = { whyNot: () => '', saveMenu() { asked.push('save'); return true; }, loadMenu() { asked.push('load'); return true; } };
  t.ok(O.mainOff('save') === '' && O.mainOff('load') === '', 'with it they are on');
  O.mainPick('save'); O.mainPick('load');
  t.ok(J(asked) === J(['save', 'load']), 'Save and Load open the save and load lists');
  ox.WgPlaySave.whyNot = () => 'dead';
  t.ok(/dead/.test(O.mainOff('save')) && O.mainOff('load') === '', 'Save is off when the game may not save; Load stays on');
  t.ok(O.hides('save') && O.hides('return') && O.hides('credits') && !O.hides('new'), 'the dead see no Save and no Return, and no game shows Credits');
  ox.WgPlaySave.whyNot = () => ''; ox.WgMenus.open = true;
  t.ok(O.hides('save') && !O.hides('return'), 'over Menu Mode the main menu has no Save');
  ox.WgMenus.open = false; t.ok(!O.hides('save'), 'and has it in the world');

  // ---- assembled in the page: after Options, before 11_events.js
  const order = fs.readFileSync(path.join(UI, 'ORDER'), 'utf8').split(/\r?\n/).map(x => x.trim());
  t.ok(order.indexOf('95_wg_play_save.js') > order.indexOf('95_wg_play_options.js') && order.indexOf('95_wg_play_save.js') < order.indexOf('11_events.js'), 'assembled after Options, before 11_events.js');
};
