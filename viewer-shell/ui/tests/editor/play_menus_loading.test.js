/* Play's menus over a load screen (95_wg_play_menus.js `show`, 95_wg_play.js `loadingScreen`, `shutMenus`): Menu Mode does not
   open while a door's, travel's or a start's load screen is up, a load begun while the records are read keeps it shut, and the
   windows' backs are the game's solid background color. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const DATA = { items: {}, ench: {}, spells: {}, effects: {}, races: {}, classes: {}, signs: {}, factions: {}, skills: {}, heads: {}, player: {}, gmst: {}, effectNames: [] };
  const { w } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play_map.js'], html: '<div id="vpwrap"></div>',
    engine: (c) => (c === 'play_data' ? JSON.stringify(DATA) : {}) });
  w.eval(`var VFS={read:async()=>null}; var WgWalk={st:{encumbrance:0}};
    var WgScripts={actors:new Map(), placed:[], _placeN:0, weapons:new Map(), actorOf(){ let A=this.actors.get('player'); if(!A){ A={attr:[40,50,50,50,50,50,50,50], items:new Map(), equipped:new Set(), pcSkills:new Array(27).fill(30)}; this.actors.set('player', A); } return A; },
      posOf(){ return [10,20,30]; }, cellOf(){ return ''; }};
    var WgPlay={loading:true, loadingScreen(){ return this.loading; }, colors(){ return {background:[0,0,0]}; }};`);
  w.HTMLCanvasElement.prototype.getContext = () => null;
  const M = w.WgMenus, P = w.WgPlay;

  t.ok(await M.show() === false && !M.open, 'not over a load screen');
  P.loading = false;
  const read = M.readStates.bind(M);
  M.readStates = async () => { P.loading = true; return read(); };
  t.ok(await M.show() === false && !M.open, 'a load begun while the records were read keeps it shut');
  M.readStates = read; P.loading = false;
  t.ok(await M.show() === true && M.open, 'opens once the world is up');
  const css = (w.document.getElementById('wgMenuCss') || {}).textContent || '';
  t.ok(/\.wg-win\{[^}]*background:var\(--gm-background,#000\)/.test(css) && !/\.wg-win\{[^}]*rgba\(0,0,0,\.92\)/.test(css), 'the windows\' backs are solid');
  M.close();
};
