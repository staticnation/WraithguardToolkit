/* A folder of replacement icons (CSSE's icon overrides): the Editor's pref (`chooseIconDir`, `setIconDir`,
   src/50_wg_editor_qmenu.js), its menu lines (51_wg_editor_ui.js), and the page asking the engine for an icon
   with it (`readTexture`, 10_preview.js: `icons` on `texture_data`, for Icons\ only) and letting the icons it
   drew go when it changes (`dropIconTextures`). The engine's side: commands.rs `icon_override`. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { page, EDITOR } = require('./harness');

const UI = path.join(__dirname, '..', '..');
const src = (f) => fs.readFileSync(path.join(UI, 'src', f), 'utf8')
  .replace(/^class (\w+)/mg, 'var $1=class $1').replace(/^const (\w+)=/mg, 'var $1=').replace(/^let (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  // The page's texture read, alone.
  const asked = [];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Uint8Array, DataView, ArrayBuffer, TextDecoder, Float32Array, Int32Array,
    window: { addEventListener() {} }, document: {}, performance: { now: () => 0 }, localStorage: { getItem: () => null, setItem() {} },
    $: () => null, escHtml: (s) => String(s), toast() {}, T: (k) => k,
    App: { R: null, texGL: new Map(), loadLog: [], iconDir: '' }, GameData: { sig: 1 },
    VFS: { ok: () => true, norm: (p) => String(p).replace(/\\/g, '/') },
    Engine: { bytes: async (c, a) => { asked.push([c, a]); throw new Error('no engine here'); } },
  };
  vm.createContext(ctx);
  vm.runInContext(src('06_mge.js') + '\n' + src('06_gl.js') + '\n' + src('10_preview.js'), ctx);
  await ctx.loadTexture('icons\\m\\tx_sword.tga');
  await ctx.loadTexture('textures\\tx_a.dds');
  t.ok(asked.length === 2 && asked.every(([c, a]) => c === 'texture_data' && !('icons' in a)), 'no folder: nothing more asked');
  ctx.App.iconDir = 'C:\\Icons Mine';
  ctx.App.texGL.clear();
  asked.length = 0;
  await ctx.loadTexture('icons\\m\\tx_bow.tga');
  await ctx.loadTexture('textures\\tx_b.dds');
  t.ok(asked[0][1].icons === 'C:\\Icons Mine' && !('icons' in asked[1][1]), 'the folder goes with an icon, not a texture: ' + JSON.stringify(asked.map((a) => a[1])));
  ctx.App.texGL.set('icons/m/a.tga', { gl: null });
  ctx.App.texGL.set('textures/b.dds', { gl: null });
  ctx.dropIconTextures();
  t.ok(!ctx.App.texGL.has('icons/m/a.tga') && ctx.App.texGL.has('textures/b.dds'), 'a change lets the icons go, not the textures');

  // The Editor's pref and menu.
  const p = page({ modules: EDITOR, engine: (c) => c === 'editor_tags' ? [['MISC', 1]] : c === 'editor_records' ? { plugins: ['M.esm'], rows: [] } : {} });
  const { w } = p;
  const E = w.WgEditor;
  w.localStorage.setItem('wgEditorPrefs', JSON.stringify({ iconDir: '/home/me/icons' }));
  E._prefsRead = false;
  E.loadPrefs();
  t.ok(E.iconDir === '/home/me/icons' && w.App.iconDir === '/home/me/icons', 'the folder is kept between runs');
  w.Engine.pick = async () => '/data/new icons';
  t.ok(await E.chooseIconDir() === '/data/new icons' && w.App.iconDir === '/data/new icons', 'chosen');
  t.ok(JSON.parse(w.localStorage.getItem('wgEditorPrefs')).iconDir === '/data/new icons', 'and saved');
  w.Engine.pick = async () => null;
  t.ok(await E.chooseIconDir() === null && E.iconDir === '/data/new icons', 'backing out keeps it');
  const items = () => w.WgUI.transformItems();
  const labels = items().map((x) => x.label || '');
  t.ok(labels.includes('Icon folder: new icons') && labels.includes('Stop using the icon folder'), 'the menu names it: ' + labels.filter((l) => /icon/i.test(l)));
  E.setIconDir('');
  t.ok(w.WgUI.transformItems().some((x) => x.label === 'Icon folder…') && !w.WgUI.transformItems().some((x) => x.label === 'Stop using the icon folder'), 'none: the menu offers one');
  t.ok(E.iconDir === '' && w.App.iconDir === '' && JSON.parse(w.localStorage.getItem('wgEditorPrefs')).iconDir === '', 'stopped');
};
