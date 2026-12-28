/* One window at a time in Play (duet_plans/REVIEW.md 17; src/95_wg_play_menus.js `_key`, `over`, `modOver`;
   src/95_wg_play_talk.js `held`, `later`): Esc shuts only the topmost thing (a book or the journal, a modal dialog, a Lua
   mod's own window, a video, then Menu Mode), the menu key does nothing under a dialog or a video, and a script's
   ForceGreeting or a guard's arrest waits until Play's windows are shut instead of opening the dialogue under them. */
'use strict';
const { page } = require('./harness');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

module.exports = async (t) => {
  // ---- Menu Mode's keys
  {
    const { w } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js'],
      html: '<div id="vpwrap"></div>', engine: (c) => (c === 'play_data' ? JSON.stringify({ items: {}, ench: {}, spells: {}, effects: {}, races: {}, classes: {}, signs: {}, factions: {}, skills: {}, heads: {}, player: {}, gmst: {} }) : {}) });
    w.eval(`var VFS={read:async()=>null}; var WgWalk={st:{encumbrance:0}};
      var WgScripts={actors:new Map(), placed:[], weapons:new Map(), inst:new Map(), actorOf(){ let A=this.actors.get('player'); if(!A){ A={key:'player', attr:[50,50,50,50,50,50,50,50], items:new Map(), equipped:new Set(), spells:new Set(), pcSkills:new Array(27).fill(30), hp:50, max:[50, 20, 100]}; this.actors.set('player', A); } return A; }};
      var WgPlay={on:true, session:{started:true}, codeOf:k=>k==='menu'? 'Tab' : null, mouseOf:()=>1, loadingScreen:()=>false};`);
    const M = w.WgMenus;
    M.begin();
    let later = 0; const after = () => later++; w.addEventListener('keydown', after, true);
    const key = (code) => { const e = new w.KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }); w.dispatchEvent(e); return e; };
    const reopen = () => { M.open = true; later = 0; };

    reopen(); key('Escape');
    t.ok(M.open && later === 1, 'Esc does not shut Menu Mode: it is left for the main menu (0x597f20)');

    reopen(); M._dlg.push({ name: 'MenuContents', el: w.document.createElement('div') });
    key('Escape'); t.ok(M.open && later === 1, 'with a container over Menu Mode, Esc leaves Menu Mode open');
    M._cont = { share: true, C: { items: new Map() } };
    key('Tab'); t.ok(M.open && M._dlg.length === 1, 'the menu key shuts nothing over a companion\'s things');
    M._cont = { C: { items: new Map() } };
    key('Tab'); t.ok(!M.open && !M._dlg.length, 'over a container it shuts the container and Menu Mode');

    reopen(); w.WgVideo = { _cur: {} };
    key('Escape'); t.ok(M.open && later === 1, 'during a video, Esc is the video\'s alone');
    key('Tab'); t.ok(M.open, 'and the menu key does nothing to the windows under it');
    w.WgVideo._cur = null;

    reopen(); w.WgPlayLua = { virtual: ['Journal'], running: () => true };
    key('Escape'); t.ok(M.open && later === 1, 'a Lua mod\'s own window is over Menu Mode: its Esc comes first, Menu Mode stays');
    w.WgPlayLua.virtual = [];
    key('Escape'); t.ok(M.open && later === 2, 'and with it gone the next Esc is the main menu\'s');

    // A book read from the inventory: its own listener (added before the menus') takes Esc first.
    reopen(); const book = e => { if (e.code === 'Escape') e.preventDefault(); };
    w.removeEventListener('keydown', after, true); M.end(); M.open = false;
    w.addEventListener('keydown', book, true); M.begin(); M.open = true;
    key('Escape'); t.ok(M.open, 'a book over Menu Mode: one Esc shuts the book, not the inventory behind it');
    w.removeEventListener('keydown', book, true);
    M.end();
  }

  // ---- the dialogue waits for a video or a load screen, and opens over a menu (0x529260)
  {
    const dom = new JSDOM('<!doctype html><body><div id="vpwrap"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://wg.test/' });
    const w = dom.window;
    const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');
    w.eval('var $=(s,r)=>(r||document).querySelector(s); function toast(){}');
    w.eval(require('./harness').source('src/04_dom.js'));
    w.eval(src('95_wg_play_look.js')); w.eval(src('95_wg_play_talk.js'));
    const T = w.WgTalk;
    clearInterval(T._tick);
    let held = false; const asked = [];
    w.WgPlay = { on: true, session: { started: true }, loadingScreen: () => false };
    let menus = true; w.WgMenus = { holds: () => menus };
    w.WgVideo = { covers: () => held };
    T.speakerOf = (x) => { asked.push(x.id); return null; };   // stops talkTo after its guards
    const wait = ms => new Promise(r => setTimeout(r, ms));

    t.ok(!T.held(), 'Menu Mode up: a forced dialogue does not wait for it');
    await T.talkTo({ key: 'm1', id: 'merchant' }, {});
    t.ok(asked.join() === 'merchant' && !T._later, 'it goes on over the windows'); asked.length = 0;
    held = true; t.ok(T.held(), 'a video holds it back');
    const ok = await T.talkTo({ key: 'f1', id: 'fargoth' }, {});
    t.ok(ok === false && asked.length === 0 && T._later && T._later.t.id === 'fargoth', 'a ForceGreeting under a video waits');
    await T.talkTo({ key: 'g1', id: 'guard1' }, { arrest: true });
    t.ok(T._later.t.id === 'guard1' && T._later.opt.arrest, 'the newest one is kept');
    await wait(300);
    t.ok(asked.length === 0, 'still waiting while it plays');
    held = false; await wait(300);
    t.ok(asked.join() === 'guard1' && !T._later, 'the video over: the greeting is tried: ' + asked.join());

    held = true;
    await T.talkTo({ key: 'f1', id: 'fargoth' }, {});
    T.close(true);
    held = false; await wait(300);
    t.ok(asked.join() === 'guard1' && !T._later, 'leaving Play drops a waiting greeting');

    w.WgPlay.loadingScreen = () => true;
    t.ok(T.held(), 'a load screen too holds the dialogue back');
    w.WgPlay.loadingScreen = () => false; menus = false; await T.talkTo({ key: 'f1', id: 'fargoth' }, {});
    t.ok(asked.join() === 'guard1,fargoth', 'with nothing up it goes on at once');
  }
};
