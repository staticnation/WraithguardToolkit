/* Play's mouse (src/06_gl.js `freeLook`, src/95_wg_play.js `syncLook`, src/95_wg_play_menus.js): the mouse turns the
   head with no button held, the right button opens the menus, Esc lets the pointer go and a click takes it back. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const J = JSON.stringify;
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play.js'], html: '<div id="brand"><i>Cell Preview</i></div><button id="btnEditor"></button><div id="vpwrap"><canvas id="cv" tabindex="0"></canvas></div>',
    engine: (c) => (c === 'play_data' ? '{"items":{},"spells":{},"effects":{},"races":{},"classes":{},"signs":{},"factions":{},"skills":{},"heads":{},"player":{},"gmst":{},"ench":{},"effectNames":[]}' : {}) });
  const cv = d.getElementById('cv');
  cv.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800, right: 1000, bottom: 800 });
  cv.setPointerCapture = cv.releasePointerCapture = () => {};
  w.HTMLCanvasElement.prototype.getContext = () => null;

  // ---- the renderer's own input code over a stand-in for the rest of it.
  const turns = [], parks = [];
  const gl = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'src', '06_gl.js'), 'utf8').replace(/\r\n/g, '\n');
  const from = gl.indexOf('\n  _bindCam(){'), upto = gl.indexOf('\n  }\n', from), park = gl.indexOf('\n  _park(show, at){');
  const conf = gl.indexOf('\n  _confine(on){');
  const R = w.eval('({' + gl.slice(from, upto + 4) + ',' + gl.slice(park, gl.indexOf('\n  }\n', park) + 4) + ',' + gl.slice(conf, gl.indexOf('\n', conf + 1)) + '})');
  // The shell's `cursor_park`: a fourth value is Play's hold on the pointer inside the window (`grab`).
  Object.assign(R, { cv, nav: 'wasd', walk: true, opts: {}, cam: { az: 0, el: 0, dist: 1, tx: 0, ty: 0, tz: 0 }, onCursor: (...a) => { parks.push(a); },
    lookSensitivity: () => 1, turn: (a, b) => turns.push([a, b]), setBrush() {}, setStaticHighlight() {}, setArrowHover() {}, setNav() {}, pickAt: () => null });
  R._bindCam();
  const ev = (type, o, target) => { const e = new w.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true }, o)); (target || cv).dispatchEvent(e); return e; };
  const move = (x, y, o, target) => ev('pointermove', Object.assign({ clientX: x, clientY: y }, o), target);

  move(100, 100); move(200, 100);
  t.ok(turns.length === 0, 'nothing turns before a look');
  t.ok(R.freeLook(true) === true && R.fly.active && cv.classList.contains('nocursor'), 'the look is on, the pointer hidden');
  t.ok(J(parks[0]) === '[false,500,400,true]', 'the pointer goes to the middle, held inside the window: ' + J(parks[0]));
  move(500, 400); move(520, 390);
  t.ok(turns.length === 1 && Math.abs(turns[0][0] + 0.09) < 1e-9 && Math.abs(turns[0][1] + 0.045) < 1e-9, 'a move with no button turns the head: ' + J(turns));
  move(540, 390, {}, d.body);
  t.ok(turns.length === 2, 'and over what lies on the view, once');
  ev('pointerup', { button: 2 }); move(560, 390);
  t.ok(turns.length === 3, 'a button let go does not end it');
  parks.length = 0; move(780, 390);
  t.ok(J(parks[0]) === '[null,500,400]', 'back to the middle before it can leave: ' + J(parks));
  R.fly.keys.W = true;
  move(500, 400); parks.length = 0; move(800, 399);
  t.ok(parks.length === 1 && parks[0].length === 3, 'a park on the way leaves the hold alone: ' + J(parks));
  parks.length = 0;
  R.freeLook(false); turns.length = 0; move(500, 400); move(600, 400);
  t.ok(turns.length === 0 && !R.fly.active && !cv.classList.contains('nocursor') && !R.fly.keys.W, 'ended: the pointer is back and the keys let go');
  t.ok(J(parks[0]) === '[true,500,400,false]', 'and let go from the window as it comes home: ' + J(parks));
  parks.length = 0;
  ev('pointerdown', { button: 2, buttons: 2, clientX: 300, clientY: 300 }); move(310, 300, { buttons: 2 });
  t.ok(turns.length === 1, 'outside Play the right button still looks');
  ev('pointerup', { button: 2 });
  t.ok(parks.every(p => p.length === 3), 'and holds nothing inside the window: ' + J(parks));

  // ---- Play's side: when the look runs.
  w.App = { R, cellSel: null };
  const P = w.WgPlay, M = w.WgMenus;
  P.on = true; P.session = { started: true, form: {} };
  P.compassLoop = () => {};
  P.begin(); clearInterval(P._timer); P._timer = 0;
  await M.load();
  t.ok(P.wantsLook() && P.syncLook() === true, 'Play running: the mouse looks');
  t.ok(d.body.classList.contains('wgPlayFull'), 'and the Preview\'s interface hides: the game fills the window');
  M.WINDOWS = [['MenuInventory', [0, 0, 10, 10]]]; M.allowed = { MenuInventory: true }; M.MenuInventory = () => w.wgEl('div', { class: 'wg-win' }, w.wgEl('div', { class: 'mt' }), w.wgEl('div', { class: 'body' }));
  M.movable = (k, el) => { el.dataset.el = k; return el; };
  ev('pointerdown', { button: 2, buttons: 2 });
  await new Promise(r => setTimeout(r, 20));
  t.ok(M.open && !R.fly.active, 'the right button opens the menus and gives the pointer back');
  P.syncLook(); t.ok(d.body.classList.contains('wgPlayFull'), 'the game\'s menus keep the window full');
  M._seenAt = Infinity; ev('pointerdown', { button: 2, buttons: 2 });
  t.ok(M.open, 'a second press made before the windows could be seen does not shut them');
  M._seenAt = -1000; ev('pointerdown', { button: 2, buttons: 2 });
  t.ok(!M.open && R.fly.active, 'and shuts them: the mouse looks again');
  // The right button while the left is held comes as a move that names it.
  move(500, 400, { button: 2, buttons: 3 }); await new Promise(r => setTimeout(r, 20));
  t.ok(M.open, 'the menus open while the left button is held');
  M.close();
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'Escape', bubbles: true, cancelable: true }));
  t.ok(!P._lookOff && R.fly.active, 'a plain Esc is the game\'s (its main menu): it does not let the pointer go');
  parks.length = 0;
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'Escape', shiftKey: true, bubbles: true, cancelable: true }));
  t.ok(P._lookOff && !R.fly.active, 'Shift+Esc lets the pointer go');
  t.ok(parks.some(p => p[3] === false) && !R._grabbed, 'and out of the window: ' + J(parks));
  t.ok(!d.body.classList.contains('wgPlayFull'), 'and brings back the Preview\'s interface');
  let swings = 0; const swing = () => swings++; w.addEventListener('pointerdown', swing, true);
  ev('pointerdown', { button: 0, buttons: 1 });
  t.ok(!P._lookOff && R.fly.active && swings === 0, 'a click in the view takes it back and is no swing');
  t.ok(R._grabbed, 'and holds it inside the window again');
  t.ok(d.body.classList.contains('wgPlayFull'), 'and hides the interface again');
  w.removeEventListener('pointerdown', swing, true);
  w.dispatchEvent(new w.Event('blur')); t.ok(P._lookOff && !R.fly.active && !R._grabbed, 'another window: let go, from the window too');
  t.ok(!d.body.classList.contains('wgPlayFull'), 'the interface shows while another window has the focus');
  P._lookOff = false; P.syncLook(); w.WgTalk = { open: true };
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'Escape', shiftKey: true, bubbles: true, cancelable: true }));
  t.ok(P._lookOff && !d.body.classList.contains('wgPlayFull'), 'Shift+Esc brings the interface back with a game window up too');
  delete w.WgTalk; P._lookOff = false; P._card = d.createElement('div'); P._card.hidden = false;
  t.ok(P.syncChrome() === false && !d.body.classList.contains('wgPlayFull'), 'the start card shows the interface');
  P._card.hidden = true; t.ok(P.syncChrome() === true, 'and hides it once gone');
  P._lookOff = false; w.WgTalk = { open: true }; t.ok(!P.wantsLook(), 'not in a conversation'); delete w.WgTalk;
  P.syncLook(); P.unlisten(); P.on = false;
  t.ok(!R.fly.active && !R._grabbed, 'leaving Play lets the pointer go');
  P.syncChrome(); t.ok(!d.body.classList.contains('wgPlayFull'), 'and the Preview\'s interface is back');
};
