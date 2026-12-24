/* Play's view of a cell (src/95_wg_play_spawn.js; cs-ghidra/archive/r65_leveled_spawns.md): a leveled list gives a real reference
   once, kept over visits, rolled again after its body is cleared or when it gave nothing; the load order's delays; what is
   disabled goes and comes back in place; the list pick; MonthsToRespawn. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const { w } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play_rest.js', 'src/95_wg_play_spawn.js'], html: '<div id="vpwrap"></div><input id="p_hour" value="10">' });
  w.eval(`var writes=[], hour=10, days=1;
    var NPC_MESH_PREFIX='__npc/', isMarkerMesh=()=>false;
    var WgPlay={on:true, session:{started:true}, say(){}};
    var CellData={actors:new Map([['l_rat',{kind:'lev',model:'marker_creature.nif'}],['rat',{kind:'crea',model:'rat.nif',health:10}],['guard',{kind:'npc',health:50}],['caius',{kind:'npc',health:50,persistent:true}]]), models:new Map(), lights:new Map()};
    var WgAnimPool={play(){}, adopt(){ return Promise.resolve(false); }};
    var moved=[]; function previewMoveRef(k){ moved.push(k); return true; }
    function schedulePreview(){}
    var crate={refKey:'c1', id:'crate'}, L0={arr:new Float32Array(12).fill(2), i:0, k:0, full:null, batches:[{}]}; L0.full=L0.arr;
    var App={_scene:null, _liveRefs:new Map([['g1', L0]]), _refSystems:new Map(),
      _refRuns:[{list:[{ref:{key:'c0'}},{ref:{key:'c1'}}], idx:[0,1], arr:new Float32Array(24).fill(1), batches:[{}]}],
      R:{pickables:[crate, {refKey:'g1', id:'guard'}], lights:[{refKey:'c1'}, {refKey:'c0'}], setInstance(b, i, m){ writes.push([i, m[0]]); }}};
    var WgScripts={on:true, actors:new Map(), placed:[], _placeN:0, disabled:new Set(), deleted:new Set(), dead:new Map(), mwOff:new Set(), inst:new Map(), _instV:0, moved:new Map(), anims:new Map(),
      _liveWant:new Set(), _seeded:new Set(), objScript:new Map([['lamp','s_lamp']]), parsed:new Map([['s_lamp',{hides:true}]]), actorDefs:new Map([['guard',{tag:'NPC_',respawns:true,items:[['li',1]]}],['rat',{tag:'CREA'}]]), state:{globals:new Map()},
      global(n){ return n==='gamehour'? {v:hour} : n==='dayspassed'? {v:days} : null; }, say(){}, posOf(){ return [0,0,0]; }, seedDisabled(c){ for(const r of c.refs) if(r.startsDisabled){ this.disabled.add(r.key); } },
      refByKey(){ return null; }, actorOf(){ return this.actors.get('player'); }, gather(){ return Promise.resolve(); }};
    var npcFlags=()=>'?night', roomAmbientSum=()=>null;
    WgScripts.actors.set('player', {key:'player', level:3, items:new Map(), equipped:new Set()});`);
  const P = w.WgPlaySpawn, S = w.WgScripts, M = w.WgMenus;
  P.add = refs => { P.added = refs.map(r => r.id); for (const r of refs) P.drawn.add(r.key); return Promise.resolve(refs.length); };
  M.D = { items: { axe: { t: 'WEAP' }, club: { t: 'WEAP' }, gem: { t: 'MISC' } }, gmst: { fcorpserespawndelay: 72, fcorpsecleardelay: 72, imonthstorespawn: 4 },
    levc: { l_rat: { flags: 0, chanceNone: 0, list: [['pup', 1], ['rat', 3], ['bear', 9]] }, l_all: { flags: 1, chanceNone: 0, list: [['pup', 1], ['rat', 3], ['bear', 9]] },
      l_odd: { flags: 0, chanceNone: 0, list: [['a', 5], ['b', 1]] }, l_nest: { flags: 0, chanceNone: 0, list: [['l_rat', 1]] }, l_none: { flags: 0, chanceNone: 100, list: [['rat', 1]] } },
    levi: { li: { flags: 0, chanceNone: 0, list: [['axe', 1], ['club', 1]] } } };

  // ---- the pick
  const pick = (id, r) => M.rollList('levc', id, 3, () => r);
  t.ok(pick('l_rat', 0.99) === 'rat' && pick('l_rat', 0) === 'rat', 'the highest level reached');
  t.ok(pick('l_all', 0) === 'pup' && pick('l_all', 0.99) === 'rat', 'from all levels, never over the player\'s');
  t.ok(pick('l_odd', 0) === null, 'the walk ends at the first entry over the level');
  t.ok(pick('l_nest', 0) === 'rat' && pick('l_none', 0.5) === null, 'a list in a list; nothing by chance');

  // ---- a cell comes in
  const lev = { key: 'k1', id: 'l_rat', pos: [10, 20, 30], rot: [0, 0, 1], scale: 1.5 };
  const cell = { kind: 'int', name: 'Cave', refs: [lev, { key: 'g1', id: 'guard', pos: [0, 0, 0] }, { key: 'z1', id: 'crate', pos: [0, 0, 0], startsDisabled: true }] };
  const scene = cells => { w.App._scene = { play: true, cells, origin: [0, 0] }; w.App._liveRefs = new Map(w.App._liveRefs); P.tick(); };
  P.begun(); t.ok(P.leaves(lev) && !P.leaves(cell.refs[1]) && P.leaves(cell.refs[2]), 'lists and the disabled are left out of the scene');
  P.built(new Set(['g1', 'c0', 'c1']), [{ key: 'h1', id: 'lamp' }]);
  t.ok(P.held.has('h1'), 'a script that can disable holds its object back');
  scene([cell]);
  const p = S.placed[0];
  t.ok(S.placed.length === 1 && p.id === 'rat' && p.lev === 'k1' && p.scale === 1.5 && p.cell === 'cave' && p.pos.join() === '10,20,30', 'the spawn stands where the list stood');
  t.ok(P.added.join() === 'rat' && w.App._scene.cells[0].refs.some(r => r.key === p.key) && !cell.refs.some(r => r.key === p.key), 'it joins the scene, not the cached cell');
  scene([cell]); t.ok(S.placed.length === 1, 'built again: not rolled again');
  scene([{ kind: 'ext', gx: 0, gy: 0, refs: [] }]); scene([cell]); t.ok(S.placed.length === 1 && S.placed[0] === p, 'a second visit keeps it');

  // ---- its death, the delays
  const away = () => { scene([{ kind: 'ext', gx: 0, gy: 0, refs: [] }]); scene([cell]); };
  S.actors.set(p.key, { key: p.key, id: 'rat', tag: 'CREA', dead: true, items: new Map() });
  S.actors.set('g1', { key: 'g1', id: 'guard', tag: 'NPC_', dead: true, items: new Map([['li', 1]]), fight: { gear: { weapon: 'club' }, armor: [] } });
  S.actors.set('p1', { key: 'p1', id: 'caius', tag: 'NPC_', dead: true, items: new Map() });
  P.tick();
  t.ok((S.actors.get('g1').items.get('axe') || 0) + (S.actors.get('g1').items.get('club') || 0) === 1, 'its list gave one of the two');
  t.ok(!S.actors.get('g1').items.has('li'), 'and is gone');
  w.days = 4; away(); t.ok(S.placed[0] === p && S.actors.has('g1'), '72 hours are not over 72');
  w.hour = 12; away();
  t.ok(S.placed.length === 1 && S.placed[0] !== p && S.deleted.has(p.key), 'over them the body goes and the list is rolled again');
  t.ok(!S.actors.has('g1') && !S.disabled.has('g1'), 'one that respawns lives again');
  t.ok(P.decay(S.actors.get('p1'), 1e6) === 0, 'a persistent body stays');

  // ---- Dispose of Corpse: the body goes, its time runs on
  { const G = { key: 'g1', id: 'guard', tag: 'NPC_', dead: true, _diedAt: 84, items: new Map() };
    S.actors.set('g1', G);
    t.ok(P.dispose(S.actors.get('p1')) === false && P.dispose(G) && S.disabled.has('g1') && !S.deleted.has('g1'), 'not a persistent one');
    w.hour = 13; away(); t.ok(S.disabled.has('g1'), 'gone while its time runs');
    w.days = 8; away(); t.ok(!S.disabled.has('g1') && !S.actors.has('g1'), 'and it lives again when it is up'); }

  // ---- nothing given
  M.D.levc.l_rat.chanceNone = 100; S.placed.length = 0; P.points.clear(); away();
  t.ok(S.placed.length === 0 && P.points.get('k1') === null, 'nothing by chance');
  M.D.levc.l_rat.chanceNone = 0; scene([cell]); t.ok(S.placed.length === 0, 'not asked again while the cell stays');
  away(); t.ok(S.placed.length === 1, 'asked again on the next visit');

  // ---- disabled and enabled in place
  w.App._refRuns.ix = null; w.writes.length = 0;
  S.disabled.add('c1'); P.sync();
  t.ok(w.writes.length === 1 && w.writes[0].join() === '1,0' && !w.App.R.pickables.some(o => o.refKey === 'c1') && w.App.R.lights.length === 1, 'gone from the drawing, the picking and the lights');
  S.disabled.delete('c1'); P.sync();
  t.ok(w.writes[1].join() === '1,1' && w.App.R.pickables.some(o => o.refKey === 'c1') && w.App.R.lights.length === 2, 'and back');
  P.added = []; S.disabled.delete('z1'); P.sync(); t.ok(P.added.join() === 'crate', 'one left out of the scene is added when it is enabled');

  // ---- an NPC's own lists: rolled once, worn, carried and found on the body alike
  M.D.levi.lg = { flags: 0, chanceNone: 0, list: [['gem', 1]] };
  S.actorDefs.set('thug', { tag: 'NPC_', items: [['shirt', 1], ['li', 1], ['lg', 3]], fight: 0 });
  w.CellData.actors.set('thug', { kind: 'npc', health: 40 });
  M.rand = () => 0;
  const thug = { key: 't1', id: 'Thug' }, asked = [];
  S.gather = c => { for (const r of c[0].refs) { asked.push(r.id); if (String(r.id).includes('?')) S.actorDefs.set(r.id, { tag: 'NPC_', items: [], gear: { weapon: 'axe' } }); } return Promise.resolve(); };
  await P.prepare([thug]);
  t.ok(asked.filter(x => /thug/i.test(x)).join() === 'Thug,thug?roll=axe|gem*3', 'its numbers are asked for with what it got: ' + asked.join());
  t.ok(P.actorModel(thug, w.CellData.actors.get('thug'), []) === '__npc/Thug?night&roll=axe', 'its mesh wears the axe, and is not told of the gems');
  const def = P.defOf('t1', 'Thug');
  t.ok(def.gear.weapon === 'axe' && JSON.stringify(def.items) === '[["shirt",1],["axe",1],["gem",3]]', 'the actor is made with both');
  M.rand = () => 0.9; await P.prepare([thug]); t.ok(P.rolls.get('t1').got[0][0] === 'axe', 'not rolled again');

  // ---- a session kept
  { const q = S.placed[0]; S.moved.set(q.key, { pos: [1, 2, 3] });
    S.actors.set(q.key, { key: q.key, id: 'rat', dead: true, hp: 0, mp: 1, fp: 2, _diedAt: 200, _fell: 'Death2', items: new Map([['meat', 1]]) });
    P.points.set('k9', null);
    const saved = JSON.parse(JSON.stringify(P.save()));
    P.forget(); S.placed.length = 0; S.actors.delete(q.key); S.moved.clear(); P.load(saved);
    scene([cell]);
    const b = S.placed[0], A = { key: b.key, id: 'rat', items: new Map([['x', 1]]) };
    t.ok(S.placed.length === 1 && b.id === 'rat' && S.moved.get(b.key).pos.join() === '1,2,3', 'the spawn is back where it was');
    P.made(A); t.ok(A.dead && A._diedAt === 200 && A._fell === 'Death2' && [...A.items.keys()].join() === 'meat', 'dead as it was, with what is left on it');
    t.ok(P.save().some(x => x[0] === 'k9' && x[1] === 0), 'an empty list stays known'); }

  // ---- containers: the first turn of a month, then every iMonthsToRespawn
  const R = w.WgPlayRest, st = { globals: new Map() }; let n = 0; R.respawn = () => n++; R.gm = (k, d) => M.gm(k, d);
  const turns = []; for (let i = 0; i < 6; i++) turns.push(R.monthTurned(st) ? 1 : 0);
  t.ok(turns.join('') === '100010' && n === 2, 'MonthsToRespawn: ' + turns.join(''));
  t.ok(R.monthTurned({ globals: new Map([['monthstorespawn', { v: 3 }]]) }) === false, 'the load order\'s own count');
};
