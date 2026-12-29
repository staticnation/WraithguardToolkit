/* Play's rest and wait (src/95_wg_play_rest.js; cs-ghidra/archive/r52_rest_level.md 2 and 3): the menu's two forms, the hours
   with their recovery and clock, until healed, the one interrupting creature, level-up only after a whole sleep, the
   refusals (enemies, the air), EnableRest. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play_rest.js'], html: '<div id="vpwrap"></div><input id="p_hour" value="23">' });
  w.eval(`var $=s=>document.querySelector(s); var said=[]; var tunes=[]; var levels=0;
    var WgPlay={on:true, say(x){ said.push(x); }};
    var WgTalk={open:false, MONTH_DAYS:[31,28,31,30,31,30,31,31,30,31,30,31]};
    var WgWalk={levOn:false, levitating(){ return this.levOn; }};
    var App={_scene:{centre:{kind:'ext'}, cells:[{kind:'ext', gx:0, gy:0, region:'Coast'}]}, R:{cameraLook(){ return [1, 0, 0]; }}};
    var WgPlayFight={levelDue(A){ return A.levelProgress>=10; }, levelMenu(){ levels++; }};
    var WgScripts={actors:new Map(), placed:[], _placeN:0, globals:{gamehour:null}, msg:null, state:{day:28, month:7, year:427, globals:new Map([['dayspassed', {v:1}]])},
      global(n){ return n==='gamehour'? {v:+document.getElementById('p_hour').value} : n==='timescale'? {v:30} : this.globals[n]||null; },
      posOf(){ return [100, 100, 0]; }, cellOf(){ return ''; }, music(p){ tunes.push(p); }};
    var A={key:'player', attr:[50,40,50,50,50,50,50,50], hp:20, mp:10, fp:5, max:[60, 40, 200], items:new Map(), spells:new Set(), levelProgress:0, level:2};
    WgScripts.actors.set('player', A);`);
  const M = w.WgMenus, R = w.WgPlayRest, S = w.WgScripts, A = w.A;
  R.STEP = 1e9;   // the test steps the hours itself
  M.D = { items: {}, spells: {}, cells: {}, regions: { coast: { sleep: 'sleep_coast' } },
    levc: { sleep_coast: { flags: 0, chanceNone: 0, list: [['rat', 1], ['wolf', 2], ['bear', 30]] } },
    gmst: { frestmagicmult: 0.15, fsleeprandmod: 0.25, fsleeprestmod: 0.3, fencumbrancestrmult: 5 }, effectNames: [] };
  const q = s => d.querySelector('[data-el="' + s + '"]');
  const run = () => { let n = 0; while (R.run && n++ < 100) R.hour(); };

  // ---- the menu's forms; until healed
  t.ok(R.key() === true && q('MenuRestWait_rest_button') && q('MenuRestWait_untilhealed_button') && !q('MenuRestWait_wait_button'), 'the Rest form');
  t.ok(R.healHours() === 8, 'until healed: health 40 / 5, magicka 30 / 6, fatigue within the hour: ' + R.healHours());
  t.ok(q('MenuRestWait_date').textContent === '28 Lastseed (Day 1) 11 p.m.', 'the date line: ' + q('MenuRestWait_date').textContent);
  { const sl = q('MenuRestWait_slider'); d.querySelector('.gm-arrow.r').click(); t.ok(+sl.value === 2 && /^2 /.test(q('MenuRestWait_hour_text').textContent), 'the arrow moves the slider by one'); }
  M.undialog();
  M.D.cells['0,0'] = { flags: 4 };
  R.key();
  t.ok(q('MenuRestWait_wait_button') && !q('MenuRestWait_rest_button'), 'no sleeping here: the Wait form');
  M.undialog();
  delete M.D.cells['0,0'];

  // ---- refusals
  w.eval('WgWalk.levOn=true');
  R.key();
  t.ok(!M.holds() && w.said.length === 1, 'in the air: no menu');
  w.eval('WgWalk.levOn=false');
  S.actors.set('r', { key: 'r', t: { key: 'r' }, combat: { player: true }, attr: A.attr });
  R.key();
  t.ok(!M.holds() && /enemies/.test(w.said[1]), 'enemies nearby: no menu');
  S.actors.delete('r');

  // ---- waiting: the clock past midnight, fatigue only
  R.start(false, 2);
  t.ok(M.holds() && R.sleeping === false && q('MenuTimePass'), 'the time passes');
  run();
  t.ok(+d.getElementById('p_hour').value === 0 && S.state.day === 29 && A.hp === 20 && A.mp === 10 && A.fp === 200 && !R.run && !M.holds(), 'waited: ' + [d.getElementById('p_hour').value, S.state.day, A.hp, A.fp]);
  // ---- sleeping, uninterrupted, and the level
  R.rand = () => 0.999;
  A.levelProgress = 10;
  R.start(true, 4);
  t.ok(R.sleeping === true && R.run.point === -1, 'asleep, not to be interrupted');
  run();
  t.ok(A.hp === 40 && A.mp === 34 && w.levels === 1 && w.tunes[0] === 'Special/MW_Triumph.mp3' && !R.sleeping, 'slept: ' + [A.hp, A.mp, w.levels]);
  R.start(false, 1); run();
  t.ok(w.levels === 1, 'waiting never levels');
  // ---- the interruption: at the point, one creature of the region's list, 256 ahead, and no level-up
  R.rand = () => 0;
  R.start(true, 10);
  t.ok(R.run.point === 3, 'the point: int(0.3 x 10)');
  run();
  const hours = +d.getElementById('p_hour').value;
  t.ok(S.placed.length === 1 && S.placed[0].id === 'wolf' && S.placed[0].pos[0] === 356 && w.levels === 1 && !R.run, 'interrupted by the highest entry up to the level or below: ' + JSON.stringify(S.placed.map(p => p.id)));
  t.ok(w.said[w.said.length - 1] === 'Your rest has been interrupted.' && hours > 0, 'told');
  // ---- WakeUpPC and EnableRest
  R.start(true, 5); R.wake();
  t.ok(!R.run && !R.sleeping, 'WakeUpPC ends it');
  w.eval(`var WgChargen={off:new Set(['rest'])};`);
  M.undialog();
  t.ok(R.key() === false && !M.holds(), 'before EnableRest: nothing');
  S.globals.chargenstate = { v: -1 };
  t.ok(R.key() === true && M.holds(), 'once the character is made it opens');
  M.undialog();

  // ---- lava underfoot (cs-ghidra/archive/r58_open.md 12): the Rest key only.
  {
    const R0 = w.App.R;
    w.App.R = { _eye: () => [0, 0, 124], pickRay: () => ({ t: 124, obj: { refKey: 'floor' } }) };
    S.inst = new Map([['floor', { script: 'Lava' }]]);
    t.ok(R.onLava(), 'standing on a reference scripted `lava`');
    S.inst.get('floor').script = 'lavaSteam'; t.ok(!R.onLava(), 'the whole name only');
    S.inst.get('floor').script = 'lava'; w.App.R.pickRay = () => ({ t: 400, obj: { refKey: 'floor' } });
    t.ok(!R.onLava(), 'lava far below is not stood on');
    w.App.R = R0;
  }

  // ---- an hour moves what runs by the clock on (REVIEW.md 22).
  {
    const keep = w.WgCombat, seen = [];
    w.WgCombat = { recharge() {}, dotsFrame: (s, B, secs) => seen.push(secs) }; S.spellsFrame = secs => seen.push(secs);
    R.hourRuns();
    t.ok(seen.length >= 1 && seen.every(x => x === seen[0] && x > 0), 'effects over time and spells in force get the hour: ' + JSON.stringify(seen));
    delete S.spellsFrame; if (keep) w.WgCombat = keep; else delete w.WgCombat;
  }

  // ---- containers fill again when enough months have turned (cs-ghidra/archive/r58_open.md 13).
  {
    const st = { toRespawn: 4 }, defs = S.actorDefs;   // the first turn's 1 is in play_spawn.test.js
    S.actorDefs = new Map([['barrel', { tag: 'CONT', respawns: true }], ['chest', { tag: 'CONT' }]]);
    S.actors.set('r1', { key: 'r1', tag: 'CONT', id: 'barrel' }); S.actors.set('r2', { key: 'r2', tag: 'CONT', id: 'chest' });
    R.monthTurned(st); R.monthTurned(st); R.monthTurned(st);
    t.ok(S.actors.has('r1'), 'not yet at three months');
    R.monthTurned(st);
    t.ok(!S.actors.has('r1') && S.actors.has('r2') && st.toRespawn === 4, 'the fourth: the flagged one is made anew');
    S.actors.delete('r2'); S.actorDefs = defs;
  }

  // ---- another's bed (cs-ghidra/archive/r58_open.md 11): seen, the trespass is filed here and nothing opens; unseen, it opens.
  {
    const filed = [], F = w.WgPlayFight;
    F.refData = async () => ({ owner: 'fargoth' }); F.owned = () => 'npc'; F.crime = (type, o) => filed.push([type, o.known]);
    S.actors.set('n', { key: 'n', tag: 'NPC_', t: { key: 'n' } }); S.dist = () => 7000;
    w.eval(`var WgAI={sneakNoticed:()=>true};`);
    R.enemiesNear = () => false; R.wet = () => false;
    t.ok(await R.fromScript({ key: 'bed' }) === false && JSON.stringify(filed) === '[["Trespass",true]]' && !M.holds(), 'seen just inside the view distance: filed, no menu: ' + JSON.stringify(filed));
    // r69: the sight test stops at the view distance (7168 without an install's own), so one in sight beyond it never sees.
    filed.length = 0; S.dist = () => 7200;
    t.ok(R.viewDistance() === 7168 && !R.seen() && await R.fromScript({ key: 'bed' }) === true && !filed.length && M.holds(), 'in sight beyond the view distance: unseen, the menu opens');
    M.undialog();
    // The scripts' own distance (73_wg_scripts.js `viewDistance`) is what it asks.
    S.viewDistance = () => 3000; S.dist = () => 3100;
    t.ok(R.viewDistance() === 3000 && !R.seen(), 'a shorter view distance: unseen at 3100');
    delete S.viewDistance; S.dist = () => 7000;
    w.eval(`WgAI.sneakNoticed=()=>false;`); filed.length = 0;
    t.ok(await R.fromScript({ key: 'bed' }) === true && !filed.length && M.holds(), 'unseen: the menu opens, nothing filed');
    M.undialog();
  }
};
