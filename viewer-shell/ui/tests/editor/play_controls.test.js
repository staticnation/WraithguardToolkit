/* Play's controls (src/95_wg_play.js, src/95_wg_play_quick.js, src/06_gl.js; PLAY_PLAN.md P1): the mouse at the game's rate
   (radians = counts x sensitivity, 0.002 unless the registry has the player's, cs-ghidra/archive/r52_misc.md 10), Auto Run (cs-ghidra/archive/r45_magic.md 4.4),
   Next and Previous Weapon and Spell, the quick keys and their window, Toggle POV tapped or held (the swing, cs-ghidra/archive/r58_open.md 8)
   and the first person's drop while sneaking (cs-ghidra/archive/r62_first_person.md 1). */
'use strict';
const { page } = require('./harness');

const DATA = () => ({
  items: {
    sword: { t: 'WEAP', id: 'sword', n: 'Sword', st: 1, w: 20, v: 100, health: 500 },
    axe: { t: 'WEAP', id: 'axe', n: 'Axe', st: 7, w: 20, v: 100, health: 500 },
    arrow: { t: 'WEAP', id: 'arrow', n: 'Arrow', st: 12, w: 0.1, v: 1 },
    book: { t: 'BOOK', id: 'book', n: 'A Book', w: 1, v: 1 },
    wand: { t: 'WEAP', id: 'wand', n: 'Wand', st: 1, w: 1, v: 1, health: 10, ench: 'e1' },
  },
  ench: { e1: { type: 2, charge: 50, cost: 5 } },
  spells: { fire: { id: 'fire', n: 'Fire Bite', type: 0, fx: [] }, frost: { id: 'frost', n: 'Frostbite', type: 0, fx: [] }, power: { id: 'power', n: 'Ancestor Guardian', type: 5, fx: [] } },
  effects: {}, races: { nord: { id: 'Nord', n: 'Nord', h: [1.06, 1.0] } }, classes: {}, signs: {}, factions: {}, skills: {}, heads: {}, player: {},
  gmst: { i1stpersonsneakdelta: 12 }, effectNames: [],
});

