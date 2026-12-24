/* Play's load screens (src/95_wg_play_splash.js, cs-ghidra/archive/r50_play_research.md 2): a random Splash picture, never the
   same one twice running, the next after 5 seconds of loading, none from an empty folder; up for a new game and a start
   from a save until the cell is drawn, the intro after it, none for a door, gone after a failed load and on leaving Play. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  let names = ['a.tga', 'b.tga', 'c.tga'];
  const asked = [];
  const { w, d } = page({
    modules: ['src/95_wg_play.js', 'src/96_wg_video.js', 'src/95_wg_play_chargen.js', 'src/95_wg_play_splash.js'],
    html: '<div id="brand"><i>Cell Preview</i></div><button id="btnEditor"></button><div id="vpwrap"></div><div id="suExtra"></div>',
    engine: async (c, a) => {
      if (c === 'splash_list') return { splash: names };
      if (c === 'texture_data') { asked.push(a.path); return new ArrayBuffer(8); }
      throw new Error('not here: ' + c);
    },
  });
  // The texture's reading is 10_preview.js's; a stand-in gives a PNG file named after the path asked for.
  w.readTextureBytes = () => ({ kind: 'file', levels: [{ w: 4, h: 4, data: new Uint8Array([0x89, 0x50]) }] });
  let made = 0; w.URL.createObjectURL = () => 'blob:pic' + (++made); w.URL.revokeObjectURL = () => {};
  const P = w.WgPlay, L = w.WgPlaySplash, C = w.WgChargen;
  const el = () => d.getElementById('wgSplash');

  // In the assembled page: after Play, before 11_events.js.
  const order = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'ORDER'), 'utf8').split(/\r?\n/).map(l => l.trim());
  t.ok(order.indexOf('95_wg_play_splash.js') > order.indexOf('95_wg_play.js') && order.indexOf('95_wg_play_splash.js') < order.indexOf('11_events.js'), 'assembled after Play, before 11_events.js');

  // ---- the pick: never the last one shown; the only one again and again; none from an empty folder.
  let seq = 0; const rnd = () => [0, 0, 0, 0.5][seq++ % 4];
  L._last = '';
  const picks = [L.pick(names, rnd), L.pick(names, rnd), L.pick(names, rnd)];
  t.ok(picks[0] === 'a.tga' && picks[1] === 'b.tga' && picks[2] !== 'b.tga', 'a draw of the last one is drawn again: ' + picks);
  L._last = 'a.tga'; t.ok(L.pick(names, () => 0) === 'b.tga', 'the draws all land on the last one: the one after it');
  let same = 0, prev = null; L._last = '';
  for (let i = 0; i < 300; i++) { const n = L.pick(names); if (n === prev) same++; prev = n; }
  t.ok(same === 0, 'never the same twice running in 300 picks');
  t.ok(L.pick(['only.tga']) === 'only.tga' && L.pick(['only.tga']) === 'only.tga', 'the only one, every time');
  t.ok(L.pick([]) === null, 'an empty folder: none');

  // ---- show, a change after 5 seconds of loading, hide.
  const first = await L.show();
  t.ok(L.shown && el() && !el().hidden && names.includes(first), 'up with a picture: ' + first);
  t.ok(asked[asked.length - 1] === 'splash/' + first && el().querySelector('img').src.startsWith('blob:') && el().classList.contains('pic'), 'read from Splash and stretched over the screen');
  t.ok(el().querySelector('.load span').textContent === 'Loading...' && el().querySelector('.load i').style.width === '10%', 'the bar over it');
  t.ok(!L.step(4.9) && L.current === first, 'no change before 5 seconds');
  t.ok(!L.step(0.1) && L.current === first, 'none at exactly 5 seconds');
  t.ok(L.step(0.2) && L.current !== first && L.current, 'another after 5 seconds: ' + L.current);
  const second = L.current;
  t.ok(!L.step(1) && L.current === second, 'the timer starts again');
  L.hide();
  t.ok(!L.shown && el().hidden && !L.step(10), 'hidden, and the time no longer counts');
  names = [];
  const kept = await L.show();
  t.ok(['a.tga', 'b.tga', 'c.tga'].includes(kept), 'the list is kept until asked afresh: ' + kept);
  L.hide(); L.forget();
  t.ok(await L.show() === null && !el().hidden && el().querySelector('img').hidden && !el().classList.contains('pic'), 'an empty folder: the bar alone, no picture');
  L.hide(); names = ['a.tga', 'b.tga', 'c.tga']; L.forget();

  // ---- Play: a start from a save shows it until the cell is drawn; a plain start does not; a door does not.
  const actors = new Map();
  w.WgScripts = { actors, state: { globals: new Map(), journal: new Map(), day: 16, month: 7, year: 427 }, actorOf() { let A = actors.get('player'); if (!A) actors.set('player', A = { key: 'player' }); return A; } };
  const R = { cam: { tx: 0, ty: 0, tz: 0, az: 0, el: 0, dist: 500 }, setNav() {}, cameraEye() { return [0, 0, 0]; } };
  w.App.R = R; w.App._scene = { origin: [0, 0], cells: [] };
  const seen = [];
  w.WgNav = { go: async spec => { seen.push([spec, L.shown]); } };
  P.setEnabled(true);
  await P.enter();
  await P.start({ cell: '-2,-9', carry: { inventory: [], equipped: [] } });
  t.ok(seen.length === 1 && seen[0][1] === true, 'a save\'s cell loads behind the picture');
  t.ok(!L.shown && el().hidden, 'gone once the cell is drawn');
  seen.length = 0;
  await P.start({ cell: '-2,-9' });
  t.ok(seen.length === 1 && seen[0][1] === false, 'the start form\'s plain Start: no picture');
  w.WgNav.go = async () => { throw new Error('no such cell'); };
  let threw = false;
  try { await P.start({ cell: '-2,-9', carry: { inventory: [] } }); } catch (_) { threw = true; }
  t.ok(threw && !L.shown && el().hidden, 'a failed load: hidden');
  let atDoor = null;
  w.doorTarget = door => (door && door.pos ? { kind: 'int', name: door.cell, label: door.cell } : null);
  w.schedulePreview = () => { atDoor = L.shown; w.App._scene = { origin: [0, 0], cells: [] }; };
  P.FADE = 1;
  await P.goDoor({ cell: 'Balmora, Council Club', pos: [1, 2, 3] });
  t.ok(atDoor === false && !L.shown, 'through a door: the fade and the bar, no picture');

  // ---- a new game: the picture from the start until the prison ship is drawn, the intro after it.
  const ran = [];
  // The menus as far as a new game asks them: the records load; anything else asked of them does nothing.
  const menus = { allowed: { stats: true }, load: async () => true, rec() { return null; }, slotOf() { return null; }, item() { return null; } };
  w.WgMenus = new Proxy(menus, { get: (o, k) => (k in o ? o[k] : (typeof k === 'string' ? () => {} : undefined)) });
  Object.assign(w.WgScripts, { on: false, setOn(v) { this.on = v; }, reset() {}, loadGlobals: async () => {}, start: n => ran.push(n) });
  w.WgNav.go = async spec => { seen.push([spec, L.shown]); };
  let atIntro = null; P.intro = async () => { atIntro = L.shown; return true; };
  seen.length = 0;
  const ok = await C.newGame();
  t.ok(ok && seen.length === 1 && seen[0][0] === 'int:Imperial Prison Ship' && seen[0][1] === true, 'the prison ship loads behind the picture: ' + JSON.stringify(seen));
  t.ok(atIntro === false && !L.shown && ran[0] === 'Main', 'the intro plays after it, not under it');
  // A video playing when a load screen comes up is stopped (`displaySplashScreen`).
  let stopped = 0; const was = w.WgVideo.stopAll; w.WgVideo.stopAll = () => { stopped++; };
  await L.show(); t.ok(stopped === 1, 'a video is stopped for it'); w.WgVideo.stopAll = was;
  // ---- leaving Play takes it down.
  P.leave();
  t.ok(!L.shown && el().hidden, 'left: hidden');
};
