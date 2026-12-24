/* The Editor's Preferences (the Construction Set's, cs-ghidra/archive/r2_load_prefs.md question 5): object move
   and rotate speed, camera rotate, zoom and pan speed, the landscape edit multiplier - each a
   multiplier, 0.1 - 10, 1 as the viewer was. Each scales its motion; 1 changes nothing; they are
   kept with the snap settings; they clamp. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8');
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  const p = page({
    modules: EDITOR,
    links: { editRecord: 'r', editPending: 'pend', editVerify: 'ver' },
    engine: (c) => c === 'editor_tags' ? [['MISC', 1]] : c === 'editor_records' ? { plugins: [], rows: [] } : {},
    answer: (url) => url === 'pend' ? [] : url === 'ver' ? { checked: 0, findings: [] } : {},
  });
  const { w } = p;
  const E = w.WgEditor;
  w.localStorage.clear();
  await E.enter();
  E.rotWorld = false;    // the harness has no refMatrix, which the world-axes turn needs
  E.gridOn = false; E.angleOn = false;

  // Defaults: all 1, and clamping.
  t.ok(E.MUL_KEYS.every(k => E.prefMul(k) === 1), 'every multiplier is 1 to start with');
  t.ok(E.setMul('objMove', 50) === 10 && E.setMul('objMove', 0) === 0.1 && E.setMul('objMove', -3) === 0.1, 'clamped to 0.1 - 10');
  t.ok(E.setMul('objMove', 'abc') === 1 && E.setMul('objMove', NaN) === 1 && E.setMul('objMove', Infinity) === 1, 'not a number: back to 1');
  t.ok(E.setMul('objMove', 2.5) === 2.5 && E.prefMul('objMove') === 2.5, 'a value in range is kept as is');
  t.ok(E.setMul('nonsense', 3) === 1 && !('nonsense' in E.mul), 'an unknown name is ignored');
  E.setMul('objMove', 1);

  // The drag.
  const hit = { id: 'chair', refKey: 'm.esm:5', m: [1,0,0,1000, 0,1,0,2000, 0,0,1,300], wpos: [100003, 200007, 300.5], rot: [0.1, 0.2, 0.3], scale: 1 };
  const sel = { hit, ref: { cell: 'Vault', origin: 'm.esm', refr: 5 } };
  const cv = w.document.createElement('canvas');
  w.App.R = { cv, pickAt: () => hit, rayAt: (x, y) => ({ eye: [x, y, 1000], dir: [0, 0, -1] }),
    setStaticHighlight() {}, setSelection() {}, pickables: [hit], cam: { az: 0.7, el: 0.3, dist: 2600, tx: 10, ty: 20, tz: 30, vs: 1 } };
  E._sel = sel; E._group = [];
  E.selected = () => sel;
  const sent = []; E.sendRef = async (r, s) => { sent.push(s); return true; };
  const sentAll = []; E.sendRefs = async (items) => { sentAll.push(items); return true; };
  const drag = (o, to, hold) => {
    E.held.clear(); (hold || []).forEach(k => E.held.add(k));
    const g = E.grab(Object.assign({ button: 0, clientX: 0, clientY: 0 }, o));
    g.move(Object.assign({ clientX: to[0], clientY: to[1] }, o)); g.end();
    E.held.clear();
    return sent.pop();
  };
  const field = (s, n) => s.find(x => x[0] === n)[1];

  // Move: a slide, X, and a lift (Z held).
  const slide = () => field(drag({}, [100, 50]), 'translation');
  const base = slide();
  t.ok(near(base[0], 100003 + 100) && near(base[1], 200007 + 50), 'at 1 a slide follows the pointer: ' + base);
  E.setMul('objMove', 2);
  const s2 = slide();
  t.ok(near(s2[0] - 100003, 2 * (base[0] - 100003)) && near(s2[1] - 200007, 2 * (base[1] - 200007)), 'at 2 it goes twice as far: ' + s2);
  E.setMul('objMove', 0.5);
  const s05 = slide();
  t.ok(near(s05[0] - 100003, 50) && near(s05[1] - 200007, 25), 'at 0.5, half: ' + s05);
  t.ok(near(field(drag({}, [100, 50], ['x']), 'translation')[1], 200007), 'X held still moves along X only');
  const lift1 = (E.setMul('objMove', 1), field(drag({}, [0, 40], ['z']), 'translation')[2]);
  E.setMul('objMove', 3);
  const lift3 = field(drag({}, [0, 40], ['z']), 'translation')[2];
  t.ok(lift1 !== 300.5 && near(lift3 - 300.5, 3 * (lift1 - 300.5)), 'a lift (Z held) scales too: ' + lift1 + ' ' + lift3);

  // Turn: Shift-drag and right-drag.
  E.setMul('objMove', 1);
  const turn1 = field(drag({ shiftKey: true }, [100, 0]), 'rotation')[2] - 0.3;
  E.setMul('objRot', 2);
  const turn2 = field(drag({ shiftKey: true }, [100, 0]), 'rotation')[2] - 0.3;
  t.ok(near(turn1, 100 * E.TURN) && near(turn2, 2 * turn1), 'a turn scales with the rotate speed: ' + turn1 + ' ' + turn2);
  const rt = field(drag({ button: 2 }, [100, 0]), 'rotation')[2] - 0.3;
  t.ok(near(rt, turn2), 'the right-drag turn too');
  E.setMul('objRot', 1);
  t.ok(near(field(drag({}, [100, 50]), 'translation')[0], base[0]) && near(field(drag({ shiftKey: true }, [100, 0]), 'rotation')[2] - 0.3, turn1), 'back at 1: as it was');
  t.ok(!(w.document.querySelector('#edPrefs')), 'the panel is not built until asked for');

  // A group drag.
  const hit2 = { id: 'bed', refKey: 'm.esm:6', m: [1,0,0,5000, 0,1,0,5000, 0,0,1,0], wpos: [5000, 5000, 0], rot: [0,0,0], scale: 1 };
  E.group = () => [{ hit, ref: sel.ref }, { hit: hit2, ref: { cell: 'Vault', origin: 'm.esm', refr: 6 } }];
  const gdrag = () => { const g = E.grab({ button: 0, clientX: 0, clientY: 0 }); g.move({ clientX: 100, clientY: 0 }); return g.end().then(() => sentAll.pop()); };
  const g1 = (await gdrag())[1][1][0][1],
    g2 = (E.setMul('objMove', 2), (await gdrag())[1][1][0][1]);
  t.ok(near(g1[0] - 5000, 100) && near(g2[0] - 5000, 200), 'a group moves by the multiplier too: ' + g1[0] + ' ' + g2[0]);
  E.group = Object.getPrototypeOf(E).group || E.group;
  E.setMul('objMove', 1);

  // Persistence, as the snap settings.
  E.grid = 128;
  E.setMul('camRot', 2); E.setMul('camZoom', 0.5); E.setMul('camPan', 4); E.setMul('land', 1.5); E.setMul('objMove', 3); E.setMul('objRot', 0.2);
  const stored = JSON.parse(w.localStorage.getItem('wgEditorPrefs'));
  t.ok(stored.grid === 128 && stored.mul && stored.mul.camRot === 2 && stored.mul.land === 1.5, 'kept in wgEditorPrefs, beside the snap settings: ' + JSON.stringify(stored));
  Object.assign(E.mul, { objMove: 1, objRot: 1, camRot: 1, camZoom: 1, camPan: 1, land: 1 });
  E._prefsRead = false; E.grid = 64; E.loadPrefs();
  t.ok(E.grid === 128 && E.mul.camRot === 2 && E.mul.camZoom === 0.5 && E.mul.camPan === 4 && E.mul.land === 1.5 && E.mul.objMove === 3 && E.mul.objRot === 0.2, 'read back: ' + JSON.stringify(E.mul));
  w.localStorage.setItem('wgEditorPrefs', JSON.stringify({ grid: 32, mul: { objMove: 99, camRot: 'x', land: -1, camPan: 7 } }));
  E.mul.camZoom = 1; E._prefsRead = false; E.loadPrefs();
  t.ok(E.mul.objMove === 10 && E.mul.camRot === 1 && E.mul.land === 0.1 && E.mul.camPan === 7, 'a stored value out of range or not a number is clamped or 1: ' + JSON.stringify(E.mul));
  w.localStorage.setItem('wgEditorPrefs', JSON.stringify({ grid: 32 }));
  E._prefsRead = false; E.loadPrefs();
  t.ok(E.grid === 32 && E.mul.camPan === 7, 'settings kept from before this one (no "mul") load, and leave the multipliers');

  // The panel.
  E.showPrefs();
  const el = w.document.querySelector('#edPrefs');
  const inp = k => el.querySelector('[data-mul="' + k + '"]');
  t.ok(el && !el.hidden && E.MUL_KEYS.every(k => inp(k)), 'the panel has a field for each');
  t.ok(inp('camPan').value === '7' && inp('objMove').value === '10', 'showing the stored values');
  inp('camZoom').value = '99'; inp('camZoom').dispatchEvent(new w.Event('change'));
  t.ok(E.mul.camZoom === 10 && inp('camZoom').value === '10', 'a field clamps what is typed');
  inp('land').value = 'junk'; inp('land').dispatchEvent(new w.Event('change'));
  t.ok(E.mul.land === 1 && inp('land').value === '1', 'junk is 1');
  el.querySelector('#edPrReset').click();
  t.ok(E.MUL_KEYS.every(k => E.mul[k] === 1 && inp(k).value === '1'), 'Reset puts every one back to 1');
  t.ok(/kept as you make them/.test(el.textContent) && !/autosave\s*:/i.test(el.textContent), 'the help says edits are kept as they are made (no autosave setting)');

  // The camera: the renderer's own code, with the Editor on or off.
  const rctx = { console, Math, window: { addEventListener() {} }, document: {}, performance: { now: () => 0 }, WgEditor: { on: true, prefMul: k => ({ camRot: 2, camZoom: 3, camPan: 4 })[k] } };
  vm.createContext(rctx);
  vm.runInContext(src('06_mge.js').replace(/^class (\w+)/mg, 'var $1=class $1') + '\n' + src('06_gl.js').replace(/^class (\w+)/mg, 'var $1=class $1'), rctx);
  const RP = rctx.Renderer.prototype;
  const rot = [];
  const fake = { camScale: RP.camScale, lookRate: () => 100, nav: 'orbit', _rotate: (a, b) => rot.push(a, b) };
  RP.turn.call(fake, 0.1, 0.05, false);
  t.ok(near(rot[0], 0.2) && near(rot[1], 0.1), 'the camera turn is scaled by Camera rotate: ' + rot);
  t.ok(RP.camScale.call(fake, 'camZoom') === 3 && RP.camScale.call(fake, 'camPan') === 4, 'zoom and pan have theirs');
  rctx.WgEditor.on = false;
  rot.length = 0; RP.turn.call(fake, 0.1, 0.05, false);
  t.ok(near(rot[0], 0.1) && near(rot[1], 0.05) && RP.camScale.call(fake, 'camPan') === 1, 'with the Editor off the camera is as it was');
  rctx.WgEditor = undefined;
  t.ok(RP.camScale.call(fake, 'camPan') === 1, 'and without an Editor');
  const gl = src('06_gl.js');
  t.ok(/Math\.pow\(e\.deltaY>0\? 1\.11 : 0\.9, this\.camScale\('camZoom'\)\)/.test(gl), 'the wheel\'s step goes through the zoom speed (1 leaves 1.11 and 0.9)');
  t.ok(/\*this\.camScale\('camPan'\);/.test(gl), 'the pan\'s world units per pixel go through the pan speed');
  t.ok(Math.pow(1.11, 1) === 1.11 && Math.pow(0.9, 1) === 0.9, 'zoom at 1 is the step it was');

  // The land brushes.
  const got = [];
  let lm = 1;
  const pctx = { Math, Map, Set, Object, isFinite, JSON, WgLandBrush: {}, BrushSize: { pos: () => 50, radius: () => 400 }, App: { R: { opts: {}, dirty: false }, _scene: { origin: [0, 0], cells: [] } },
    WgEditor: { prefMul: k => k === 'land' ? lm : 1 }, localStorage: { getItem: () => null, setItem() {} }, $: () => null, toast() {}, navigator: { userAgent: 'test' } };
  vm.createContext(pctx);
  vm.runInContext(src('67_wg_land.js').replace(/^const (\w+)=/mg, 'var $1='), pctx);
  const L = pctx.WgLand;
  L.cells = () => new Map([['0,0', {}]]);
  L.radius = () => 100; L.snapshot = () => {};
  L.dabHeight = (c, x, y, m) => got.push(['h', m]);
  L.dabColor = (c, x, y, tt, m) => got.push(['c', m]);
  L.dabTexture = () => got.push(['t']);
  L.dabMask = (c, x, y, m) => got.push(['m', m]);
  L.mode = 'height'; L.applyDabs([[0, 0, 0.5]]);
  t.ok(got.pop().join() === 'h,0.5', 'at 1 a height dab is as it was');
  lm = 3; L.applyDabs([[0, 0, 0.5]]);
  t.ok(got.pop().join() === 'h,1.5', 'a height dab scales by the landscape multiplier');
  L.mode = 'color'; L.applyDabs([[0, 0, 0.5]]);
  t.ok(got.pop().join() === 'c,1.5', 'and a color dab');
  L.mode = 'mask'; L.applyDabs([[0, 0, 0.5]]);
  t.ok(got.pop().join() === 'm,0.5', 'the page\'s own mask is not the land: unscaled');
};
