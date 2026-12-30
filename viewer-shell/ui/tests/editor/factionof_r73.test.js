/* r73 change 12 (cs-ghidra/archive/r73_reading_list.md 1.7): a guild command with no faction named takes that of the
   reference it runs on (the script's own, or the `ref->` one) when it is an NPC, else nothing happens; never the one being
   spoken to. A dialogue result runs on the speaker (95_wg_play_talk.js `runResult`), so there it is the speaker's. */
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

module.exports = async (t) => {
  const dom = new JSDOM('<!doctype html><body><div id="vpwrap"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://wg.test/' });
  const w = dom.window;
  const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');
  w.eval('var $=(s,r)=>(r||document).querySelector(s); function toast(){}');
  w.eval(require('./harness').source('src/04_dom.js'));
  w.eval(`var App={_scene:{origin:[0,0], centre:{kind:'int', name:'Balmora, Guild of Mages'}, cells:[{kind:'int', name:'Balmora, Guild of Mages', refs:[
      {id:'trainer', key:'n1', pos:[100,0,0], rot:[0,0,0], scale:1}, {id:'clerk', key:'c1', pos:[50,0,0], rot:[0,0,0], scale:1},
      {id:'rat', key:'r1', pos:[0,50,0], rot:[0,0,0], scale:1}, {id:'chest', key:'x1', pos:[0,90,0], rot:[0,0,0], scale:1},
      {id:'loner', key:'l1', pos:[0,120,0], rot:[0,0,0], scale:1}]}]},
    R:{cam:{tx:0, ty:0, tz:116, dist:1, el:0, az:0}, fly:{keys:{}}}};`);
  w.eval(src('73_wg_scripts.js'));
  w.eval(src('95_wg_play_look.js')); w.eval(src('95_wg_play_talk.js'));
  const S = w.WgScripts, T = w.WgTalk, J = JSON.stringify;
  clearInterval(T._tick);
  S.drawState = () => {}; S.drawLog = () => {};
  const logged = []; S.say = (s, kind, text) => logged.push(text);
  const def = (tag, faction) => ({ tag, stats: [40, 10, 100, 2], rates: [30, 0, 0, 0], faction: faction || '' });
  S.actorDefs.set('trainer', def('NPC_', 'mages guild'));
  S.actorDefs.set('clerk', def('NPC_', 'hlaalu'));
  S.actorDefs.set('rat', def('CREA'));
  S.actorDefs.set('loner', def('NPC_'));
  const ref = (key, id) => ({ key, id, ref: w.App._scene.cells[0].refs.find(r => r.key === key) });
  const trainer = ref('n1', 'trainer'), clerk = ref('c1', 'clerk'), rat = ref('r1', 'rat'), chest = ref('x1', 'chest'), loner = ref('l1', 'loner');
  const PF = S.playerFactions();
  const clear = () => { PF.factions.clear(); PF.facOut.clear(); PF.facRep.clear(); T.open = false; T.who = null; logged.length = 0; };
  const run = (text, self) => {
    const sc = S.parse('begin x\n' + text + '\nend');
    const ctx = { run: { script: 'x', locals: new Map([['r', { kind: 's', v: 0 }]]) }, self, sc, steps: 0, line: 0 };
    try { S.block(sc.body, ctx); } catch (e) { if (e !== S.RETURN) throw e; }
    return { get: k => ctx.run.locals.get(k).v };
  };
  const state = () => J({ f: [...PF.factions], out: [...PF.facOut], rep: [...PF.facRep] });
  // Talking to the clerk (Hlaalu): the old code fell back on this speaker.
  const talking = () => { T.open = true; T.who = Object.assign(T.speakerOf(clerk), { speaker: { id: 'clerk', faction: 'Hlaalu' } }); };

  // ---- 1. The faction named: from any script, whatever reference it runs on.
  clear();
  run('PCJoinFaction "Fighters Guild"', null);
  t.ok(PF.factions.get('fighters guild') === 0, 'the ID given, from a global script: joined at rank 0: ' + state());
  run('PCRaiseRank "Fighters Guild"', rat);
  t.ok(PF.factions.get('fighters guild') === 1, 'the ID given, from a creature\'s script: one rank up: ' + state());

  // ---- 2. No ID on an NPC's own script: that NPC's faction, for every guild command and the reads.
  clear();
  run('PCJoinFaction', trainer);
  t.ok(state() === J({ f: [['mages guild', 0]], out: [], rep: [] }), 'PCJoinFaction on the trainer\'s script: its Mages Guild: ' + state());
  run('PCRaiseRank\nPCRaiseRank\nPCLowerRank\nModPCFacRep 5\nPCExpell', trainer);
  t.ok(PF.factions.get('mages guild') === 1 && PF.facRep.get('mages guild') === 5 && PF.facOut.has('mages guild'), 'PCRaiseRank, PCLowerRank, ModPCFacRep, PCExpell: its faction: ' + state());
  let L = run('set r to PCExpelled', trainer);
  t.ok(L.get('r') === 1, 'PCExpelled reads its faction: ' + L.get('r'));
  run('PCClearExpelled\nSetPCFacRep 9', trainer);
  L = run('set r to GetPCRank', trainer);
  t.ok(!PF.facOut.has('mages guild') && PF.facRep.get('mages guild') === 9 && L.get('r') === 1, 'PCClearExpelled, SetPCFacRep, GetPCRank: ' + state() + ' rank ' + L.get('r'));
  L = run('set r to SameFaction', trainer);
  t.ok(L.get('r') === 1, 'SameFaction on a member\'s faction: 1');
  L = run('set r to SameFaction', clerk);
  t.ok(L.get('r') === 0, 'SameFaction on another faction: 0');

  // ---- 3. `player->` from an NPC's script: the player is the reference, with no faction: nothing (not the NPC, not the speaker).
  clear(); talking();
  run('player->PCJoinFaction\nplayer->PCRaiseRank\nplayer->PCExpell\nplayer->ModPCFacRep 3', trainer);
  t.ok(state() === J({ f: [], out: [], rep: [] }), 'player-> with no ID while talking to the clerk: nothing changes: ' + state());
  t.ok(logged.some(l => /no faction is named and none is known here/.test(l)), 'and the log says so: ' + J(logged));
  L = run('set r to player->GetPCRank', trainer);
  t.ok(L.get('r') === -1, 'player->GetPCRank with no ID: -1: ' + L.get('r'));

  // ---- 4. A global script (no reference) with no ID: nothing, also while someone is spoken to.
  clear(); talking();
  run('PCJoinFaction\nPCRaiseRank', null);
  t.ok(state() === J({ f: [], out: [], rep: [] }), 'a global script with no ID: nothing, not the speaker\'s Hlaalu: ' + state());

  // ---- 5. A creature, any other object, an NPC with no faction: nothing; no actor is made for the object.
  clear(); talking();
  run('PCJoinFaction', rat); run('PCJoinFaction', chest); run('PCJoinFaction', loner);
  t.ok(state() === J({ f: [], out: [], rep: [] }), 'a creature, a chest, an NPC with no faction: nothing: ' + state());
  t.ok(!S.actors.has('x1'), 'the chest is not made an actor');

  // ---- 6. `ref->` an NPC from a global script: that NPC's faction.
  clear();
  run('clerk->PCJoinFaction', null);
  t.ok(state() === J({ f: [['hlaalu', 0]], out: [], rep: [] }), 'clerk->PCJoinFaction from a global script: Hlaalu: ' + state());

  // ---- 7. A dialogue result: it runs on the speaker, so the speaker's faction.
  clear();
  const who = T.speakerOf(clerk);
  T.open = true; T.who = who;
  t.ok(T.runResult('PCJoinFaction\nPCRaiseRank', who, 'r1'), 'the result ran');
  t.ok(state() === J({ f: [['hlaalu', 1]], out: [], rep: [] }), 'a dialogue result with no ID: the speaker\'s Hlaalu (joined, then one up): ' + state());
  // A speaker whose own faction row was not read: the engine's speaker record names it (the same reference).
  clear();
  S.actorDefs.set('loner', def('NPC_')); S.actors.delete('l1');
  const who2 = Object.assign(T.speakerOf(loner), { speaker: { id: 'loner', faction: 'Telvanni' } });
  T.open = true; T.who = who2;
  T.runResult('PCJoinFaction', who2, 'r2');
  t.ok(state() === J({ f: [['telvanni', 0]], out: [], rep: [] }), 'a dialogue result: the speaker record\'s faction for the same reference: ' + state());
  clear();
};
