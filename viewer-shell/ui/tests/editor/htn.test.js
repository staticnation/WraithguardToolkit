/* HTN AI (82_wg_htn.js, Static 2026-11-23): the example domain checks clean and exports for both
   engines; the checks catch what cannot run; what a person types reaches the Lua only as data;
   the Preview run plans, runs, notices the world change and takes an earlier branch; the page
   draws the tree, selects, adds, and renames a value everywhere it is used. */
'use strict';
const { page, EDITOR, source } = require('./harness');

module.exports = async (t) => {
  const sent = [];
  const p = page({ modules: EDITOR, engine: (c, a) => { sent.push([c, a]); if (c === 'htn_deps') return { omw: true, mwse: false, luajit: 'C:/OpenMW/lua51.dll', rubic0n: false }; if (c === 'htn_export') return a.files.map(f => 'X/' + f[0]); if (c === 'path_pick') return 'E:\\OpenMW\\Mods\\custom\\OdaiHTN'; return {}; }, answer: () => ({}) });
  const { w } = p;
  const d = w.document;
  w.toast = () => {};
  w.eval(source('src/82_wg_htn.js').replace(/^const WgHtn=/m, 'var WgHtn='));
  const H = w.WgHtn;

  // The example: clean, and both engines' files.
  H.doc = H.example();
  const probs = H.validate();
  t.ok(probs.filter(x => x.level === 'error').length === 0, 'the example has no errors ' + JSON.stringify(probs));
  const files = H.files();
  const names = files.map(f => f[0]);
  t.ok(['wg_htn_guard.omwscripts', 'scripts/wg_htn_guard/actor.lua', 'scripts/wg_htn_guard/player.lua', 'MWSE/mods/wg_htn_guard/main.lua', 'wg_htn_guard.wghtn.json'].every(n => names.includes(n)), 'both engines\' files, and the domain ' + names.join(', '));
  const actor = files.find(f => f[0] === 'scripts/wg_htn_guard/actor.lua')[1], main = files.find(f => f[0] === 'MWSE/mods/wg_htn_guard/main.lua')[1];
  t.ok(/pcall\(function\(\) return require\("scripts\.sb_htn\.interface"\) end\)/.test(actor) && /type\(table\.size\) ~= "function"/.test(actor), 'OpenMW: FluadHTN required, not carried; Rubic0n asked for when missing');
  t.ok(/pcall\(function\(\) return require\("sb_htn\.interop"\) end\)/.test(main) && /tes3\.event\.simulate/.test(main), 'MWSE: FluadHTN required; run each simulate');
  t.ok(/\["imperial guard"\] = true/.test(actor) && /:Select\("Back off when hurt"\)/.test(actor) && /:Effect\("Set Greeted", E\.PlanAndExecute/.test(actor), 'the actors, the domain and its effects are in the Lua');
  t.ok(/NPC, CREATURE: scripts\/wg_htn_guard\/actor\.lua/.test(files[0][1]), 'the .omwscripts registers the actor script');
  t.ok(!/sb_htn\/|Safebox36/.test(names.join(' ')), 'no FluadHTN file is in the export');

  // Every block is written for both engines (none falls to the default).
  for (const k of Object.keys(H.CHECKS)) for (const eng of ['omw', 'mwse']) t.ok(H.luaCheck(H.check(k), eng) !== '(false)', 'check ' + k + ' for ' + eng);
  for (const k of Object.keys(H.ACTIONS)) t.ok(H.luaAct(H.act(k), 'omw')[0] !== 'return T.Failure', 'action ' + k);
  for (const k of Object.keys(H.CHECKS)) t.ok(!/^(not: )?undefined/.test(H.checkText(H.check(k))), 'check ' + k + ' reads as words');

  // What a person types is data in the Lua.
  const evil = H.example();
  evil.name = 'Bad\nos.exit()';
  evil.root.children[1].do.args.text = 'Hi" .. os.exit() .. "\n]]';
  H.doc = evil;
  const ea = H.files().find(f => f[0] === 'scripts/wg_htn_guard/actor.lua')[1];
  t.ok(ea.includes('G.say(a, "Hi\\" .. os.exit() .. \\"\\n]]")') && !/^os\.exit\(\)/m.test(ea), 'a message and a name stay inside their strings and comments');

  // The checks.
  const bad = H.empty();
  bad.modId = 'Bad Id';
  bad.root.children.push(H.node('select', 'Nothing'), H.node('pause'), H.node('action', 'Uses a missing value', { conds: [H.check('state', { var: 'Gone', op: '==', value: 1 })] }));
  H.doc = bad;
  const bp = H.validate().map(x => x.text).join('\n');
  t.ok(/mod id/.test(bp) && /with nothing in it/.test(bp) && /Pause plan only works inside a Sequence/.test(bp) && /Gone is not there/.test(bp) && /which actors/.test(bp), 'the checks catch what cannot run:\n' + bp);
  const shadow = H.example();
  shadow.root.children.unshift(H.node('action', 'Always'));
  H.doc = shadow;
  t.ok(H.validate().some(x => x.level === 'warn' && /can always be done/.test(x.text)), 'a branch that hides the ones after it is warned of');

  // The Preview run, on a pretend scene: the Scripts' layer as far as the run uses it.
  const A = { key: 'k2', id: 'imperial guard', hp: 100, max: [100, 100, 100], items: new Map(), ai: null, combat: null, dead: false };
  const said = [], ais = [];
  let playerDist = 300;
  w.App._scene = { cells: [{ refs: [{ key: 'k2', id: 'Imperial Guard', pos: [0, 0, 0], rot: [0, 0, 0] }] }] };
  w.WgScripts = { on: true, inst: new Map(), actorDefs: new Map([['imperial guard', { tag: 'NPC_' }]]),
    actorOf: () => A, dist: () => playerDist, posOf: () => [0, 0, 0], refById: () => null,
    ai: (tt, kind, args) => { ais.push(kind); A.ai = { kind, args }; }, say: (who, k, text) => said.push(text), playAnim: () => {} };
  H.doc = H.example();
  H.startRun('k2');
  t.ok(H.run && H.run.A === A, 'the run starts on the actor');
  const step = n => { for (let i = 0; i < n; i++) H.frame(0.25); };
  step(2);
  t.ok(said.includes('Halt! Keep the peace.'), 'the player near: it greets ' + JSON.stringify(H.run.log));
  const gi = H.run.doc.state.findIndex(v => v.name === 'Greeted');
  t.ok(H.run.ws[gi] === 1, 'Greeted is set when the greeting is done');
  step(3);
  t.ok(ais.includes('wander') && H.run.cur && H.run.cur.name === 'Wander', 'then it patrols ' + (H.run.cur && H.run.cur.name));
  A.hp = 10;
  step(2);
  t.ok(said.includes('Enough! I yield.'), 'hurt: an earlier branch replaces the patrol ' + JSON.stringify(H.run.log.slice(-6)));
  t.ok(H.run.log.some(l => /Stopped Wander for a better plan/.test(l[1])), 'the patrol was stopped for it');
  // Hurt and the player far: the new blocks in the Preview run - it runs from the player.
  H.stopRun();
  const flee = H.empty(); flee.modId = 'wg_flee'; flee.attach.ids = ['imperial guard'];
  flee.root.children.push(H.node('action', 'Run', { conds: [H.check('player_health_below', { percent: 101 })], do: H.act('flee_player', { distance: 1000 }) }));
  w.WgScripts.actorOf = (tt) => tt && tt.player ? { hp: 100, max: [100, 100, 100], items: new Map() } : A;
  w.WgScripts.posOf = (tt) => tt && tt.player ? [100, 0, 0] : [0, 0, 0];
  H.doc = flee; ais.length = 0; playerDist = 300;
  H.startRun('k2'); step(1);
  t.ok(ais[0] === 'travel' && A.ai.args[0] < 0, 'it runs away from the player ' + JSON.stringify(A.ai));
  playerDist = 1200; step(1);
  t.ok(H.run.log.some(l => /Done: Run/.test(l[1])), 'and is done once far enough');
  w.WgScripts.actorOf = () => A; w.WgScripts.posOf = () => [0, 0, 0];
  H.stopRun();
  t.ok(!H.run, 'the run stops');

  // Breakpoints (2026-11-24): the Preview pauses as a marked step starts, before it acts; Step
  // goes on to the next step that starts; Continue to the next breakpoint.
  A.hp = 100; playerDist = 300; said.length = 0;
  H.doc = H.example();
  H.bps.add(H.doc.root.children[1].id);
  H.startRun('k2');
  const live = n => { for (let i = 0; i < n; i++) if (!w.WgScripts.paused) H.frame(0.25); };
  live(4);
  t.ok(w.WgScripts.paused && H.run.atBreak === 'Greet the player' && !said.includes('Halt! Keep the peace.'), 'paused as the greeting starts, before it is said ' + JSON.stringify(H.run.log));
  H.goOn(true); live(1);
  t.ok(said.includes('Halt! Keep the peace.'), 'Step: the greeting goes on');
  live(4);
  t.ok(w.WgScripts.paused && H.run.atBreak === 'Wander', 'and pauses at the next step that starts: ' + H.run.atBreak);
  H.goOn(false); live(4);
  t.ok(!w.WgScripts.paused && H.run.atBreak == null, 'Continue: no breakpoint on the patrol, it runs on');
  H.bps.clear(); H.stopRun();

  // Places and the schedule (2026-11-24, from Liam Mello's "NPC scheduling").
  const sd = H.example(); sd.places = [{ name: 'Gate', x: 100, y: 200, z: 0, cell: 'Balmora' }, { name: 'Bed', x: -500, y: 0, z: 0, cell: 'Balmora' }];
  sd.schedule = [{ from: 8, to: 20, place: 'Gate', activity: 'wander' }, { from: 20, to: 8, place: 'Bed', activity: 'wait' }];
  sd.root.children = sd.root.children.filter(n => n.name !== 'Patrol');   // always possible: it would hide the schedule
  H.doc = sd; H.fresh();
  const sch = H.applySchedule();
  t.ok(sch && H.doc.root.children[H.doc.root.children.length - 1] === sch && sch.children.length === 2 && sch.children[0].conds[0].block === 'hour_between', 'the schedule is the last branch, an hour block each');
  t.ok(H.validate().filter(x => x.level === 'error').length === 0, 'and checks clean ' + JSON.stringify(H.validate().filter(x => x.level === 'error')));
  const so = H.files().find(f => /actor\.lua$/.test(f[0]))[1], sm = H.files().find(f => /main\.lua$/.test(f[0]))[1];
  t.ok(/G\.travel\(a, 100, 200, 0\)/.test(so) && /G\.travel\(a, -500, 0, 0\)/.test(sm), 'a place goes into both engines\' Lua as its point');
  H.applySchedule();
  t.ok(H.doc.root.children.filter(n => n.schedule).length === 1, 'put in again: replaced, not added twice');
  sch.children[0].children[0].do.args.place = 'Nowhere';
  H.doc.root.children[H.doc.root.children.length - 1].children[0].children[0].do.args.place = 'Nowhere';
  t.ok(H.validate().some(x => /choose a place \(Nowhere is not there\)/.test(x.text)), 'a place that is not there is caught');
  H.applySchedule();
  // The Preview run walks to the place.
  A.hp = 100; playerDist = 5000; ais.length = 0;
  const $0 = w.$; w.$ = sel => sel === '#p_hour' ? { value: '22' } : $0(sel);
  H.startRun('k2'); step(3);
  t.ok(ais.includes('travel') && A.ai.args.map(Number).join() === '-500,0,0', 'at 22h it goes to bed: ' + JSON.stringify(A.ai));
  H.stopRun(); w.$ = $0;

  // Who runs it, by faction, class or cell (2026-11-24).
  const fac = H.example(); fac.attach = { ids: [], factions: ['Imperial Legion'], classes: [], cells: [], all: false };
  t.ok(H.validate(fac).filter(x => x.level === 'error').length === 0, 'a faction alone says who runs it');
  const fo = H.files(fac).find(f => /actor\.lua$/.test(f[0]))[1], fm = H.files(fac).find(f => /main\.lua$/.test(f[0]))[1];
  t.ok(/FACTIONS = \{ \["imperial legion"\] = true \}/.test(fo) && /on = picked\(who\(\)\)/.test(fo) && /types\.NPC\.getFactions\(self\)/.test(fo), 'OpenMW: picked by its factions');
  t.ok(/obj\.faction\.id:lower\(\)/.test(fm) && /return picked\(obj\.id:lower\(\)/.test(fm), 'MWSE: likewise');
  fac.attach.factions = []; fac.attach.cells = ['(-2, -9)'];
  t.ok(/CELLS = \{ \["-2,-9"\] = true \}/.test(H.files(fac).find(f => /actor\.lua$/.test(f[0]))[1]) && /in the cell \(-2, -9\)/.test(H.readme(fac)), 'a cell by its grid, and the README says so');

  // Partial plans: the steps after a Pause are planned once the ones before it are done.
  const part = H.empty();
  part.modId = 'wg_part'; part.attach.ids = ['imperial guard'];
  part.state = [{ name: 'N', kind: 'number', init: 0, sensor: null }];
  part.root.children.push(H.node('sequence', 'Go then decide', { children: [
    H.node('action', 'First', { do: H.act('say', { text: 'one' }), effects: [{ var: 'N', op: 'add', value: 1, kind: 'run' }] }),
    H.node('pause'),
    H.node('action', 'After', { conds: [H.check('state', { var: 'N', op: '>=', value: 1 })], do: H.act('say', { text: 'two' }) })] }));
  H.doc = part; said.length = 0;
  t.ok(H.validate().filter(x => x.level === 'error').length === 0, 'the partial domain is clean');
  H.startRun('k2'); step(4); H.stopRun();
  t.ok(said[0] === 'one' && said[1] === 'two', 'the step after the Pause runs once the one before it is done ' + JSON.stringify(said));

  // The run on FluadHTN: the exported Lua added to the Preview's Lua for this actor, its planner's
  // events read back from what it prints.
  let starts = 0;
  w.WgLua = { extra: null, start: async () => { starts++; } };
  H.deps = { omw: true, rubic0n: false };
  H.doc = H.example();
  await H.startFluad('k2');
  const X = w.WgLua.extra;
  t.ok(starts === 1 && X && X.tableExt === true && X.scripts.some(s => s[0] === 'scripts/wg_htn_guard/actor.lua' && s[1].includes('NPC')), 'the Lua starts again with the mod added, Rubic0n\'s table functions asked for');
  const ta = X.files.find(f => f[0] === 'scripts/wg_htn_guard/actor.lua')[1];
  t.ok(/\["imperial guard"\] = true/.test(ta) && /wg_htn_trace/.test(ta) && !X.files.some(f => /omwscripts|wghtn/.test(f[0])), 'for this actor alone, traced, Lua files only');
  t.ok(!/wg_htn_trace/.test(H.files().find(f => f[0] === 'scripts/wg_htn_guard/actor.lua')[1]), 'an export is never traced');
  const P = 'scripts/wg_htn_guard/actor.lua';
  t.ok(H.fromLua(P, 'print', '[wg_htn_trace] plan|Greet the player') && H.fromLua(P, 'print', '[wg_htn_trace] task|Greet the player'), 'its events are taken');
  t.ok(H.run.curName === 'Greet the player' && H.run.plan.length === 0, 'the step it runs is known');
  H.fromLua(P, 'print', '[wg_htn_trace] ws|1,0,1');
  t.ok(H.run.ws.join() === '1,0,1', 'and the world state');
  t.ok(H.fromLua(P, 'print', 'plain line') === false, 'other prints pass through');
  H.stopRun();
  t.ok(!H.run && w.WgLua.extra === null && starts === 2, 'stopped: the Lua starts again without it');
  H.deps = { omw: false };
  await H.startFluad('k2');
  t.ok(H.run && H.run.mode !== 'fluad', 'without FluadHTN installed it runs on the page\'s planner');
  H.stopRun();

  // Templates: each checks clean once it has its actors.
  for (const [k] of H.TEMPLATES) {
    if (k === 'empty') continue;
    const d = H.template(k);
    if (!d.attach.ids.length) d.attach.ids = ['someone'];
    const errs = H.validate(d).filter(x => x.level === 'error');
    t.ok(errs.length === 0, 'the ' + k + ' template is clean ' + JSON.stringify(errs));
  }

  // Reusable parts: built first, spliced in; planned through by the page's planner; a circle refused.
  const pd = H.template('guard');
  const pt = H.node('select', 'Idle about', { children: [H.node('action', 'Look around', { do: H.act('say', { text: 'part ran' }) })] });
  pd.subs = [pt];
  pd.root.children = [H.node('splice', 'Idle about', { sub: pt.id })];
  H.doc = pd;
  t.ok(H.validate().filter(x => x.level === 'error').length === 0, 'a domain using a part is clean');
  const pl = H.files().find(f => f[0] === 'scripts/wg_htn_guard/actor.lua')[1];
  t.ok(pl.indexOf('PART["' + pt.id + '"] = htn.DomainBuilder:new(Ctx, "Idle about")') >= 0 && pl.indexOf(':Splice(PART["' + pt.id + '"])') > pl.indexOf('PART["' + pt.id + '"] ='), 'the part is built, then spliced in');
  said.length = 0; H.startRun('k2'); step(2); H.stopRun();
  t.ok(said.includes('part ran'), 'the page\'s planner plans through a part ' + JSON.stringify(said));
  const loop = H.node('select', 'Loop', { children: [] });
  loop.children.push(H.node('splice', 'Loop', { sub: pt.id }));
  pt.children.push(H.node('splice', 'Back', { sub: loop.id }));
  pd.subs.push(loop);
  t.ok(H.validate().some(x => /in a circle/.test(x.text)), 'parts that use each other in a circle are refused');

  // A condition on a "Use part" step guards the part alone (Static 2026-12-16; Safeicus Boxius: a
  // :Condition prefaces what comes after it, so after a :Splice it would guard the steps after
  // the splice, not the splice). It is written in a Select of its own, above the splice.
  const pt2 = H.node('select', 'Chat', { children: [H.node('action', 'Talk', { do: H.act('say', { text: 'part ran' }) })] });
  const cd = H.template('guard');
  cd.subs = [pt2];
  const night = { var: 'Greeted', op: '==', value: 1 };
  const sp2 = H.node('splice', 'Chat', { sub: pt2.id, conds: [H.check('state', night)] });
  cd.root.children = [sp2, H.node('action', 'Fallback', { do: H.act('say', { text: 'fallback ran' }) })];
  H.doc = cd;
  t.ok(H.validate().filter(x => x.level === 'error').length === 0, 'a part used with a condition is clean ' + JSON.stringify(H.validate()));
  t.ok(!H.validate().some(x => /can always be done/.test(x.text)), 'a part behind a condition is not "always done": the branch after it is not warned about');
  const cl = H.files().find(f => f[0] === 'scripts/wg_htn_guard/actor.lua')[1];
  const wrapped = new RegExp(':Select\\("Chat"\\)\\n\\s+:Condition\\("Greeted is true"[^\\n]*\\)\\n\\s+:Splice\\(PART\\["' + pt2.id + '"\\]\\)\\n\\s+:End\\(\\)\\n\\s+:Action\\("Fallback"\\)');
  t.ok(wrapped.test(cl), 'the condition is in a Select of its own above the splice, closed right after it, before the next step: ' + cl.slice(cl.indexOf('local domain')).slice(0, 500));
  t.ok(!/:Splice\(PART\["[^"]+"\]\)\n\s+:Condition/.test(cl), 'no condition follows a splice');
  const bare = H.template('guard'); bare.subs = [pt2]; bare.root.children = [H.node('splice', 'Chat', { sub: pt2.id })];
  const bl = H.files(bare).find(f => f[0] === 'scripts/wg_htn_guard/actor.lua')[1];
  t.ok(/\n\s+:Splice\(PART\["/.test(bl) && !bl.includes(':Select("Chat")'), 'a splice with no condition is written as before, with no wrapper');
  // The Preview run does what the Lua does: the part when the condition holds, the next branch when it does not.
  cd.state = cd.state.map(v => v.name === 'Greeted' ? Object.assign({}, v, { init: 0 }) : v);
  said.length = 0; H.startRun('k2'); step(2); H.stopRun();
  t.ok(said.includes('fallback ran') && !said.includes('part ran'), 'condition false: the part is passed over ' + JSON.stringify(said));
  cd.state = cd.state.map(v => v.name === 'Greeted' ? Object.assign({}, v, { init: 1 }) : v);
  said.length = 0; H.startRun('k2'); step(2); H.stopRun();
  t.ok(said.includes('part ran') && !said.includes('fallback ran'), 'condition true: the part is done ' + JSON.stringify(said));

  // Conditions on a part's own root, or the domain's (only a hand-edited file has them): moved onto
  // the steps when the file is loaded, so the Lua carries them (it never wrote a root's).
  const rf = H.template('guard');
  const greeted = () => H.check('state', { var: 'Greeted', op: '==', value: 1 });
  const rp = H.node('select', 'Chatter', { conds: [greeted()], children: [H.node('action', 'Hum', { do: H.act('say', { text: 'hum' }) }), H.node('action', 'Whistle', { conds: [H.check('state', { var: 'Yielded', op: '==', value: 1 })], do: H.act('say', { text: 'whistle' }) })] });
  rf.subs = [rp];
  rf.root.conds = [H.check('state', { var: 'Yielded', op: '==', value: 0 })];
  rf.root.children = [H.node('splice', 'Chatter', { sub: rp.id }), H.node('action', 'Stand', { do: H.act('say', { text: 'stand' }) })];
  const rl = H.normalize(JSON.parse(JSON.stringify(rf)));
  const [lp, ld] = [rl.subs[0], rl.root];
  t.ok(lp.conds.length === 0 && ld.conds.length === 0, 'the roots keep no conditions');
  t.ok(lp.children[0].conds.length === 1 && lp.children[0].conds[0].args.var === 'Greeted' && lp.children[1].conds.length === 2 && lp.children[1].conds[0].args.var === 'Greeted' && lp.children[1].conds[1].args.var === 'Yielded', 'each step has the root\'s conditions first, then its own');
  t.ok(ld.children.every(c => c.conds.length === 1 && c.conds[0].args.var === 'Yielded'), 'the domain root\'s go onto its steps, a splice step included');
  t.ok(lp.children[0].conds[0] !== lp.children[1].conds[0], 'each step has a copy of its own');
  H.doc = rl;
  t.ok(H.validate().filter(x => x.level === 'error').length === 0, 'the loaded domain is clean ' + JSON.stringify(H.validate().filter(x => x.level === 'error')));
  const rlua = H.files().find(f => f[0] === 'scripts/wg_htn_guard/actor.lua')[1];
  t.ok(/:Action\("Hum"\)\n\s+:Condition\("Greeted is true"/.test(rlua) && /:Select\("Chatter"\)\n\s+:Condition\("Yielded is false"/.test(rlua), 'and the Lua has them');
  const again = H.normalize(JSON.parse(JSON.stringify(rl)));
  t.ok(again.subs[0].children[0].conds.length === 1 && again.root.children[1].conds.length === 1, 'loading it again moves nothing');
  const pzd = H.empty(); pzd.root.conds = [greeted()]; pzd.root.children = [H.node('pause'), H.node('action', 'Go')];
  const pn = H.normalize(JSON.parse(JSON.stringify(pzd)));
  t.ok(pn.root.children[0].conds.length === 0 && pn.root.children[1].conds.length === 1, 'a Pause is not given any: a Select does not try it');
  const lone = H.empty(); lone.root.conds = [greeted()];
  t.ok(H.normalize(JSON.parse(JSON.stringify(lone))).root.conds.length === 1, 'a root with no steps keeps them: nothing is lost');

  // Moving by dragging (`moveTo`), and undo / redo.
  H.doc = H.template('guard'); H.fresh();
  const [hu, gr, pa] = H.doc.root.children;
  t.ok(H.moveTo(gr.id, { to: pa.id, inside: true }) && pa.children[pa.children.length - 1] === gr, 'a row dropped on a Sequence goes in, last');
  t.ok(!H.moveTo(pa.id, { to: gr.id, inside: false, after: false }), 'not into itself');
  t.ok(H.moveTo(gr.id, { to: hu.id, inside: false, after: false }) && H.doc.root.children[0].id === gr.id, 'above a row');
  const pz = H.node('pause'); pa.children.push(pz); H.changed();
  t.ok(!H.moveTo(pz.id, { to: hu.id, inside: false, after: true }), 'a Pause stays in a Sequence');
  H.undo(); H.undo();
  t.ok(H.doc.root.children[0].name === 'Back off when hurt' && H.doc.root.children[1].children.some(c => c.name === 'Greet the player'), 'undone twice: back where the first move left it');
  H.redo();
  t.ok(H.doc.root.children[0].name === 'Greet the player', 'redone');

  // The page.
  H.doc = H.example(); H.path = ''; H.sel = ''; H.deps = null;
  d.body.appendChild(H.pane()); H.wire();
  H.show();
  await new Promise(r => setTimeout(r, 0));
  const rows = d.querySelectorAll('#tlHtnTree .wgHtnRow');
  let count = 0; H.walk(() => count++);
  t.ok(rows.length === count, 'a row each node (' + rows.length + '/' + count + ')');
  t.ok(/FluadHTN \(OpenMW\)/.test(d.getElementById('tlHtnDeps').textContent) && /✗ Rubic0n/.test(d.getElementById('tlHtnDeps').textContent), 'what the export needs is shown: ' + d.getElementById('tlHtnDeps').textContent);
  const greet = [...rows].find(r => /Greet the player/.test(r.textContent));
  greet.onclick();
  t.ok(/Only when/.test(d.getElementById('tlHtnSide').textContent) && /Show a message/.test(d.getElementById('tlHtnSide').textContent), 'a node selected shows its inspector');
  const before = H.doc.root.children.length;
  H.sel = H.doc.root.id; H.drawTree();
  const addAct = [...d.querySelectorAll('#tlHtnTree button')].find(b => b.textContent === '+ Action');
  addAct.onclick();
  t.ok(H.doc.root.children.length === before + 1 && H.sel === H.doc.root.children[before].id, 'an Action is added and selected');
  H.doc.state.find(v => v.name === 'Greeted').name = 'Welcomed'; H.rename('Greeted', 'Welcomed');
  const g2 = H.doc.root.children.find(n => n.name === 'Greet the player');
  t.ok(g2.conds[1].args.var === 'Welcomed' && g2.effects[0].var === 'Welcomed', 'a value renamed is renamed where it is used');
  // The graph view: a box each node, branches numbered, + adds, folding, and a drop moves.
  d.getElementById('tlHtnView').value = 'graph'; d.getElementById('tlHtnView').onchange();
  const boxes = () => d.querySelectorAll('#tlHtnGraph [data-id]');
  let nodes = 0; H.walk(() => nodes++);
  t.ok(boxes().length === nodes, 'a box each node (' + boxes().length + '/' + nodes + ')');
  const pat = H.doc.root.children.find(n => n.name === 'Patrol');
  const lay = H.layout();
  t.ok(lay.pos.get(pat.children[0].id).y > lay.pos.get(pat.id).y && lay.pos.get(pat.children[0].id).x < lay.pos.get(pat.children[1].id).x, 'children below their parent, in order left to right');
  const plus = d.querySelector('#tlHtnGraph [data-plus="' + pat.id + '"]');
  plus.onclick({ stopPropagation() {}, clientX: 10, clientY: 10 });
  const menu = d.querySelector('#tlHtnGraph .wgHtnMenu');
  t.ok(menu && [...menu.querySelectorAll('button')].some(b => b.textContent === '+ Pause plan'), 'the + menu offers a Pause in a Sequence');
  [...menu.querySelectorAll('button')].find(b => b.textContent === '+ Action').onclick();
  t.ok(pat.children.length === 3 && H.sel === pat.children[2].id, 'an Action added under it, and selected');
  const n0 = boxes().length;
  d.querySelector('#tlHtnGraph [data-id="' + pat.id + '"]').ondblclick({ stopPropagation() {} });
  t.ok(boxes().length === n0 - 3 && /folded/.test(d.querySelector('#tlHtnGraph [data-id="' + pat.id + '"]').textContent), 'double-click folds its steps away');
  H.fold.clear();
  const rect = { top: 0, height: 40, left: 0, width: 100 };
  t.ok(H.graphWhere(pat.id, rect, 50, 30).inside === true && H.graphWhere(pat.id, rect, 80, 10).after === true && H.graphWhere(pat.id, rect, 10, 10).after === false, 'a drop: lower half in, else by the side');
  d.getElementById('tlHtnView').value = 'list'; d.getElementById('tlHtnView').onchange();
  H.doc.root.children.find(n => n.name === 'Patrol').children.pop();

  // Export: the files sent to the folder picked.
  w.Engine.pick = async () => 'D:\\Mods\\Guard';
  H.doc.root.children.pop();
  await H.exportMod();
  const ex = sent.find(s => s[0] === 'htn_export');
  t.ok(ex && ex[1].folder === 'D:\\Mods\\Guard' && ex[1].files.some(f => f[0] === 'scripts/wg_htn_guard/actor.lua'), 'Export sends the files to the folder picked');

  // FluadHTN in the customizations TOML but not openmw.cfg yet: said so, with the engine's hint.
  H.deps = { omw: false, mwse: false, rubic0n: true, toml: { omw: 'D:\\Mods\\OdaiHTN', mwse: null, path: 'C:/MOMW/customizations.toml' }, hint: 'FluadHTN is in your customizations TOML (D:\\Mods\\OdaiHTN) but not in openmw.cfg yet: run the MOMW configurator' };
  H.drawDeps();
  const dt = d.getElementById('tlHtnDeps').textContent;
  // Found on disk, in a folder whose kept file list is older (Static 2026-11-24): ✓, and why the Preview may not see it.
  H.deps = { omw: true, mwse: false, rubic0n: true, stale: ['E:\\OpenMW\\Mods\\custom\\OdaiHTN'], hint: 'FluadHTN is on disk in E:\\OpenMW\\Mods\\custom\\OdaiHTN, but the file list Wraithguard keeps for that folder is older than it: reconnect the install' };
  d.body.querySelector('#tlHtnDeps') && H.drawDeps();
  const ds = d.getElementById('tlHtnDeps').textContent;
  t.ok(/✓ FluadHTN \(OpenMW\)/.test(ds) && /reconnect the install/.test(ds), 'on disk only: found, and the reconnect said: ' + ds);
  // Static 2026-11-24: clicking the FluadHTN chip chooses its folder, kept and sent with every check.
  H.deps = { omw: false, mwse: false, rubic0n: true };
  H.drawDeps();
  const omwChip = [...d.querySelectorAll('#tlHtnDeps .chip')].find(c => /FluadHTN \(OpenMW\)/.test(c.textContent));
  t.ok(omwChip && omwChip.onclick && /Click to choose its folder/.test(omwChip.title), 'the OpenMW chip chooses a folder: ' + (omwChip && omwChip.title));
  sent.length = 0;
  await H.chooseFluad('omw');
  const chk = sent.find(x => x[0] === 'htn_deps');
  t.ok(chk && chk[1].fluadOmw && chk[1].fluadOmw === H.fluadDir('omw'), 'picked, kept, and sent with the check: ' + JSON.stringify(chk && chk[1]));
  sent.length = 0; await H.loadDeps();
  t.ok(sent.find(x => x[0] === 'htn_deps')[1].fluadOmw === chk[1].fluadOmw, 'remembered for the next check');
  t.ok([...d.querySelectorAll('#tlHtnDeps button')].some(b => b.textContent === '×'), 'and it can be forgotten');
  H.forgetFluad('omw');
  t.ok(!H.fluadDir('omw'), 'forgotten');
  t.ok(/in customizations\.toml, not openmw\.cfg yet/.test(dt) && /run the MOMW configurator/.test(dt) && !/✗ FluadHTN \(OpenMW\)/.test(dt), 'a TOML-only FluadHTN is pending, not missing: ' + dt);
};
