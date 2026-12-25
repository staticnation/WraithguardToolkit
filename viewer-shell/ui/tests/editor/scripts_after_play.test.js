/* The Preview's Scripts after Play (src/73_wg_scripts.js `setOn`, `suspend`, `swapWorld`; duet_plans/REVIEW.md 2; Static
   2026-12-25: two worlds): Play's world is kept while the Scripts are suspended, and turning them on in the Preview starts
   them from the load order with Play's world put aside, not lost. Play itself turning them on keeps its world. A world
   swapped out and in again comes back whole. */
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

module.exports = async (t) => {
  const dom = new JSDOM('<!doctype html><body><button id="tbScripts"></button></body>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://wg.test/' });
  const w = dom.window;
  const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');
  w.eval('var $=(s,r)=>(r||document).querySelector(s); function toast(){}');
  w.eval(require('./harness').source('src/04_dom.js'));
  w.eval(`var App={_scene:{origin:[0,0], cells:[]}, R:{cam:{tx:0, ty:0, tz:0, dist:1, el:0, az:0}, fly:{keys:{}}}};`);
  w.eval(src('73_wg_scripts.js'));
  const S = w.WgScripts;
  // The panel, the scene's gathering and the frame loop are not what this checks.
  S.panel = () => { S._el = w.document.createElement('div'); }; S.gather = () => Promise.resolve(); S.loopRun = () => {};
  S.drawState = () => {}; S.drawLog = () => {};

  // Play's world: a player and a ref it turned off.
  const world = () => { S.actorOf({ player: true }, true); S.disabled.add('door1'); };
  w.WgPlay = { on: true };
  S.setOn(true); world();
  w.WgPlay.on = false; S.suspend();
  t.ok(!S.on && S._suspended && S.disabled.has('door1') && S.actors.get('player'), 'left Play: Scripts off, Play\'s world kept');

  S.setOn(true);
  t.ok(S.on && !S._suspended && !S.disabled.has('door1') && !S.actors.get('player'), 'turned on in the Preview: from the load order, not Play\'s world');
  const kept = w.WgPlay._playWorld;
  t.ok(kept && kept.disabled.has('door1') && kept.actors.get('player'), 'and Play\'s world is put aside for its next visit');

  // The Preview's own world, swapped out for Play's and back.
  S.disabled.add('lamp'); S.state.globals.set('x', { v: 3 }); S.msg = null;
  const preview = S.swapWorld(kept);
  t.ok(S.disabled.has('door1') && !S.disabled.has('lamp') && S.actors.get('player') && !S.state.globals.has('x'), 'Play\'s world in');
  const play = S.swapWorld(preview);
  t.ok(S.disabled.has('lamp') && S.state.globals.get('x').v === 3 && !S.actors.get('player') && play.disabled.has('door1'), 'the Preview\'s back whole, Play\'s out whole');
  const fresh = S.swapWorld(null);
  t.ok(!S.disabled.size && !S.actors.size && S.state.day === fresh.state.day && !S.state.globals.size, 'a fresh world: nothing changed, the same date');
  S.swapWorld(fresh);

  // Play coming back turns them on itself, with its world.
  world(); S.suspend(); w.WgPlay.on = true;
  S.setOn(true);
  t.ok(S.on && S.disabled.has('door1') && S.actors.get('player'), 'Play back: its world is there');
};
