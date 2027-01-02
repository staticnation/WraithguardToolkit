/* Play 2026-12-26 (Static's "1-8", items 4 to 7, page side): the talking mouth (src/18_cellpreview.js `WgBlink` on the head mesh's
   Blink and Talk text keys, `animateLipsync` 0x470780: cs-ghidra/animation_and_nif.md 11), the joystick bindings (src/95_wg_play.js
   `joymap`, `pad`; the game's slot 2, cs-ghidra/ui_menus_and_video.md 13.1), the inventory figure's click (src/06_gl.js `thumbPick`)
   and the gui_state part of Play (src/94_wg_mcp.js `playState`). */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { page } = require('./harness');

const SRC = path.join(__dirname, '..', '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const pickConst = (src, name) => { const i = src.search(new RegExp('^const ' + name + '=', 'm')); const j = src.slice(i).search(/^\};$/m); return src.slice(i, i + j + 2).replace(/^const /, 'var '); };

module.exports = async (t) => {
  const J = JSON.stringify;

  // ---- the talking mouth
  {
    const ctx = { Math, Number, Object, JSON, WgTalk: { lv: -1, lipLevel(k) { return k === 'k1' ? this.lv : -1; } } };
    vm.createContext(ctx);
    vm.runInContext(pickConst(read('18_cellpreview.js'), 'WgBlink'), ctx);
    const B = ctx.WgBlink;
    const c = B.attach({ flags: 8, freq: 1, phase: 0, start: 0, stop: 2, face: [1.0, 1.25, 0.0, 0.8], targets: [] }, () => 0, 'k1');
    t.ok(c.blink.key === 'k1', 'the face morph knows whose voice moves it');
    // The face between blinks is Talk Start's (cs-ghidra/archive/r115_todo_guesses_2.md 3): the head's own, not the controller's start.
    c.face[2] = 0.05;
    t.ok(B.time(c, 0) === 0.05 && B.time(c, 1.9) === 0.05, 'held at the head\'s Talk Start between blinks');
    t.ok(Math.abs(B.time(c, 2.1) - 1.1) < 1e-9, 'the blink runs from Blink Start');
    t.ok(B.time(c, 2.3) === 0.05, 'and ends at Blink Stop (1.25), back to Talk Start, not Blink Start (r115 3)');
    c.face[2] = 0.0;
    ctx.WgTalk.lv = 0.5;
    t.ok(Math.abs(B.time(c, 10) - 0.4) < 1e-9, 'speaking: (Talk Stop - Talk Start) x the level: ' + B.time(c, 10));
    t.ok(c.blink.from === null && c.blink.until >= 10.1, 'no blink while it speaks: one due waits 0.1 s');
    ctx.WgTalk.lv = 2;
    t.ok(Math.abs(B.time(c, 10.05) - 0.8) < 1e-9, 'the level is at most 1');
    ctx.WgTalk.lv = -1;
    t.ok(Math.abs(B.time(c, 10.06) - 0.8) < 1e-9 && Math.abs(B.time(c, 10.14) - 0.8) < 1e-9, 'silent again: the mouth keeps its last pose until the next blink (r115 3)');
    t.ok(Math.abs(B.time(c, 10.16) - 1.01) < 1e-6, 'the blink starts from Blink Start: ' + B.time(c, 10.16));
    t.ok(B.time(c, 10.5) === 0.0, 'and after it Talk Start: the mouth closed');
    // The dead (cs-ghidra/archive/r130_animation.md 1): blinking on until the death animation ends, then one face, kept.
    ctx.WgScripts = { actors: new Map() };
    const A = { key: 'k1', dead: true, _faceAt: 20 };
    ctx.WgScripts.actors.set('k1', A);
    let roll = 37 / 32768;   // rand % 100 = 37: odd, Talk Stop - 0.37 x Talk Start
    c.blink.rand = () => roll; c.blink.until = 19; c.blink.from = null; c.blink.held = null; c.face[2] = 0.1;
    t.ok(Math.abs(B.time(c, 19.1) - 1.1) < 1e-9, 'dying: it blinks on until the death animation ends');
    t.ok(Math.abs(B.time(c, 20) - (0.8 - 0.37 * 0.1)) < 1e-9 && B.time(c, 30) === A._face && B.time(c, 99) === A._face, 'then one face, odd: Talk Stop - f x Talk Start, and never a blink: ' + A._face);
    const D = { key: 'k1', dead: true, _faceAt: 0 }; ctx.WgScripts.actors.set('k1', D); roll = 42 / 32768;
    t.ok(Math.abs(B.time(c, 1) - (1.25 - 0.42 * 1.0)) < 1e-9, 'even: Blink Stop - f x Blink Start: ' + D._face);
    const P = { key: 'k1', dead: true }; ctx.WgScripts.actors.set('k1', P);
    t.ok(B.time(c, 5) === 0.1 && B.time(c, 50) === 0.1, 'placed dead (no death seen): the face between blinks, held (a guess, TODO)');
    P.dead = false; P._face = null; c.blink.from = null; c.blink.until = 60;
    t.ok(B.time(c, 55) === 0.1 && Math.abs(B.time(c, 60.1) - 1.1) < 1e-9, 'alive again: it blinks');
    delete ctx.WgScripts; c.face[2] = 0.0;
    const other = B.attach({ flags: 8, freq: 1, phase: 0, start: 0, stop: 0.3, targets: [] }, () => 0, 'k2');
    t.ok(B.time(other, 1) === 0, 'a head with no text keys keeps the controller\'s window and is not moved by another\'s voice');
  }

  // ---- the figure's pick: the nearest part under the pixel, framed as the portrait is
  {
    const gl = read('06_gl.js');
    const ctx = { Math, Float32Array, Infinity };
    vm.createContext(ctx);
    vm.runInContext(pickConst(gl, 'M4'), ctx);
    const body = m => { const i = gl.indexOf('  ' + m + '('), s = gl.indexOf('{', i); let d = 0, k = s; for (; k < gl.length; k++) { if (gl[k] === '{') d++; else if (gl[k] === '}' && !--d) break; } return gl.slice(i + 2, k + 1); };
    const R = vm.runInContext('({' + body('thumbVP') + ',' + body('thumbPick') + '})', ctx);
    // Two squares facing the eye (which looks along -X from +X at el 0, angle 0): the near one in front, x 10, the far one x -10.
    const sq = (x, item) => ({ item, pos: [x, -50, -50, x, 50, -50, x, 50, 50, x, -50, 50], idx: [0, 1, 2, 0, 2, 3] });
    const near = sq(10, 'cuirass'), far = sq(-10, 'shirt'), h = { c: [0, 0, 0], rz: 100, rxy: 100 };
    t.ok(R.thumbPick(h, 0, 200, { el: 0 }, [far, near], 100, 100) === near, 'the part nearest the eye under the middle pixel');
    t.ok(R.thumbPick(h, 0, 200, { el: 0 }, [far, near], 2, 2) === null, 'nothing in the corner');
  }

  // ---- the joystick bindings and the pad in the world
  {
    const { w } = page({ modules: ['src/04_dom.js', 'src/95_wg_play.js'], html: '<div id="vpwrap"></div>', engine: () => ({}) });
    const P = w.WgPlay;
    P._regKeys = null;
    const m = P.joymap({});
    t.ok(m.activate === 0 && m.use === 1 && m.readyItem === 2 && m.readyMagic === 3 && m.sneak === 4 && m.run === 5 && m.jump === 6 && m.journal === 7 && m.rest === 8 && m.pov === 9 && m.forward === -1,
      'the game\'s joystick defaults: ' + J(m));
    // The registry: slot 2 a joystick's button (device 2) or none; Jump moved to button 3, Rest bound to a key there (no button).
    P._regKeys = { Jump: P.pack({ dev: 0, code: 0x12 }, { dev: 2, code: 3 }), Rest: P.pack({ dev: 0, code: 0x14 }, { dev: 0, code: 0x15 }) };
    const r = P.joymap({});
    t.ok(r.jump === 3 && r.rest === -1 && r.activate === 0, 'the registry\'s joystick buttons: ' + J(r));
    P._regKeys = null;
    t.ok(P.joyStd(0) === 0 && P.joyStd(6) === 8 && P.joyStd(7) === 9 && P.joyStd(9) === 11, 'DirectInput buttons to the standard pad\'s');
    const got = [];
    for (const n of ['keydown', 'keyup']) w.addEventListener(n, e => got.push(n + ' ' + e.code));
    const pad = (pressed, axes) => ({ buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })), axes: axes || [0, 0, 0, 0] });
    P.pad(pad([0]), 0.016);
    t.ok(J(got) === J(['keydown Space']), 'button 0 is Activate: its key pressed: ' + J(got));
    P.pad(pad([], [0, -0.9, 0, 0]), 0.016);
    t.ok(J(got.slice(1)) === J(['keyup Space', 'keydown KeyW']), 'let go; the stick forward is Forward\'s key: ' + J(got));
    const more = got.length; P.pad(pad([], [0, -1, 0, 0]), 0.016);
    t.ok(got.slice(more).join() === 'keydown ShiftLeft' && P.stickSpeed === 1, 'pushed all the way: Run too: ' + J(got.slice(more)));
    P.pad(pad([], [0, -0.28, 0, 0]), 0.016);
    t.ok(got[got.length - 1] === 'keyup ShiftLeft' && P.stickSpeed === 0.4 && P._padHeld.has('forward'), 'a little: slower, at twice the axis: ' + P.stickSpeed);
    t.ok(P.joyAxis(0.1) === 0 && P.joyAxis(-1) === -100 && P.joyAxis(0.55) === 50, 'a tenth of the axis is dead');
    P.padRelease();
    t.ok(got[got.length - 1] === 'keyup KeyW' && !P._padHeld.size, 'everything let go when the pad stops driving');

    // Morrowind.ini's joystick lines (0x565ed5-0x565eed): X Turns 1 without a line and on only at 1; the look axes 6 and 3.
    t.ok(J(P.iniJoystick('')) === J({ xTurns: true, lookUD: 6, lookLR: 3 }), 'no lines: the defaults: ' + J(P.iniJoystick('')));
    t.ok(P.iniJoystick('[General]\r\nJoystick X Turns=0\r\n').xTurns === false && P.iniJoystick('[General]\nJoystick X Turns=2\n').xTurns === false
      && P.iniJoystick('[General]\njoystick x turns = 1\n').xTurns === true && P.iniJoystick('[General]\nJoystick X Turns=\n').xTurns === false,
      'only 1 turns it on; a line with no number is 0');
    t.ok(P.iniJoystick('[Other]\nJoystick X Turns=0\n').xTurns === true && P.iniJoystick('[General]\n;Joystick X Turns=0\n').xTurns === true,
      'only [General] counts, a comment does not');
    const li = P.iniJoystick('[General]\nJoystick Look Up/Down=5\nJoystick Look Left/Right=4\nJoystick Look Up/Down=2\n');
    t.ok(li.lookUD === 5 && li.lookLR === 4, 'the look axes are read, the first line of a name counts: ' + J(li));

    // The left stick's X: turns with X Turns on (the default), slides with it off.
    const turned = []; w.App = { R: { turn: (h, v) => turned.push([h, v]) } };
    P._joyIni = null; let at = got.length;
    P.pad(pad([], [-1, 0, 0, 0]), 1 / 60);
    t.ok(!got.slice(at).includes('keydown KeyA') && turned.length === 1 && turned[0][0] > 0, 'X Turns on: the stick left turns left, no Slide Left: ' + J(got.slice(at)) + J(turned));
    P.padRelease();
    P._joyIni = P.iniJoystick('[General]\nJoystick X Turns=0\n'); at = got.length; turned.length = 0;
    P.pad(pad([], [-1, 0, 0, 0]), 1 / 60);
    t.ok(got.slice(at).includes('keydown KeyA') && !turned.length, 'X Turns off: the stick left is Slide Left\'s key: ' + J(got.slice(at)));
    P.padRelease(); P._joyIni = null; delete w.App;

    // The hat (0x406dc0): a code of 0x20 or more is a direction, 45 degrees a step, a diagonal holding both neighbors.
    t.ok(P.hatDir(pad([])) === -1 && P.hatDir(pad([12])) === 0 && P.hatDir(pad([12, 15])) === 1 && P.hatDir(pad([15])) === 2
      && P.hatDir(pad([13])) === 4 && P.hatDir(pad([13, 14])) === 5 && P.hatDir(pad([14])) === 6 && P.hatDir(pad([12, 14])) === 7,
      'the D-pad as the hat, clockwise from up');
    t.ok(P.hatHolds(0x20, 0) && !P.hatHolds(0x21, 0) && !P.hatHolds(0x27, 0), 'straight up holds only up');
    t.ok(P.hatHolds(0x21, 1) && P.hatHolds(0x20, 1) && P.hatHolds(0x22, 1) && !P.hatHolds(0x23, 1), 'up-right holds itself, up and right');
    t.ok(P.hatHolds(0x27, 7) && P.hatHolds(0x26, 7) && P.hatHolds(0x20, 7), 'up-left holds up too, round the circle');
    t.ok(!P.hatHolds(0x20, -1) && !P.hatHolds(0x28, 0) && !P.hatHolds(0x1f, 0), 'centered or past the eight codes: nothing');
    t.ok(P.joyHeld(pad([0]), 0) && !P.joyHeld(pad([12]), 0x22) && P.joyHeld(pad([12, 15]), 0x22) && !P.joyHeld(pad([]), -1),
      'a binding below 0x20 is a button, from 0x20 the hat');
    const jm = P.joymap({ jump: 0x20 });
    t.ok(jm.jump === 0x20, 'a player\'s hat binding is kept');
    P.padRelease(); at = got.length;
    w.localStorage.setItem('wgPlayJoy', J({ jump: 0x22 }));
    P.pad(pad([15]), 0.016);
    t.ok(got.slice(at).includes('keydown KeyE'), 'Jump bound to the hat\'s right: the D-pad right jumps: ' + J(got.slice(at)));
    P.padRelease(); at = got.length;
    P.pad(pad([12]), 0.016);
    t.ok(!got.slice(at).includes('keydown KeyE'), 'the hat up does not hold right');
    P.padRelease(); w.localStorage.removeItem('wgPlayJoy');
    t.ok(!P.padOwns(), 'with no game under way the pad keeps its own modes');
  }

  // ---- gui_state's Play part
  {
    const src = read('94_wg_mcp.js'), i = src.indexOf('  playState(){'), s = src.indexOf('{', i);
    let d = 0, k = s; for (; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && !--d) break; }
    const A = { name: 'Nerevar', race: 'dark elf', cls: 'Warrior', level: 2, hp: 40, mp: 10.25, fp: 100, max: [50, 10.25, 100] };
    const ctx = { Math, Number, String, Object, Map, Array,
      WgPlay: { session: { started: true } }, WgScripts: { actors: new Map([['player', A]]), posOf: () => [1.04, -2, 3] },
      WgMenus: { open: true, _dlg: [{ name: 'MenuContents' }] }, WgTalk: { open: true, who: { id: 'socucius ergalla', name: 'Socucius Ergalla' } }, WgChargen: { menu: 'choice' } };
    vm.createContext(ctx);
    const M = vm.runInContext('({cellNow(){ return "int:Census Office"; },' + src.slice(i + 2, k + 1) + '})', ctx);
    const st = M.playState();
    t.ok(st.started && st.cell === 'int:Census Office' && J(st.player.position) === '[1,-2,3]' && J(st.player.health) === '[40,50]' && st.player.class === 'Warrior',
      'the player as gui_state reports it: ' + J(st.player));
    t.ok(J(st.menus) === J(['MenuInventory', 'MenuContents', 'chargen:choice', 'MenuDialog']) && st.speaker.name === 'Socucius Ergalla', 'the menus up and the one spoken to: ' + J(st));
  }
};
