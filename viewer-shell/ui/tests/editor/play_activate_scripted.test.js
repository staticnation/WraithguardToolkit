/* The Activate key on an NPC whose script asks OnActivate (src/95_wg_play.js `activate`, 95_wg_play_menus.js `activate`,
   73_wg_scripts.js `bindMissed`): the script takes it and no dialogue opens, as the game does with the census agent's
   CharGenClassNPC; one whose script was never started is started then, and the Log says why the default action happens
   when the script cannot take it (Static 2026-12-27: Socucius Ergalla gave plain dialogue in a new game). */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const { w } = page({ modules: ['src/04_dom.js', 'src/38_wg_cellkey.js', 'src/73_wg_scripts.js', 'src/95_wg_play_menus.js', 'src/95_wg_play_fight.js', 'src/95_wg_play_talk.js', 'src/95_wg_play.js'],
    html: '<div id="brand"><i>Cell Preview</i></div><button id="btnEditor"></button><div id="vpwrap"></div><div id="suExtra"></div>' });
  const S = w.WgScripts, P = w.WgPlay, M = w.WgMenus, T = w.WgTalk;
  const said = []; S.say = (a, k, m) => said.push([k, m]); S.drawState = () => {}; S.drawWhich = () => {};
  const ref = { id: 'socucius ergalla', key: 'k1', pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 };
  const cells = [{ kind: 'int', name: 'Seyda Neen, Census and Excise Office', refs: [ref] }];
  w.App._scene = { cells, centre: cells[0], origin: [0, 0] };
  S.on = true;
  // Not the game's text: a stand-in with the same shape (TODO.md: run the census office against the real CharGenClassNPC).
  S.learn('chargenclassnpc', { id: 'CharGenClassNPC', text: 'begin CharGenClassNPC\nshort state\nif ( state == 0 )\nif ( OnActivate == 1 )\nset state to 10\nendif\nelseif ( state == 10 )\nEnableClassMenu\nset state to 20\nendif\nend' });
  S.objScript.set('socucius ergalla', 'chargenclassnpc');
  S.actorDefs.set('socucius ergalla', { tag: 'NPC_', stats: [100, 100, 100] });
  let talked = 0; T.talkTo = () => { talked++; return true; };
  const opened = []; w.WgChargen = { script(fn) { opened.push(fn); }, off: new Set(), blocked: () => false };
  const o = { id: 'socucius ergalla', refKey: 'k1', key: 'k1' };

  // ---- never started (no instance): the activation starts it, and its OnActivate takes it.
  t.ok(!S.inst.has('k1'), 'the reference has no instance yet');
  t.ok(P.activate(o) === true && talked === 0 && S.inst.has('k1'), 'activating him starts his script and opens no dialogue: talked ' + talked);
  S.frame(0.05); S.frame(0.05);
  t.ok(opened.includes('enableclassmenu'), 'his script runs its OnActivate branch: ' + JSON.stringify(opened));
  t.ok(said.some(([k, m]) => k === 'warn' && /bound late/.test(m)), 'the late start is said');

  // ---- a script that does not parse: the dialogue opens, and the Log says why.
  S.inst.clear(); said.length = 0; S._lateSaid = null;
  S.parsed.set('chargenclassnpc', { error: 'line 2: a bad expression', locals: [], body: [] });
  P.activate(o);
  t.ok(talked === 1 && said.some(([k, m]) => k === 'warn' && /is not running \(the script did not parse/.test(m)), 'an unreadable script: the dialogue, and the reason in the Log: ' + JSON.stringify(said));
};
