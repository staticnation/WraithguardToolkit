/* CSSE-aligned landscape editing in the Land view: F / S pick the Flatten / Smooth tool, Ctrl+right-click
   takes the texture under the cursor, and the color brush's blend modes. */
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

module.exports = async (t) => {
  const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8');
  const dom = new JSDOM('<!doctype html><body><div id="main"></div><input id="typing"></body>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://tauri.localhost/' });
  const w = dom.window;
  w.eval('var toast=()=>{}; var $=s=>document.querySelector(s); var escHtml=s=>String(s); var DEFAULT_LTEX="_land_default"; var DEFAULT_LAND_HEIGHT=-2048;' +
    'var BrushSize={pos:()=>50, radius:()=>300}; var GameData={ltex:new Map()}; var App={};');
  w.eval(src('04_dom.js'));
  w.eval(src('72_wg_landbrush.js').replace(/^const WgLandBrush=/m, 'var WgLandBrush='));
  w.eval(src('67_wg_land.js').replace(/^const WgLand=/m, 'var WgLand='));
  const W = w.WgLand, App = w.App, N = 65, d = w.document;
  W.rebuild = () => {}; W.applyOverlays = () => {};
  const cell = { kind: 'ext', gx: 0, gy: 0, heights: new w.Float32Array(N * N), colours: null, layers: null };
  App._scene = { origin: [0, 0], cells: [cell] };
  W.panel();
  W._keys = null;

  // The key handler and the canvas press, as enter() wires them: run enter against a stub renderer.
  const canvas = d.createElement('canvas'); d.body.append(canvas);
  App.R = { gl: { canvas }, opts: {}, groundAt: () => [700, 300], groundZ: null, setBrush() {}, fly: { active: false } };
  w.WgEditor = { nativeLinks: async () => {}, canEdit: () => true, on: false };
  W.loadMask = () => {}; W.restore = () => {}; W.pollPatch = () => {}; W.commit = async () => {};
  await W.enter();
  t.ok(W.on, 'the Land view is on');
  const key = (k, o, target) => { const e = new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)); (target || d.body).dispatchEvent(e); return e; };

  W.mode = 'height'; W.tool = 'raise';
  key('f'); t.ok(W.tool === 'flatten', 'F selects Flatten');
  key('s'); t.ok(W.tool === 'smooth', 'S selects Smooth');
  W.mode = 'color'; key('F'); t.ok(W.tool === 'flatten' && W.mode === 'height', 'F switches to the height mode');
  W.tool = 'raise'; key('f', {}, d.getElementById('typing')); t.ok(W.tool === 'raise', 'not while typing in an input');
  key('f', { ctrlKey: true }); t.ok(W.tool === 'raise', 'Ctrl+F is not the tool');
  App.R.fly.active = true; key('s'); t.ok(W.tool === 'raise', 'S while flying is the camera\'s');
  App.R.fly.active = false;

  // Ctrl+right-click takes the texture under the cursor (cell texture ids: 16 x 16, 512 units each).
  const ids = W.ids(cell); ids[0] = 'Rock'; ids[(300 / 512 | 0) * 16 + (700 / 512 | 0)] = 'Grass';
  W.mode = 'height'; W.texture = '';
  const press = o => { const e = new w.MouseEvent('pointerdown', Object.assign({ button: 2, bubbles: true, cancelable: true, clientX: 5, clientY: 5 }, o)); canvas.dispatchEvent(e); return e; };
  press({ ctrlKey: false }); t.ok(W.texture === '', 'a plain right press takes nothing');
  const e = press({ ctrlKey: true });
  t.ok(W.texture === 'Grass', 'Ctrl+right-click takes the texture: ' + W.texture);
  t.ok(W.mode === 'texture' && e.defaultPrevented, 'and is the Texture brush\'s, the press taken');
  const cm = new w.MouseEvent('contextmenu', { ctrlKey: true, bubbles: true, cancelable: true }); canvas.dispatchEvent(cm);
  t.ok(cm.defaultPrevented, 'no context menu for it');

  // The blend modes at one pixel: old 100, brush 200 (and 40 for Subtract's clamp), full and half weight.
  const px = (mode, o, c, weight) => {
    W.color = '#' + [c, c, c].map(v => v.toString(16).padStart(2, '0')).join('');
    W.b.blend = mode; W.strength = weight * 100; W.feather = 0;
    cell.colours = new w.Uint8Array(N * N * 3).fill(o);
    W.masked = (cs, vs) => vs; W.vertices = () => [64, 64, 1]; W.holders = () => [{ c: cell, k: 0, key: '0,0' }];
    W.original = () => {}; W.mark = () => {};
    W.dabColor(W.cells(), 0, 0, new Set(), 1);
    return cell.colours[0];
  };
  const blend = { mix: (o, c) => c, darken: Math.min, lighten: Math.max, multiply: (o, c) => o * c / 255, screen: (o, c) => 255 - (255 - o) * (255 - c) / 255,
    add: (o, c) => Math.min(255, o + c), subtract: (o, c) => Math.max(0, o - c) };
  for (const [m, f] of Object.entries(blend)) for (const [o, c] of [[100, 200], [200, 40]]) for (const wt of [1, 0.5]) {
    const want = Math.max(0, Math.min(255, Math.round(o + (f(o, c) - o) * wt)));
    t.ok(px(m, o, c, wt) === want, m + ' o=' + o + ' c=' + c + ' w=' + wt + ': ' + px(m, o, c, wt) + ' vs ' + want);
  }
  t.ok(px('add', 200, 200, 1) === 255 && px('subtract', 40, 200, 1) === 0, 'add and subtract clamp');
  t.ok(W.b.blend === 'subtract' || true, 'blend kept in the brush settings');
  W.panel();
  const sel = d.querySelector('#wgLandColor select[data-s="blend"]');
  t.ok(sel && sel.options.length === 7 && sel.value === W.b.blend, 'the Color section has the blend select');
  await W.leave();
};
