/* Play (src/95_wg_play.js, PLAY_PLAN.md P1): the game's key map and its packed registry form, the collision rules
   (46 degrees, a 32 unit step), a door's plan, the start form's defaults, the HUD bars, the tab (off until Setup turns
   it on, no body class left behind) and the walking body's key hook. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/95_wg_play.js'], html: '<div id="brand"><i>Cell Preview</i></div><button id="btnEditor"></button><div id="vpwrap"></div><div id="suExtra"></div>' });
  const P = w.WgPlay;
  const J = JSON.stringify;

  // In the assembled page: 11_events.js closes the page's script, so Play comes before it.
  const order = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'ORDER'), 'utf8').split(/\r?\n/).map(l => l.trim());
  t.ok(order.indexOf('95_wg_play.js') > 0 && order.indexOf('95_wg_play.js') < order.indexOf('11_events.js'), '95_wg_play.js is assembled before 11_events.js');

  // ---- keys: 34 actions, the game's defaults, the registry's packing.
  t.ok(P.ACTIONS.length === 34 && new Set(P.ACTIONS.map(a => a[1])).size === 34, '34 actions, one id each');
  const m = P.keymap({});
  const want = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', activate: 'Space', readyItem: 'KeyF', readyMagic: 'KeyR', sneak: 'ControlLeft', run: 'ShiftLeft',
    alwaysRun: 'CapsLock', autoRun: 'KeyQ', jump: 'KeyE', pov: 'Tab', journal: 'KeyJ', rest: 'KeyT', quickMenu: 'F1', quickSave: 'F5', quickLoad: 'F9', quick1: 'Digit1', quick10: 'Digit0' };
  for (const [a, c] of Object.entries(want)) t.ok(P.codeOf(a, m) === c, a + ' is ' + c + ', got ' + P.codeOf(a, m));
  t.ok(P.mouseOf('use', m) === 0 && P.mouseOf('menu', m) === 1 && P.codeOf('use', m) === null, 'Use and Menu Mode are mouse buttons');
  t.ok(J(P.actionsFor('KeyE', m)) === '["jump"]' && J(P.actionsFor('KeyL', m)) === '[]', 'a key to its actions');
  t.ok(P.codeOf('jump', P.keymap({ jump: [0, 0x39] })) === 'Space', 'a rebinding is laid over the defaults');
  t.ok(P.label([0, 0x3a]) === 'Caps Lock' && P.label([1, 0]) === 'Left Mouse' && P.label([0, -1]) === 'none', 'what a person reads');
  const dw = P.pack({ dev: 0, code: 0x39 }, { dev: 2, code: 0 });
  t.ok(dw === 0x013a0301, 'packed high to low: ' + dw.toString(16));
  const u = P.unpack(dw);
  t.ok(u.slot1.dev === 0 && u.slot1.code === 0x39 && u.slot2.dev === 2 && u.slot2.code === 0 && P.unpack(0).slot1.code === -1, 'unpacked');

  // ---- collision rules.
  t.ok(Math.abs(P.slopeCos() - 0.69466) < 1e-4 && P.RULES.step === 32, 'cos 46 and the 32 unit step');
  const flat = () => 0, ramp = deg => (x) => x * Math.tan(deg * Math.PI / 180);
  t.ok(P.walkable(P.landNormalZ(flat, 0, 0)) && P.walkable(P.landNormalZ(ramp(45), 0, 0)) && !P.walkable(P.landNormalZ(ramp(47), 0, 0)), '45 degrees walks, 47 does not');
  t.ok(P.slopeBlocks(10, P.landNormalZ(ramp(60), 0, 0)) && !P.slopeBlocks(-10, P.landNormalZ(ramp(60), 0, 0)) && !P.slopeBlocks(10, null), 'only a rise onto a steep floor is refused');
  t.ok(P.stepOk(32) && !P.stepOk(33), 'a step');
  t.ok(P.running({}) === false && P.running({ run: true }) === true && P.running({ alwaysRun: true }) === true && P.running({ run: true, alwaysRun: true }) === false, 'walk, Run, Always Run');
  P._held = {}; t.ok(P.walking() === true, 'the game walks by default');

  // ---- the third-person camera (cs-ghidra/archive/r52_followups.md 6): 180 behind, pulled in by the hit's fraction (at least 0.1) less 3.
  const back = [1, 0, 0];
  t.ok(P.cameraDist([0, 0, 100], back, null, null) === 180, 'nothing in the way: 180');
  t.ok(P.cameraDist([0, 0, 100], back, () => ({ t: 90 }), null) === 87, 'a wall at 90: 90 less 3');
  t.ok(Math.abs(P.cameraDist([0, 0, 100], back, () => ({ t: 5 }), null) - 15) < 1e-9, 'a wall at 5: at least 0.1 of it (18), less 3');
  const hill = x => (x > 120 ? 200 : 0);
  t.ok(Math.abs(P.cameraDist([0, 0, 100], back, null, hill) - 117) < 0.5, 'the land in the way outdoors: ' + P.cameraDist([0, 0, 100], back, null, hill));

  // ---- doors.
  const inDoor = P.doorPlan({ cell: 'Balmora, Council Club', pos: [1, 2, 3], rot: [0, 0, 1.5] });
  t.ok(inDoor.kind === 'int' && inDoor.cell === 'int:Balmora, Council Club' && J(inDoor.pos) === '[1,2,3]' && inDoor.rot === 1.5, 'into an interior');
  const outDoor = P.doorPlan({ cell: '', pos: [-8100, 8193, 64] });
  t.ok(outDoor.kind === 'ext' && outDoor.cell === '-1,1' && outDoor.rot === 0, 'out to the exterior cell under the position: ' + outDoor.cell);
  t.ok(P.doorPlan(null) === null && P.doorPlan({ cell: 'x' }) === null, 'no teleport, no plan');
  t.ok(Math.abs(P.azFor(0) - Math.PI * 1.5) < 1e-9, 'facing north: the eye is to the south');

  // ---- the start form and the player's plan.
  t.ok(J(P.FORM) === J({ cell: '', spot: 'view', x: 0, y: 0, z: 0, name: 'Player', race: 'Dark Elf', sex: 'f', cls: 'Acrobat', person: 'first', attr: [50, 50, 50, 50, 50, 50, 50, 50], athletics: 30, acrobatics: 30, sneak: 30, level: 1, preset: 'trained' }), 'the form\'s defaults');
  const plan = P.startPlan({ cell: '-2, -9', spot: 'xyz', x: 10, y: 20, z: 30, person: 'third', attr: [40, 60, 50, 50, 999, 60, 50, 50] });
  t.ok(plan.target === '-2,-9' && J(plan.pos) === '[10,20,30]' && plan.third === true && plan.attr[4] === 255, 'a cell, a spot, the third person, stats held to 255');
  t.ok(plan.vitals.hp === 50 && plan.vitals.mp === 60 && plan.vitals.fp === 200, 'health, magicka, fatigue: ' + J(plan.vitals));
  t.ok(P.startPlan({ cell: 'Seyda Neen' }).target === 'name:Seyda Neen' && P.startPlan({}).target === null, 'a name, or the cell that is open');

  // ---- a save's start: an interior by name, an exterior by the grid cell under the position, the facing, the save's things.
  const inside = P.saveStart({ cell: 'Seyda Neen, Census and Excise Office', pos: [10.5, -20, 30], rot: [0, 0, 1.5], interior: true });
  t.ok(J(inside) === J({ cell: 'Seyda Neen, Census and Excise Office', spot: 'xyz', x: 10.5, y: -20, z: 30, rot: 1.5 }), 'a saved interior: ' + J(inside));
  const outside = P.saveStart({ cell: 'Bitter Coast Region', pos: [-8100, 8193, 64], rot: [0, 0, 0], interior: null }, () => false);
  t.ok(outside.cell === '-1,1' && outside.spot === 'xyz', 'a region\'s name is not a cell: the grid under the position');
  t.ok(P.saveStart({ cell: 'Vivec, Arena', pos: [0, 0, 0], interior: null }, n => n === 'Vivec, Arena').cell === 'Vivec, Arena' && P.saveStart(null) === null, 'the load order says interior when the save does not');
  const stats = P.saveStats({ attributes: [40, 41, 42, 43, 44, 45, 46, 47], skills: Array.from({ length: 27 }, (_, i) => i + 5) });
  t.ok(J(stats.attr) === '[40,41,42,43,44,45,46,47]' && stats.athletics === 13 && stats.sneak === 24 && stats.acrobatics === 25, 'a save\'s eight attributes and its skills: ' + J(stats.attr));
  const sp = P.startPlan(Object.assign({}, stats, { sneak: 90 }));
  t.ok(sp.attr[0] === 40 && sp.vitals.mp === 41 && sp.pcSkills[0] === 5 && sp.pcSkills[19] === 90 && P.startPlan({}).pcSkills === null, 'the plan takes them, the form\'s boxes over the three');
  w.WgScripts = { A: {}, actorOf() { return this.A; } };
  const who = P.spawn(sp);
  t.ok(who.pcSkills[0] === 5, 'on the player');
  P.spawn(P.startPlan({}));
  t.ok(who.pcSkills === undefined, 'a new character does not keep the last one\'s skills');
  delete w.WgScripts;
  // A Morrowind save's level, race, sex and what is left of health, magicka and fatigue.
  const sheet = P.saveStats({ attributes: [40, 41, 42, 43, 44, 45, 46, 47], skills: Array(27).fill(5), level: 7, race: 'Khajiit', class: 'Thief', female: false, health: [31.5, 80], magicka: [12, 90], fatigue: [150, 200] });
  t.ok(sheet.level === 7 && sheet.race === 'Khajiit' && sheet.cls === 'Thief' && sheet.sex === 'm', 'a save\'s level, race, class and sex');
  const worn = P.startPlan(sheet);
  t.ok(J(worn.now) === '[31.5,12,150]' && J(worn.vitals) === J({ hp: 80, mp: 90, fp: 200 }) && worn.level === 7, 'its health, magicka and fatigue, current and most: ' + J(worn.now));
  t.ok(P.startPlan(Object.assign({}, sheet, { level: 8 })).now === null && P.startPlan(Object.assign({}, sheet, { attr: Array(8).fill(50) })).now === null, 'another level or attributes: the sums again');
  w.WgScripts = { A: {}, actorOf() { return this.A; } };
  const walk0 = w.WgWalk;
  w.WgWalk = { st: {} };
  const hurt = P.spawn(worn);
  t.ok(J([hurt.hp, hurt.mp, hurt.fp, hurt.max]) === '[31.5,12,150,[80,90,200]]' && w.WgWalk.st.fatigue === 75, 'the player starts as hurt and tired as the save: ' + J([hurt.hp, hurt.fp]));
  delete w.WgScripts;
  w.WgWalk = walk0;
  const fromSave = P.startPlan({ spot: 'xyz', x: 1, y: 2, z: 3, rot: 1.5, carry: { inventory: [['gold_001', 27]], equipped: ['iron dagger'] } });
  t.ok(fromSave.rot === 1.5 && J(fromSave.carry) === J({ inventory: [['gold_001', 27]], equipped: ['iron dagger'] }), 'the plan keeps the facing and the save\'s things');
  t.ok(P.startPlan({ spot: 'view', rot: 1.5 }).rot === null && P.startPlan({}).carry === null, 'no facing without the spot, nothing carried without a save');
  w.WgScripts = { weapons: new Map([['iron dagger', { kind: 1 }], ['iron arrow', { kind: 12 }]]), actor: null,
    actorOf(t, make) { if (!this.actor && make) this.actor = { items: new Map([['old', 1]]), fight: {} }; return this.actor; } };
  w.WgScripts.wear = function (A, ids) { A.equipped = new Set(ids); A.fight.gear = { weapon: ids[0] }; return A; };
  const PA = P.carry({ inventory: [['Gold_001', 27], ['iron dagger', 1]], equipped: ['iron dagger'], spells: ['Fireball', 'troll strength'], charges: [['Iron Dagger', 12.5]] });
  t.ok(J([...PA.spells]) === J(['fireball', 'troll strength']) && PA._charge.get('iron dagger') === 12.5, 'the save\'s spells and charges on the player');
  t.ok(J([...PA.items]) === J([["gold_001", 27], ["iron dagger", 1]]) && PA.equipped.has("iron dagger") && PA.fight.gear.weapon === 'iron dagger', 'the save\'s things on the player');
  t.ok(J([...P.carry({factions:[['Fighters Guild', 2]]}).factions]) === J([['fighters guild', 2]]), 'the save\'s factions on the player');
  delete w.WgScripts;

  // ---- From a save… on the start card: the save's factions go with what it carries (the form's `carry`, which `carry()` reads at Start).
  {
    const keep = { readForm: P.readForm, card: P.card, session: P.session, pick: w.Engine.pick, walk: w.WgWalk };
    w.Engine.pick = async () => 'Saves/quicksave.ess';
    w.WgWalk = { fromSave: async () => null };
    w.WgScripts = { fromSave: async () => ({ name: 'Oden', place: null, inventory: [['gold_001', 5]], spells: ['fireball'], factions: [['Fighters Guild', 3], ['Mages Guild', 0]] }) };
    P.readForm = () => ({ spot: 'view' }); P.card = () => {}; P.session = null;
    await P.fromSave(null);
    const c = P.session && P.session.form && P.session.form.carry;
    t.ok(c && J(c.factions) === J([['Fighters Guild', 3], ['Mages Guild', 0]]) && J(c.inventory) === J([['gold_001', 5]]), 'a picked save\'s factions are carried to the start: ' + J(c));
    w.WgScripts.fromSave = async () => ({ name: 'Oden', place: null });
    P.session = null; await P.fromSave(null);
    t.ok(J(P.session.form.carry.factions) === '[]', 'a save without factions carries none');
    Object.assign(P, { readForm: keep.readForm, card: keep.card, session: keep.session });
    w.Engine.pick = keep.pick; w.WgWalk = keep.walk;
    delete w.WgScripts;
  }

  // ---- HUD.
  const cols = P.parseColors('[Fonts]\ncolor_health=1,1,1\n[FontColor]\r\ncolor_health=200,60,30\r\n;color_magic=9,9,9\r\ncolor_fatigue=0,150,60\r\n');
  t.ok(J(cols) === J({ health: [200, 60, 30], fatigue: [0, 150, 60] }), 'the INI\'s [FontColor] only: ' + J(cols));
  const bars = P.bars({ hp: 25, mp: 80, fp: -5, max: [50, 40, 0] }, {});
  t.ok(J(bars.map(b => b.id)) === '["health","magic","fatigue"]' && J(bars.map(b => b.frac)) === '[0.5,1,0]' && J(bars[1].color) === '[53,69,159]', 'three bars in the game\'s order');
  t.ok(P.HUD.bar[0] === 65 && P.HUD.bar[1] === 12, 'the game\'s bar size');

  // ---- the HUD's art, compass and sneak icon.
  t.ok([0, 1, 2.5, -2].every(r => Math.abs(Math.atan2(Math.sin(P.headingFor(P.azFor(r)) - r), Math.cos(P.headingFor(P.azFor(r)) - r))) < 1e-9), 'the compass heading is the inverse of the camera\'s');
  const vfs = w.VFS, latin = str => Uint8Array.from(str, c => c.charCodeAt(0)).buffer;
  w.VFS = { read: async () => latin('NiTexturingProperty\0\0NiSourceTexture\0\0\0\0\x01\x0a\0\0\0target.tga\0') };
  t.ok(await P.crosshairTexture() === 'textures/target.tga', 'the crosshair mesh\'s own texture name');
  w.VFS = { read: async () => null };
  t.ok(await P.crosshairTexture() === 'textures/target.tga', 'and the stock one without the mesh');
  w.VFS = vfs;
  P.session = { plan: { skills: { sneak: 70 }, attr: [50, 50, 50, 40, 50, 50, 50, 30] } };
  const st = P.stealth({ sneaking: true, sneak: 50, agility: 50, luck: 50, boots: 3, fatigue: 1 });
  t.ok(J([st.sneaking, st.sneak, st.agility, st.luck, st.boots]) === '[false,70,40,30,3]', 'the sneak roll reads the Play character: ' + J(st));
  P.session = null;
  let sees = false, rolls = 0;
  const appR = w.App.R;
  w.WgScripts = { actors: new Map([['player', { key: 'player' }], ['g', { key: 'g', t: { key: 'g' } }]]), dist: () => 300 };
  w.WgAI = { sneakNoticed: () => { rolls++; return sees; } };
  w.App.R = { _sneaking: false };
  t.ok(!P.sneakHidden(1000), 'no icon standing up');
  w.App.R._sneaking = true;
  t.ok(P.sneakHidden(1000) && P.sneakHidden(1500) && rolls === 1, 'unnoticed: the icon, one roll a second');
  const gains = []; w.WgPlayFight = { used: (k, a) => gains.push(k + ':' + a), stealthTerms: (A, o) => o };
  sees = true;
  t.ok(!P.sneakHidden(2000) && rolls === 2, 'noticed at the next roll: no icon');
  sees = false;
  P.sneakHidden(3000);
  t.ok(gains.join() === '19:0', 'Sneak: the unnoticed second counted, the noticed one not: ' + gains);
  delete w.WgPlayFight;
  delete w.WgScripts; delete w.WgAI; w.App.R = appR;

  // ---- the walking body's key hook.
  const key = code => P.keyHook({ code });
  t.ok(key('KeyW') === 'W' && key('KeyS') === 'S' && key('KeyA') === 'A' && key('KeyD') === 'D' && key('KeyE') === 'J' && key('ControlLeft') === 'C' && key('Space') === null && key('KeyQ') === null, 'the body reads the game\'s map');

  // ---- the tab: off by default, on from Setup, entering and leaving leaves no body class.
  P.button();
  t.ok(!d.getElementById('btnPlay') && !P.enabled(), 'no tab until turned on');
  P.mountSetup(d.getElementById('suExtra'));
  const box = d.getElementById('suPlayOn');
  t.ok(box && box.checked === false, 'Setup has the switch, off');
  box.checked = true; box.onchange();
  const b = d.getElementById('btnPlay');
  t.ok(P.enabled() && b && b.previousElementSibling.id === 'btnEditor', 'the tab appears beside Editor');
  await P.enter();
  t.ok(d.body.classList.contains('wgPlayMode') && d.querySelector('#brand i').textContent === 'Play' && d.getElementById('wgPlayCard') && !d.getElementById('wgPlayCard').hidden, 'entered: the start form is up');
  t.ok(d.getElementById('plFid') && !d.getElementById('plFid').open, 'the Fidelity card is closed until opened');
  t.ok(d.querySelector('#plCell') && d.querySelectorAll('#wgPlayCard [data-a]').length === 8, 'cell field and the eight attributes');
  P.leave();
  t.ok(!d.body.classList.contains('wgPlayMode') && d.querySelector('#brand i').textContent === 'Cell Preview' && d.getElementById('wgPlayCard').hidden && !b.classList.contains('on'), 'left clean');
  await P.enter();
  box.checked = false; box.onchange();
  t.ok(!d.getElementById('btnPlay') && !d.body.classList.contains('wgPlayMode') && !P.on, 'turned off: the tab goes and Play is left');

  // ---- a start: the player becomes an actor, the body walks by the game's rules; the session keeps its changes.
  const actors = new Map(), nav = [];
  w.WgScripts = { actors, state: { globals: new Map(), journal: new Map(), day: 16, month: 7, year: 427 }, actorOf() { let A = actors.get('player'); if (!A) actors.set('player', A = { key: 'player' }); return A; } };
  const R = { cam: { tx: 0, ty: 0, tz: 0, az: 0, el: 0, dist: 500 }, setNav: s2 => nav.push(s2), cameraEye() { return [this.cam.tx, this.cam.ty, this.cam.tz]; } };
  w.App.R = R; w.App._scene = { origin: [100, 200], cells: [] };
  P.setEnabled(true);
  await P.enter();
  await P.start({ spot: 'xyz', x: 150, y: 260, z: 8, attr: [40, 60, 50, 50, 70, 60, 50, 50], person: 'third' });
  const A = actors.get('player');
  t.ok(A && A.hp === 50 && A.mp === 60 && A.fp === 200 && J(A.max) === '[50,60,200]', 'the player has vitals: ' + J(A && A.max));
  t.ok(J(nav) === '["walk"]' && typeof R.playKeys === 'function' && R.playRules === P, 'walking, with the game\'s keys and rules');
  t.ok(R.thirdDist > 0 && R.cam.tx === 50 && R.cam.ty === 60 && R.cam.tz === 124, 'third person about the head at the spot: ' + J([R.cam.tx, R.cam.ty, R.cam.tz]));
  t.ok(R.thirdDist === 180 && R.cam.dist === 180 && typeof R.fovY === 'function', 'the game\'s 180 units behind, and its FOV');
  // The pivot: race height x 124 over the feet, the walking eye standing 116 over them (cs-ghidra/archive/r52_followups.md 6).
  w.WgScripts.actors = w.WgScripts.actors || new Map();
  const was = w.WgScripts.actors.get('player'), menus = w.WgMenus;
  w.WgScripts.actors.set('player', { race: 'High Elf', sex: 'f' });
  w.WgMenus = { rec: (tb, id) => (tb === 'races' && id === 'High Elf' ? { h: [1.1, 1.25] } : null) };
  t.ok(P.lift() === 39, 'a woman of height 1.25: 155 over the feet, ' + P.lift());
  w.WgScripts.actors.set('player', { race: 'Nobody', sex: 'm' });
  t.ok(P.lift() === 8, 'no record: height 1');
  if (was) w.WgScripts.actors.set('player', was); else w.WgScripts.actors.delete('player');
  if (menus) w.WgMenus = menus; else delete w.WgMenus;
  // A jump (cs-ghidra/archive/r52_magic.md): 3 + 10 x the load off the fatigue bar, and the body's Fatigue percent follows.
  w.WgWalk = { st: { encumbrance: 0, fatigue: 100 } };
  P.jumped(3 + 10 * 0.2);
  t.ok(A.fp === 195 && w.WgWalk.st.fatigue === 97.5, 'a jump at a fifth of the load: 5 fatigue: ' + [A.fp, w.WgWalk.st.fatigue]);
  delete w.WgWalk;
  t.ok(d.querySelector('#wgPlayHud .bars').children.length === 3 && !d.getElementById('wgPlayHud').hidden && d.getElementById('wgPlayCard').hidden, 'three bars, the form put away');
  const hud = d.getElementById('wgPlayHud');
  t.ok(hud.querySelectorAll('.nf').length === 4 && hud.querySelectorAll('.map i[data-part]').length === 8 && hud.querySelector('.map img') && hud.querySelector('.xh img') && hud.querySelector('.sneak').hidden && hud.querySelector('.wslot') && hud.querySelector('.mslot'), 'the compass frame, the sneak icon and the weapon and magic slots stand on the HUD, the icon hidden');
  w.WgScripts.state.globals.set('chargenstate', -1); w.WgScripts.state.journal.set('a1_1_findspymaster', 10);
  P.leave();
  t.ok(R.playKeys === null && R.playRules === null && !(R.thirdDist > 0) && !Object.prototype.hasOwnProperty.call(R, 'fovY'), 'left: the body and the FOV are the Preview\'s again');
  w.WgScripts.state.globals.clear(); w.WgScripts.state.journal.clear();
  await P.enter();
  t.ok(w.WgScripts.state.globals.get('chargenstate') === -1 && w.WgScripts.state.journal.get('a1_1_findspymaster') === 10, 'globals and journal are kept');
  P.leave();

  // ---- doors: aim within reach, the tooltip, Activate through to the other cell.
  w.doorTarget = door => (door && door.pos ? { kind: 'int', name: door.cell, label: door.cell } : null);
  let aim = { t: 100, obj: { refKey: 'd1', door: { cell: 'Balmora, Council Club', pos: [10, 20, 30], rot: [0, 0, 0] } } };
  R.pickRay = () => aim; R._eye = () => [0, 0, 0]; R.cameraLook = () => [1, 0, 0];
  w.WgScripts.locks = new Map(); w.WgScripts.sprung = new Set();
  w.WgScripts.lockState = function (x) { const l = x._ref && x._ref.lock; if (this.locks.has(x.key)) { const v = this.locks.get(x.key); return { locked: v > 0, level: Math.abs(v), data: true }; } return l ? { locked: l.locked, level: Math.abs(l.level), data: true } : { locked: false, level: 0, data: false }; };
  w.WgScripts.unlockRef = function (x) { this.locks.set(x.key, -this.lockState(x).level); };
  const heard = []; w.WgScripts.sound = id => heard.push(id);
  let asked = 0; w.schedulePreview = () => { asked++; w.App._scene = { origin: [0, 0], cells: [] }; };
  P.FADE = 1;
  await P.enter();
  await P.start({});
  t.ok(P.target() === aim && J(P.tipFor(P.target())) === '["Balmora, Council Club"]', 'the door under the crosshair and where it leads');
  aim.t = 1000; t.ok(P.target() === null && !P.activate(), 'out of reach'); aim.t = 100;
  w.WgScripts.locks.set('d1', 50);
  t.ok(!P.activate() && asked === 0 && J(P.tipFor(aim)).includes('Lock Level: 50'), 'a locked door does not open');
  t.ok(J(heard) === '["LockedDoor"]', 'and rattles: ' + J(heard));
  w.WgScripts.locks.clear();
  w.WgTalk = { open: true, close() {} };
  t.ok(!P.activate() && asked === 0, 'nothing is activated behind the dialogue window');
  delete w.WgTalk;
  await P.goDoor(aim.obj.door);
  t.ok(asked === 1 && w.App.cellSel.name === 'Balmora, Council Club', 'the other cell is asked for');
  t.ok(R.cam.tx === 10 && R.cam.ty === 20 && R.cam.tz === 30 + 116 && !P._going, 'the player stands at the door marker: ' + J([R.cam.tx, R.cam.ty, R.cam.tz]));
  t.ok(d.querySelector('#wgPlayHud .load').hidden && d.querySelector('#wgPlayHud .fade').style.opacity === '0', 'the bar and the black are gone');
  // ---- a plugin's lock and trap in the tooltip (cs-ghidra/archive/r52_misc.md 9; activating takes them in 95_wg_play_fight.js).
  const door = { refKey: 'd2', doorDef: { name: 'Wooden Door', open: 'Door Open', close: '' }, lock: { level: 20, locked: true, key: 'key_a', trap: 'trap_x' }, door: null };
  aim = { t: 100, obj: door };
  t.ok(J(P.tipFor(aim)) === '["Wooden Door","Lock Level: 20","Trapped"]', 'the tooltip of a locked, trapped door: ' + J(P.tipFor(aim)));
  heard.length = 0;
  P.FADE = 1; await P.goDoor({ cell: 'Balmora, Council Club', pos: [1, 2, 3] }, door.doorDef);
  t.ok(J(heard) === '["Door Open"]', 'a load door plays its open sound: ' + J(heard));
  // ---- a swinging door (cs-ghidra/archive/r52_misc.md 9, 14): a quarter turn in a second, its sounds, turned back when used again.
  let rz = 0.5; const stopped = [];
  w.WgScripts.rotOf = () => [0, 0, rz]; w.WgScripts.place = (x, c) => { rz = c.rot[2]; }; w.WgScripts.oneShotsStop = (x, id) => stopped.push(id);
  const swing = { refKey: 'd3', id: 'a door', doorDef: { name: 'Door', open: 'Door Open', close: 'Door Close' }, door: null };
  heard.length = 0; P._doors.clear();
  t.ok(P.useDoor(swing) && J(heard) === '["Door Open"]', 'opens with its sound');
  P.swingStep(0.5); t.ok(Math.abs(rz - 0.5 - Math.PI / 4) < 1e-9, 'half way after half a second: ' + rz);
  P.useDoor(swing); t.ok(heard[1] === 'Door Close' && stopped.pop() === 'door open', 'used while opening: it turns back');
  P.useDoor(swing); P.swingStep(2); t.ok(heard[2] === 'Door Open' && Math.abs(rz - 0.5 - Math.PI / 2) < 1e-9 && !P.swingStep(0.1), 'used while closing: open, and stops there');
  P.useDoor(swing); P.swingStep(2); t.ok(heard[3] === 'Door Close' && Math.abs(rz - 0.5) < 1e-9, 'an open door closes to where it was placed');
  // ---- the game's own rebound keys (cs-ghidra/archive/r50_ui.md 5): slot 1 over the defaults.
  P._regKeys = { Forward: P.pack({ dev: 0, code: 0xc8 }, { dev: -1, code: -1 }), Use: P.pack({ dev: 1, code: 2 }, { dev: -1, code: -1 }), Jump: 0 };
  const km = P.keymap({});
  t.ok(P.codeOf('forward', km) === 'ArrowUp' && P.mouseOf('use', km) === 2 && P.codeOf('jump', km) === null && P.codeOf('back', km) === 'KeyS', 'rebound, unbound and default: ' + J([km.forward, km.use, km.jump]));
  const hint = P.keyHint(km);
  t.ok(hint.includes('Middle Mouse use') && hint.includes('F ready weapon') && hint.includes('R ready magic') && hint.includes('none jump') && hint.includes('Right Mouse menu'), 'the key hint names the keys as bound: ' + hint);
  P._regKeys = null;
  t.ok(P.codeOf('forward', P.keymap({})) === 'KeyW', 'no registry: the defaults');
  // ---- message boxes: length x fMessageTimePerChar, three at once.
  t.ok(P.msgMs('1234567890') === 1000, 'ten characters, one second');
  for (const x of ['a1', 'b2', 'c3', 'd4']) P.say(x, 5);
  const boxes = d.querySelector('#wgPlayHud .msg').children;
  t.ok(boxes.length === 3 && boxes[0].textContent === 'b2', 'three messages, the oldest dropped');
  P.leave();
};
