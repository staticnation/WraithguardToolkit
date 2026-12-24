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
    t.ok(!M.open && later === 0, 'with nothing over it, Esc shuts Menu Mode and no later listener sees that Esc');

    reopen(); M._dlg.push({ name: 'MenuContents', el: w.document.createElement('div') });
    key('Escape'); t.ok(M.open && later === 1, 'with a container over Menu Mode, Esc leaves Menu Mode open');
    key('Tab'); t.ok(M.open, 'and the menu key does not shut it from under the container');
    M._dlg.length = 0;

    reopen(); w.WgVideo = { _cur: {} };
    key('Escape'); t.ok(M.open && later === 1, 'during a video, Esc is the video\'s alone');
    key('Tab'); t.ok(M.open, 'and the menu key does nothing to the windows under it');
    w.WgVideo._cur = null;

    reopen(); w.WgPlayLua = { virtual: ['Journal'], running: () => true };
    key('Escape'); t.ok(M.open && later === 1, 'a Lua mod\'s own window is over Menu Mode: its Esc comes first, Menu Mode stays');
    w.WgPlayLua.virtual = [];
    key('Escape'); t.ok(!M.open, 'the next Esc shuts Menu Mode');

    // A book read from the inventory: its own listener (added before the menus') takes Esc first.
    reopen(); const book = e => { if (e.code === 'Escape') e.preventDefault(); };
    w.removeEventListener('keydown', after, true); M.end(); M.open = false;
    w.addEventListener('keydown', book, true); M.begin(); M.open = true;
    key('Escape'); t.ok(M.open, 'a book over Menu Mode: one Esc shuts the book, not the inventory behind it');
    w.removeEventListener('keydown', book, true);
    M.end();
  }

  // ---- the dialogue waits for Play's windows
  {
    const dom = new JSDOM('<!doctype html><body><div id="vpwrap"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://wg.test/' });
    const w = dom.window;
    const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');
    w.eval('var $=(s,r)=>(r||document).querySelector(s); function toast(){}');
    w.eval(require('./harness').source('src/04_dom.js'));
    w.eval(src('95_wg_play_look.js')); w.eval(src('95_wg_play_talk.js'));
    const T = w.WgTalk;
    clearInterval(T._tick);
    let held = true; const asked = [];
    w.WgPlay = { on: true, session: { started: true }, loadingScreen: () => false };
    w.WgMenus = { holds: () => held };
    T.speakerOf = (x) => { asked.push(x.id); return null; };   // stops talkTo after its guards
    const wait = ms => new Promise(r => setTimeout(r, ms));

    t.ok(T.held(), 'Menu Mode up: the dialogue would open under it');
    const ok = await T.talkTo({ key: 'f1', id: 'fargoth' }, {});
    t.ok(ok === false && asked.length === 0 && T._later && T._later.t.id === 'fargoth', 'a ForceGreeting under Menu Mode waits');
    await T.talkTo({ key: 'g1', id: 'guard1' }, { arrest: true });
    t.ok(T._later.t.id === 'guard1' && T._later.opt.arrest, 'the newest one is kept');
    await wait(300);
    t.ok(asked.length === 0, 'still waiting while the windows are up');
    held = false; await wait(300);
    t.ok(asked.join() === 'guard1' && !T._later, 'the windows shut: the greeting is tried: ' + asked.join());

    held = true; w.WgMenus.holds = () => held;
    await T.talkTo({ key: 'f1', id: 'fargoth' }, {});
    T.close(true);
    held = false; await wait(300);
    t.ok(asked.join() === 'guard1' && !T._later, 'leaving Play drops a waiting greeting');

    w.WgVideo = { covers: () => true };
    t.ok(T.held(), 'a video too holds the dialogue back');
    w.WgVideo.covers = () => false;
    held = false; await T.talkTo({ key: 'f1', id: 'fargoth' }, {});
    t.ok(asked.join() === 'guard1,fargoth', 'with nothing up it goes on at once');
  }
};