module.exports = async (t) => {
  const J = JSON.stringify;
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play.js', 'src/95_wg_play_quick.js'], html: '<div id="vpwrap"></div>',
    engine: (c) => (c === 'play_data' ? JSON.stringify(DATA()) : {}) });
  w.eval(`var VFS={read:async()=>null}; var WgWalk={st:{encumbrance:0}};
    var WgScripts={actors:new Map(), placed:[], weapons:new Map(), actorOf(){ let A=this.actors.get('player'); if(!A){ A={race:'nord', sex:'m', attr:[50,50,50,50,50,50,50,50], items:new Map(), equipped:new Set(), spells:new Set(), pcSkills:new Array(27).fill(30)}; this.actors.set('player', A); } return A; },
      posOf(){ return [0,0,0]; }, cellOf(){ return ''; }};`);
  w.HTMLCanvasElement.prototype.getContext = () => null;
  const P = w.WgPlay, M = w.WgMenus, Q = w.WgQuick;
  await M.load();
  const A = M.player();
  M.applyGear = () => {};

  // In the assembled page: after Play and its menus, before 11_events.js.
  const order = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'ORDER'), 'utf8').split(/\r?\n/).map(l => l.trim());
  t.ok(order.indexOf('95_wg_play_quick.js') > order.indexOf('95_wg_play_menus.js') && order.indexOf('95_wg_play_quick.js') < order.indexOf('11_events.js'), 'assembled after the menus, before 11_events.js');

  // ---- the mouse: the game's 0.002 a count, the registry's where it has them, Flip Y up and down
  P._regKeys = null;
  t.ok(J(P.mouse()) === J({ h: 0.002, v: 0.002, flip: false }), 'no registry: the game\'s rates: ' + J(P.mouse()));
  t.ok(J(P.lookRates(1, 1)) === '[0.002,0.002]', 'a pixel a count at the default look speed');
  t.ok(J(P.lookRates(2, 1)) === '[0.004,0.004]', 'a page pixel two device pixels: twice');
  P._regKeys = { Forward: 0x01110000, 'Mouse Sensitivity': 0.003, 'Horizontal Sensitivity': 0.005, 'Mouse Flip Y': true };
  const r = P.lookRates(1, 2);
  t.ok(Math.abs(r[0] - 0.01) < 1e-12 && Math.abs(r[1] + 0.006) < 1e-12, 'the registry\'s, across and up and down, Flip Y negating, the look speed over them: ' + J(r));
  P._regKeys = { 'Mouse Sensitivity': 0, 'Horizontal Sensitivity': 'x' };
  t.ok(J(P.mouse()) === J({ h: 0.002, v: 0.002, flip: false }), 'unusable rates are the game\'s');
  P._regKeys = null;
  t.ok(P.keymap().forward[1] === 0x11, 'the mouse values do not upset the key map');

  // ---- Auto Run: Forward held for the player until a direction key is
  P._autoRun = false;
  t.ok(J(P.autoRunKeys({ C: true })) === '{"C":true}', 'off: the keys as they are');
  t.ok(P.toggleAutoRun() && P._autoRun, 'its key turns it on');
  t.ok(J(P.autoRunKeys({ C: true })) === '{"C":true,"W":true}' && P._autoRun, 'on: Forward with the rest');
  M.open = true; t.ok(J(P.autoRunKeys({})) === '{}' && P._autoRun, 'a menu up: nothing moves, and it stays on'); M.open = false;
  w.WgScripts.controlsOff = true;
  t.ok(J(P.autoRunKeys({})) === '{}' && !P.toggleAutoRun() && P._autoRun, 'controls off: nothing moves and the key does nothing');
  w.WgScripts.controlsOff = false;
  t.ok(J(P.autoRunKeys({ A: true })) === '{"A":true}' && !P._autoRun, 'a direction key held ends it');
  P.toggleAutoRun(); P.toggleAutoRun(); t.ok(!P._autoRun, 'and its key again turns it off');

  // ---- the sneak's drop: i1stPersonSneakDelta x race height
  t.ok(Math.abs(P.raceHeight() - 1.06) < 1e-9 && Math.abs(P.sneakDrop() - 12 * 1.06) < 1e-9, 'the load order\'s 12 x a Nord man\'s 1.06: ' + P.sneakDrop());
  M.D.gmst = {}; t.ok(Math.abs(P.sneakDrop() - 10.6) < 1e-9, 'the game\'s 10 where the load order sets none'); M.D.gmst = DATA().gmst;

  // The renderer's lift: the first-person eye drops while sneaking, and a turn keeps the target where it was under it.
  const gl = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'src', '06_gl.js'), 'utf8').replace(/\r\n/g, '\n');
  const cut = name => { const a = gl.indexOf('\n  ' + name + '('); return gl.slice(a, gl.indexOf('\n  }\n', a) + 4); };
  const R = w.eval('({' + cut('camLift') + ',' + cut('cameraEye') + ',' + cut('_rotate') + '})');
  w.eval('var clamp=(v, a, b)=>Math.max(a, Math.min(b, v));');
  Object.assign(R, { walk: true, thirdDist: 0, playRules: P, cam: { az: 0.3, el: 0.1, dist: 1, tx: 0, ty: 0, tz: 100 } });
  t.ok(R.camLift() === 0, 'standing: no drop');
  R._sneaking = true;
  t.ok(Math.abs(R.camLift() + 12.72) < 1e-9 && Math.abs(R.cameraEye()[2] - (100 + Math.sin(0.1) - 12.72)) < 1e-9, 'sneaking: the eye stands lower');
  R._rotate(0.5, 0.2, true);
  t.ok(Math.abs(R.cam.tz + Math.sin(0.3) - (100 + Math.sin(0.1))) < 1e-9, 'a turn keeps the body\'s eye where it was: ' + R.cam.tz);
  R.thirdDist = 180; R.thirdLift = 20; t.ok(R.camLift() === 20, 'the third person\'s pivot does not drop');

  // ---- Toggle POV: tapped, first and third person change places; held, the camera swings
  const camR = { cam: { az: 1, el: 0.2, dist: 1, tx: 0, ty: 0, tz: 116 }, thirdDist: 0, cameraEye() { return [this.cam.tx, this.cam.ty, this.cam.tz]; }, _eye() { return [this.cam.tx, this.cam.ty, this.cam.tz]; } };
  w.App = { R: camR };
  P.on = true; P.session = { started: true, form: {} };
  const thirds = []; const third = P.third; P.third = (on, dist) => { thirds.push([on, dist || 0]); camR.thirdDist = on ? (dist || 180) : 0; };
  P.camStep = () => {}; P.camLoop = () => {};
  P.povDown(); P.povUp();
  t.ok(J(thirds) === '[[true,0]]' && !P._swing, 'a tap: to the third person');
  P.povDown(); P.povUp();
  t.ok(J(thirds) === '[[true,0],[false,0]]', 'and back');
  P.povDown(); await new Promise(res => setTimeout(res, 300));
  t.ok(P._swing && P._swing.first && camR.walkAz === 1 && J(thirds[2]) === '[true,140]' && Math.abs(camR.cam.az - Math.PI / 2) < 1e-9 && Math.abs(camR.cam.el - Math.atan2(24 * 1.06 + 33.25, 140)) < 1e-9, 'held: the swing, 140 behind, the player keeping its heading');
  const b = P.swingBounds(140);
  t.ok(Math.abs(b.lo - Math.atan2(-26 * 1.06, 140)) < 1e-9 && Math.abs(b.hi - Math.atan2(124 * 1.06, 140)) < 1e-9 && Math.abs(b.up - (106 - 116)) < 1e-9, 'the camera from 74 to 224 x race height, the look at 100: ' + J(b));
  const rates = P.lookRates(1, 1);
  t.ok(Math.abs(rates[0] - 1 / 120) < 1e-9 && rates[1] > 0 && rates[1] <= 0.25 / 140, 'its own mouse rates: ' + J(rates));
  const wheel = (dy) => w.dispatchEvent(new w.WheelEvent('wheel', { deltaY: dy, cancelable: true }));
  const high = Math.tan(camR.cam.el) * 140; wheel(100);
  t.ok(P._swing.dist === 148 && Math.abs(Math.tan(camR.cam.el) * 148 - high) < 1e-6, 'a notch is 8, the height kept: ' + P._swing.dist);
  for (let i = 0; i < 60; i++) wheel(100);
  t.ok(P._swing.dist === 500, 'the wheel takes it out to 500');
  for (let i = 0; i < 60; i++) wheel(-100);
  t.ok(P._swing.dist === 75, 'and in to 75');
  camR.cam.az = 2.5; P.povUp();
  t.ok(!P._swing && camR.walkAz === null && camR.cam.az === 1 && camR.cam.el === 0.2 && J(thirds[3]) === '[false,0]', 'let go: back to the first person, looking where it did');
  // ---- a change of view waits for a swing, a cast, a draw and a block, not a knockdown (r81 4: groups of 128 and up)
  { const had = w.WgPlayFight, me = { _cb: {} }, n = thirds.length; w.WgPlayFight = { player: () => me };
    camR._uvSecs = 5;
    const holds = [{ _cb: { swing: {} } }, { _cb: { cast: {} } }, { _cb: { draw: {} } }, { _cb: { sheathe: {} } }, { _bodyAct: { group: 'Shield', until: 6 } }];
    t.ok(holds.every(h => { w.WgPlayFight.player = () => h; return P.viewHeld(); }), 'each holds it off');
    t.ok([{ _cb: { drawn: true } }, { _bodyAct: { group: 'Hit1', until: 6 } }, { _bodyAct: { group: 'Shield', until: 4 } }, { dead: true, _cb: { swing: {} } }, { down: 1 }, { out: true }].every(h => { w.WgPlayFight.player = () => h; return !P.viewHeld(); }), 'a ready weapon, a hit, a block over, a knockdown, a knockout and a dead player do not');
    w.WgPlayFight.player = () => me;
    me._cb = { swing: {} }; P.povDown(); P.povUp(); P.viewStep();
    t.ok(thirds.length === n && P._viewWait, 'asked in a swing: nothing yet');
    P.povDown(); P.povUp(); me._cb = {}; P.viewStep(); P.viewStep();
    t.ok(thirds.length === n + 1 && thirds[n][0] === true && !P._viewWait, 'the swing over: once, however often it was asked');
    P.povDown(); P.povUp(); t.ok(thirds.length === n + 2 && thirds[n + 1][0] === false, 'nothing under way: at once');
    me._cb = { cast: {} }; P.povDown(); await new Promise(res => setTimeout(res, 300));
    t.ok(!P._swing && P._pov.late, 'held in a cast from the first person: no camera swing yet');
    me._cb = {}; P.viewStep(); t.ok(P._swing && P._swing.first, 'and then it swings');
    me._cb = { swing: {} }; P.povUp();
    t.ok(!P._swing && P._viewWait && camR.thirdDist === P.CAM.dist, 'let go in a swing: the third person until it is over');
    me._cb = {}; P.viewStep(); t.ok(camR.thirdDist === 0 && !P._viewWait, 'then the first');
    if (had === undefined) delete w.WgPlayFight; else w.WgPlayFight = had; }
  // ---- the idle camera (vanity): after fVanityDelay (30 s) of nothing, the swing turns slowly round the player.
  { P.povDown(); await new Promise(res => setTimeout(res, 300));
    t.ok(P._swing.dist === 75 && Math.abs(Math.cos(camR.cam.az - 2.5) - 1) < 1e-9, 'the next swing begins where the last one stood, at its distance: ' + J([P._swing.dist, camR.cam.az])); P.povUp();
    const inWorld = P.inWorld; P.inWorld = () => true;
    P.active();
    for (let i = 0; i < 299; i++) P.vanityStep(0.1);
    t.ok(!P._vanity && !P._swing, 'not before 30 s');
    P.vanityStep(0.1);
    t.ok(P._vanity && P._swing && P._swing.first, 'at 30 s idle the camera swings out');
    const az = camR.cam.az; P.vanityStep(1);
    t.ok(Math.abs(camR.cam.az - az + 0.05) < 1e-9, 'turning 0.05 radians a second, clockwise from above: ' + (camR.cam.az - az));
    P.idleEvent({ type: 'keydown', code: 'KeyZ' }); P.idleEvent({ type: 'keydown', code: 'Digit1' }); P.idleEvent({ type: 'keydown', code: 'Space' }); P.idleEvent({ type: 'pointerdown', button: 0 });
    t.ok(P._vanity, 'a key of nothing, a quick key, Activate, Use with nothing drawn: it goes on');
    P.idleEvent({ type: 'keydown', code: 'KeyE' });
    t.ok(!P._vanity && !P._swing && camR.cam.az === 1, 'Jump ends it, the view back where it was');
    // r103 5: its end only asks for the first person back, which waits for a swing to be over like any change of view.
    { const hadF = w.WgPlayFight, me2 = { _cb: {} }; w.WgPlayFight = Object.assign({}, hadF || {}, { player: () => me2 });
      for (let i = 0; i < 301; i++) P.vanityStep(0.1);
      const out = !!P._vanity; me2._cb = { swing: {} }; P.vanityEnd();
      t.ok(out && !P._vanity && P._viewWait && camR.thirdDist > 0, 'the idle camera ends in a swing: the third person until it is over');
      me2._cb = {}; P.viewStep(); t.ok(camR.thirdDist === 0 && !P._viewWait, 'then the first');
      if (hadF === undefined) delete w.WgPlayFight; else w.WgPlayFight = hadF; P._idleT = 0; }
    P._idleT = 20; P.idleEvent({ type: 'pointermove', movementX: 1, movementY: 0 }); t.ok(P._idleT === 0, 'the mouse moving counts');
    P._idleT = 20; P._autoRun = true; P.vanityStep(0.1); t.ok(P._idleT === 0, 'so does walking on'); P._autoRun = false;
    w.WgChargen = { off: new Set(['vanity']) };
    for (let i = 0; i < 400; i++) P.vanityStep(0.1);
    t.ok(!P._vanity, 'DisableVanityMode keeps it off');
    delete w.WgChargen; P.inWorld = inWorld; }
  P.third = third;

  // ---- Next and Previous Weapon: the weapons in the order they were taken, no arrows, wrapping round
  for (const [id, n] of [['sword', 1], ['axe', 1], ['arrow', 20], ['book', 1], ['wand', 1]]) A.items.set(id, n);
  t.ok(J(Q.weapons(A)) === '["sword","axe","wand"]', 'in the order they were taken, arrows left out: ' + J(Q.weapons(A)));
  { const it = M.item, cd = M.condition; M.item = id => Object.assign({}, it.call(M, id), id === 'axe' ? { health: 100 } : {}); M.condition = (a, id, h) => (id === 'axe' ? 1 : h);
    t.ok(J(Q.weapons(A)) === '["sword","wand"]', 'one worn out is passed over: ' + J(Q.weapons(A))); M.item = it; M.condition = cd; }
  t.ok(Q.step(['a', 'b', 'c'], null, 1) === 'a' && Q.step(['a', 'b', 'c'], null, -1) === 'c' && Q.step(['a', 'b', 'c'], 'c', 1) === 'a' && Q.step(['a', 'b', 'c'], 'a', -1) === 'c' && Q.step([], 'a', 1) === null, 'the step wraps round');
  t.ok(Q.cycleWeapon(1) && A.equipped.has('sword'), 'none in hand: the first');
  t.ok(Q.cycleWeapon(1) && A.equipped.has('axe') && !A.equipped.has('sword'), 'then the next, the one before taken off');
  t.ok(Q.cycleWeapon(-1) && A.equipped.has('sword'), 'Previous goes back');
  t.ok(Q.cycleWeapon(-1) && A.equipped.has('wand'), 'and round to the last');
  w.WgAI = { playerWerewolf: true }; t.ok(!Q.cycleWeapon(1) && A.equipped.has('wand'), 'a werewolf: refused'); delete w.WgAI;

  // ---- Next and Previous Spell: powers, spells, then items, each by name; chosen, not readied
  A.spells = new Set(['fire', 'frost', 'power']);
  t.ok(J(Q.magicList(A)) === J([{ kind: 'spell', id: 'power' }, { kind: 'spell', id: 'fire' }, { kind: 'spell', id: 'frost' }, { kind: 'item', id: 'wand' }]), 'the magic window\'s order: ' + J(Q.magicList(A)));
  A.readyMagic = null; A.readySpell = null;
  t.ok(Q.cycleSpell(-1) && A.readyMagic.id === 'power', 'none chosen: Previous begins at the first too');
  A.readyMagic = null; A.readySpell = null;
  t.ok(Q.cycleSpell(1) && A.readyMagic.id === 'power', 'none chosen: the first');
  t.ok(Q.cycleSpell(1) && A.readyMagic.id === 'fire' && A.readySpell === 'fire', 'the next');
  t.ok(Q.cycleSpell(-1) && Q.cycleSpell(-1) && A.readyMagic.kind === 'item' && A.readyMagic.id === 'wand', 'round to the enchanted item');

  // ---- the quick keys: a slot set, kept with the session; a spell chosen and magic readied, a weapon worn and drawn
  const st = { magic: false, drawn: false }, did = [];
  // Quick keys read busy state from the player's combat state (A._cb).
  A._cb = st;
  const said = []; w.WgPlayFight = { say: x => said.push(x), gmst: (k, d) => k, state: () => st, refusal: () => '', toggleMagic() { st.magic = true; did.push('magic'); return true; }, toggle() { st.drawn = !st.drawn; did.push('draw'); return true; } };
  t.ok(Q.set(0, { type: 'magic', kind: 'spell', id: 'Frost' }) && P.session.quick[0].id === 'frost', 'a slot set, kept with the session');
  t.ok(!Q.set(10, { type: 'item', id: 'sword' }) && !Q.set(1, { type: 'thing', id: 'x' }), 'no eleventh slot, nothing that is neither');
  Q.set(1, { type: 'item', id: 'sword' }); Q.set(2, { type: 'item', id: 'book' });
  t.ok(Q.use(0) && A.readyMagic.id === 'frost' && st.magic, 'a spell: chosen, and magic to hand');
  t.ok(Q.use(1) && A.equipped.has('sword') && st.drawn, 'a weapon: worn and drawn');
  const read = []; w.WgPlayBooks = { use: id => read.push(id) };
  t.ok(Q.use(2) && J(read) === '["book"]', 'a book: read');
  t.ok(!Q.use(5), 'an empty slot: nothing');
  A.items.delete('sword'); t.ok(!Q.use(1) && /^sQuickMenu5 /.test(said[0]), 'what is no longer carried: said: ' + J(said));
  A.items.set('sword', 1); A.equipped.clear(); A.equipped.add('sword'); st.drawn = false;
  t.ok(!Q.set(9, { type: 'item', id: 'sword' }) && Q.press(9) && !A.equipped.has('sword') && st.drawn, 'the tenth is bare hands: the weapon off, the fists up');
  { const g = w.WgScripts; w.WgScripts = { state: { globals: new Map([['chargenstate', { v: 10 }]]) } }; t.ok(!Q.press(0), 'not before character creation is over'); w.WgScripts = g; }
  st.swing = { t: 0 }; t.ok(Q.press(0) && Q._queue.length === 1, 'the player busy: it waits');
  for (let i = 0; i < 6; i++) Q.press(0);
  t.ok(Q._queue.length === 4, 'four wait at most');
  st.swing = null; st.magic = false; P.inWorld = () => true; Q.drain();
  t.ok(!Q._queue.length && st.magic, 'free again: all of them run');
  A.down = 1; t.ok(Q.press(0) && Q._queue.length === 1, 'knocked down: it waits'); A.down = 0;
  Q._queue.length = 0;

  // ---- the window: ten slots, a slot's choices, and it holds the world
  M.prepare = () => {}; M.view = () => d.body;
  t.ok(Q.show() && Q.shown() && M.holds(), 'the window is up and holds the world');
  t.ok(d.querySelectorAll('[data-el="MenuQuick_button"]').length === 10 && d.querySelector('[data-q="0"]').textContent.includes('Frostbite'), 'ten slots, each with what it holds');
  d.querySelector('[data-q="4"]').click();
  t.ok(d.querySelector('[data-el="MenuQuickAssign_item"]') && d.querySelector('[data-el="MenuQuickAssign_magic"]'), 'a slot asks for an item or magic');
  d.querySelector('[data-el="MenuQuickAssign_magic"]').click();
  const rows = [...d.querySelectorAll('[data-el="MenuQuickPick_row"]')].map(x => x.textContent);
  t.ok(J(rows) === J(['Ancestor Guardian', 'Fire Bite', 'Frostbite', 'Wand']), 'the magic to choose from: ' + J(rows));
  d.querySelectorAll('[data-el="MenuQuickPick_row"]')[1].click();
  t.ok(P.session.quick[4] && P.session.quick[4].id === 'fire' && d.querySelector('[data-q="4"]').textContent.includes('Fire Bite'), 'chosen: the slot holds it');
  Q.close();
  t.ok(!Q.shown() && !M.holds(), 'closed: the world goes on');
  P.on = false;
};
