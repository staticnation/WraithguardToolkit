/* Play's dialogue window (src/95_wg_play_talk.js, cs-ghidra/archive/r52_dialogue.md): the greeting with its result run at once
   (a journal notice, a topic added, links teaching their topics), the topic list the player knows, Choice and Goodbye,
   ModDisposition held to 0..100, menu mode holding the world still, the guard's arrest ending in jail (the days, a skill a
   day, the prison marker's door), PayFine keeping the bounty, voice lines picked with `voice`, and lip sync's level. */
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

module.exports = async (t) => {
  const dom = new JSDOM('<!doctype html><body><div id="vpwrap"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'http://wg.test/' });
  const w = dom.window, d = w.document;
  const src = f => fs.readFileSync(path.join(__dirname, '..', '..', 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');
  w.eval('var $=(s,r)=>(r||document).querySelector(s); function toast(){}');
  w.eval(require('./harness').source('src/04_dom.js'));
  w.eval(`var App={_scene:{origin:[0,0], centre:{kind:'int', name:'Seyda Neen, Census and Excise Office'}, cells:[{kind:'int', name:'Seyda Neen, Census and Excise Office', refs:[
      {id:'fargoth', key:'f1', pos:[100,0,0], rot:[0,0,0], scale:1}, {id:'guard1', key:'g1', pos:[50,0,0], rot:[0,0,0], scale:1},
      {id:'PrisonMarker', key:'pm', pos:[400,0,0], rot:[0,0,0], scale:1, door:{cell:'Seyda Neen, Prison', pos:[1,2,3], rot:[0,0,0]}}]}]},
    R:{cam:{tx:0, ty:0, tz:116, dist:1, el:0, az:0}, fly:{keys:{W:true}}}};`);
  w.eval(src('73_wg_scripts.js'));
  w.eval(src('95_wg_play_look.js')); w.eval(src('95_wg_play_talk.js'));
  w.eval(src('95_wg_play_rest.js'));
  const S = w.WgScripts, T = w.WgTalk, J = JSON.stringify;
  clearInterval(T._tick);
  S.drawState = () => {}; S.drawLog = () => {};
  for (const [id, tag] of [['fargoth', 'NPC_'], ['guard1', 'NPC_'], ['mudcrab', 'CREA']]) S.actorDefs.set(id, { tag, stats: [40, 10, 100, 2], rates: [30, 0, 0, 0] });
  const P = S.actorOf({ player: true }, true);
  Object.assign(P, { name: 'Ilen', race: 'Dark Elf', sex: 'm', level: 3, attr: [40, 50, 50, 50, 50, 50, 65, 50], hp: 40, max: [80, 50, 200] });
  P.items.set('gold_001', 120);

  const said = [], doors = [], asked = [];
  w.WgPlay = { on: true, session: { started: true }, _ini: {}, say: m => said.push(m), goDoor: async door => { doors.push(door); return true; } };
  w.WgAI = { dispOf: A => (A.disp != null ? +A.disp : 50), playerUnseen: () => false };
  let answers = [];
  w.WgEditor = { nativeLinks: async () => new Set(['editDialoguePlay']), ask: async (link, body) => { asked.push([link, body]); const a = answers.shift(); return typeof a === 'function' ? a(body) : a; } };
  const ans = (line, extra) => Object.assign({ speaker: { id: 'fargoth', name: 'Fargoth', race: 'Wood Elf', creature: false }, topics: ['latest rumors', 'Background', 'Secret Place'], line,
    disposition: 40, services: ['Barter'], gmst: { sGoodbye: 'Goodbye', sJournalEntry: 'Your journal has been updated.', iDaysinPrisonMod: 100, sNotifyMessage43: 'You spent %d days in prison.', sNotifyMessage44: 'Your %s skill decreased to %d.', sNotifyMessage39: 'Your %s skill increased to %d.', iVoiceHitOdds: 0 } }, extra || {});
  const tick = () => new Promise(r => setTimeout(r, 5));
  const seg = (...parts) => parts.map(p => typeof p === 'string' ? { t: p } : p);

  // ---- the greeting: its text, then its result; menu mode holds the world.
  answers.push(ans({ topic: 'Greeting 5', id: 'g5', text: 'Hello %PCName. Heard the latest rumors?', segments: seg('Hello ', { t: '%PCName', macro: 'PCName' }, '. Heard the ', { t: 'latest rumors', topic: 'latest rumors' }, '?'),
    script: 'Journal "MS_Test" 10\nAddTopic "Secret Place"' }));
  const ok = await T.talkTo({ key: 'f1', id: 'fargoth' }, {});
  await tick();
  t.ok(ok && T.open && S.menuOpen() && T.holds(), 'the window is up: MenuMode, the world held');
  t.ok(!w.App.R.fly.keys.W, 'a held walking key is let go: its release is not seen while the window is up');
  t.ok(asked.length === 2, 'the greeting\'s result ran, so the topic list is asked again: ' + asked.length);
  const req = asked[0][1];
  t.ok(req.speaker === 'fargoth' && req.topic === '' && req.cell === 'Seyda Neen, Census and Excise Office' && req.state.pcSex === 'Male' && req.state.pcLevel === 3, 'the greeting asked with the cell and the player: ' + J(req).slice(0, 200));
  t.ok(req.state.game.values.pchealthpercent === 50 && req.state.game.values.pcpersonality === 65 && req.state.game.gold === 120 && req.state.game.personality === 65 && req.state.game.values.talkedtopc === 0, 'the game\'s answers: ' + J(req.state.game).slice(0, 200));
  t.ok(S.state.journal.get('ms_test') === 10 && T.known().has('secret place') && T.known().has('latest rumors'), 'the result ran (Journal, AddTopic) and the link taught its topic');
  const box = d.getElementById('wgTalk');
  t.ok(box && /Hello Ilen\. Heard the latest rumors\?/.test(box.querySelector('.tx').textContent), 'the text with %PCName filled: ' + (box && box.querySelector('.tx').textContent));
  t.ok(/Your journal has been updated/.test(box.textContent), 'the journal notice under the response');
  const topicsShown = [...box.querySelectorAll('.tp [data-tt]')].map(a => a.textContent);
  t.ok(J(topicsShown) === '["latest rumors","Secret Place"]', 'only topics the player knows, sorted: ' + J(topicsShown));
  t.ok(J([...box.querySelectorAll('.tp [data-ts]')].map(a => a.dataset.ts)) === '["Persuasion","Barter"]', 'Persuasion, then the services');
  t.ok(S.actors.get('f1')._talked === true, 'the greeting sets Talked To PC');
  t.ok(J(T.listed(['Zebra', 'Écho', 'apple', 'Edge'], true)) === '["apple","Écho","Edge","Zebra"]', 'case ignored, accents beside their letter: ' + J(T.listed(['Zebra', 'Écho', 'apple', 'Edge'], true)));

  // ---- a topic with Choice: topics are ignored while choices are up; a choice asks the same topic again.
  let late; answers.push(ans({ topic: 'latest rumors', id: 'r1', text: 'Want to hear it?', segments: seg('Want to hear it?'), script: 'Choice "Yes" 1\nChoice "No" 2' }), () => new Promise(r => { late = r; }));
  await T.topic('latest rumors');
  await tick();
  t.ok(typeof late === 'function' && !T._busy, 'the choices take a click while the topic list is still being made again');
  t.ok(J(T.choices.map(c => c.label)) === '["Yes","No"]' && T.choiceTopic === 'latest rumors', 'the choices are up for their topic, a second Choice under the first');
  const n0 = asked.length;
  await T.topic('Secret Place');
  t.ok(asked.length === n0, 'a topic click while choices are up is ignored');
  t.ok(T.goodbye() === false && T.open, 'Goodbye does nothing while choices are unanswered');
  answers.push(ans({ topic: 'latest rumors', id: 'r1y', text: 'They say...', segments: seg('They say...'), script: 'ModDisposition 80\nGoodbye' }), ans(null, { disposition: 100 }));
  const clicked = T.choose(1);
  t.ok(!box.querySelector('[data-tc]'), 'a click takes the choices away at once, before the answer');
  await clicked; await tick();
  late(ans(null, { topics: ['stale'] })); await tick();
  t.ok(!T.topics.includes('stale'), 'the topic list asked before the choice is dropped');
  const ch = asked[asked.length - 2][1];
  t.ok(ch.topic === 'latest rumors' && ch.choice === 1, 'the choice asks its topic with its number: ' + J([ch.topic, ch.choice]));
  const F = S.actors.get('f1');
  t.ok(T.who.disposition === 100 && F.disp === 50 + 60, 'ModDisposition: the computed 40 held to 100, the byte moved by 60: ' + T.who.disposition + ' / ' + F.disp);
  t.ok(T.choices.length === 1 && T.choices[0].bye, 'Goodbye leaves one choice that closes');
  T.choices.unshift({ label: 'Stay', n: 1 }); T.draw();
  box.querySelectorAll('[data-tc]')[1].onclick();
  t.ok(!T.open && !S.menuOpen() && box.hidden, 'its click closes the window');

  // ---- the arrest: the guard's greeting, Jail, the sentence once the window is closed.
  // ---- a topic that leaves the list leaves its links in the text plain, for good (r75 2.2).
  { if (T.open) T.close();
    const g = topics => ans({ topic: 'x', id: 'x' + topics.length, text: 't', segments: seg('Of ', { t: 'latest rumors', topic: 'latest rumors' }, ' and ', { t: 'Secret Place', topic: 'Secret Place' }), script: '' }, { topics, speaker: { id: 'fargoth', name: 'Fargoth' } });
    const links = () => [...d.querySelectorAll('#wgTalk .tx .ln')].map(a => a.dataset.tt).join();
    answers.push(g(['latest rumors', 'Secret Place']));
    await T.talkTo({ key: 'f1', id: 'fargoth' }, {}); await tick();
    t.ok(links() === 'latest rumors,Secret Place', 'both links live: ' + links());
    answers.push(Object.assign(g(['latest rumors']), { line: null })); await T.topic('latest rumors'); await tick();
    t.ok(links() === 'latest rumors' && /Secret Place/.test(d.querySelector('#wgTalk .tx').textContent), 'the dropped topic is plain text: ' + links());
    answers.push(Object.assign(g(['latest rumors', 'Secret Place']), { line: null })); await T.topic('latest rumors'); await tick();
    t.ok(links() === 'latest rumors', 'and stays plain when the topic comes back: ' + links());
    T.close(); }
  S.state.pcBounty = 250;
  S.state.globals.set('gamehour', { name: 'GameHour', kind: 'f', v: 3 });
  S.state.globals.set('dayspassed', { name: 'DaysPassed', kind: 's', v: 7 });
  S.state.globals.set('crimegolddiscount', { name: 'CrimeGoldDiscount', kind: 's', v: 0 });
  P.hp = 1; P.fp = 0; P.mp = 10;
  // Jail's recovery: the player's comes hour by hour as asleep; another actor gets all back, magicka not if Stunted
  // (crimePrisonTime 0x56a620, cs-ghidra/crime_and_stealth.md 9.3). F stands in as a Stunted one.
  Object.assign(F, { max: [30, 40, 50], hp: 2, mp: 0, fp: 0 });
  const stuntedWas = w.WgPlayRest.stunted; w.WgPlayRest.stunted = A => A === F;
  const G = S.actorOf({ key: 'g1', id: 'guard1' }, true); G._arrest = true;
  answers.push(ans({ topic: 'Greeting 1', id: 'ga', text: 'Stop right there!', segments: seg('Stop right there!'), script: 'Choice "Pay" 1 "Jail" 2' }, { speaker: { id: 'guard1', name: 'Guard' }, globals: { pchascrimegold: 0, crimegolddiscount: 125.5 } }));
  await T.talkTo({ key: 'g1', id: 'guard1' }, { arrest: true });
  await tick();
  const gq = asked.filter(q => q[1].speaker === 'guard1')[0][1];
  t.ok(T.open && gq.state.game.bounty === 250, 'the guard greets; the bounty goes with the question');
  t.ok(gq.state.globals.gamehour === 12, 'GameHour is the clock, not the record\'s start value: ' + gq.state.globals.gamehour);
  t.ok(S.state.globals.get('crimegolddiscount').v === 125.5 && S.read(null, 'crimegolddiscount', { run: { locals: new Map() } }) === 125 && S.state.globals.get('pchascrimegold').v === 0, 'the fine\'s globals are set for the result scripts: a float in the record, a short read cut (r107 2)');
  answers.push(ans({ topic: 'Greeting 1', id: 'gj', text: '', segments: [], script: 'GoToJail' }, { speaker: { id: 'guard1', name: 'Guard' } }));
  await T.choose(2);
  await tick();
  t.ok(S.bounty() === 0 && !G._arrest && T._jail === 250, 'GoToJail: bounty 0, the arrest over, the sentence waiting for the window to close');
  const day0 = S.state.day;
  T.goodbye();
  await new Promise(r => setTimeout(r, 5));
  t.ok(doors.length === 1 && doors[0].cell === 'Seyda Neen, Prison', 'to the nearest prison marker\'s door: ' + J(doors));
  t.ok(S.state.day === day0 + 2, 'two days pass (250 / 100): ' + day0 + ' -> ' + S.state.day);
  t.ok(S.state.globals.get('dayspassed').v === 9 && P.hp === 80 && P.fp === 200 && P.mp === 50, 'DaysPassed counts them and the player wakes restored: ' + J([S.state.globals.get('dayspassed').v, P.hp, P.fp]));
  w.WgPlayRest.stunted = stuntedWas;
  t.ok(F.hp === 30 && F.fp === 50 && F.mp === 0, 'another actor restored, but no magicka while Stunted: ' + J([F.hp, F.mp, F.fp]));
  { // A Stunted player sleeps the sentence through with no magicka back.
    const R = w.WgPlayRest, was = R.stunted; R.stunted = A => A === P; P.mp = 5; P.hp = 1;
    for (let i = 0; i < 48; i++) R.recover(P, true);
    R.stunted = was;
    t.ok(P.mp === 5 && P.hp === 80, 'a Stunted player\'s sleep gives health, not magicka: ' + J([P.hp, P.mp])); }
  const msg = d.getElementById('wgTalkMsg');
  t.ok(msg && !msg.hidden && /You spent 2 days in prison\./.test(msg.textContent) && T.holds(), 'the message, the world held until OK: ' + (msg && msg.textContent));
  msg.querySelector('#wgTalkOk').onclick();
  t.ok(!T.holds(), 'OK lets the world go');

  // The sentence's rule: one skill a day, Security and Sneak up, the rest down.
  let k = 0; const seq = [18 / 27 + 0.001, 0, 19 / 27 + 0.001];
  const plan = T.sentence(320, 100, null, () => seq[k++ % 3]);
  t.ok(plan.days === 3 && plan.skills[18] === 31 && plan.skills[0] === 29 && plan.skills[19] === 31, 'a skill a day: ' + J(plan.changes));
  t.ok(T.sentence(50, 100).days === 1, 'at least one day');
  const full = T.sentence(100, 100, T.SKILLS.map(() => 100), () => 18 / 27 + 0.001);
  t.ok(full.skills[18] === 100 && !full.changes.length && J(full.gains) === '[18]' && J(plan.gains) === '[18,19]', 'held at 100, still a gain toward the level: ' + J([full.gains, plan.gains]));
  // The game's calendar, hour by hour: 24 is still the same day; a month's length is the month before it.
  { const R = w.WgPlayRest, st = { day: 30, month: 7, year: 427, globals: new w.Map() };
    t.ok(R.passHour(st, 23) === 24 && st.day === 30 && R.passHour(st, 24) === 0 && st.day === 31 && st.month === 7, 'past 24 the day turns: ' + J([st.day, st.month]));
    Object.assign(st, { day: 31, month: 11 }); R.passHour(st, 24);
    t.ok(st.day === 1 && st.month === 1 && st.year === 428, 'after month 11 comes month 1: ' + J([st.day, st.month, st.year])); }

  // ---- PayFine: the arrest and the fights end, the bounty stays (the script's SetPCCrimeLevel clears it).
  S.state.pcBounty = 90; G._arrest = true; G.enemies = [{ player: true }];
  S.call(S.parse('begin x\nPayFine\nend').body[0], { run: { script: 'x', locals: new Map() }, self: null });
  t.ok(S.bounty() === 90 && !G._arrest && !G.enemies.length, 'PayFine keeps the bounty and ends the arrest and the fight');

  // ---- text macros, as the game's table has them: the speaker's, the player's, a key, a global, and what is none.
  {
    const keep = T.who, menus = w.WgMenus, was = P.factions;
    w.WgMenus = { rec: (t, id) => ({ classes: { trader: { n: 'Trader' } }, factions: { guild: { n: 'The Guild', ranks: ['Novice', 'Adept', 'Master'] } } }[t] || {})[String(id).toLowerCase()] || null };
    w.WgPlay.keymap = () => ({ activate: [0, 57] }); w.WgPlay.label = () => 'Space';
    P.factions = new w.Map([['guild', 1]]);
    S.state.globals.set('mycount', { name: 'myCount', kind: 's', v: 4 }); S.state.globals.set('myrate', { name: 'myRate', kind: 'f', v: 2.5 });
    const who = { name: 'Ra', speaker: { name: 'Ra', race: 'Khajiit', class: 'trader', faction: 'guild', rank: 0 } };
    t.ok(T.fill('%Name the %class of %Faction, %Rank; you: %PCNames, %PCRank, %NextPCRank', who) === 'Ra the Trader of The Guild, Novice; you: Ilens, Adept, Master', 'the speaker and the player: ' + T.fill('%Name the %class of %Faction, %Rank; you: %PCNames, %PCRank, %NextPCRank', who));
    t.ok(T.fill('^PCName presses %ActionActivate, %mycount at %myrate; 50% of %nothing') === 'Ilen presses Space, 4 at 2.5; 50% of %nothing', 'a message box, a key, globals: ' + T.fill('^PCName presses %ActionActivate, %mycount at %myrate; 50% of %nothing'));
    t.ok(T.fill('%Name %Rank', null) === 'Ilen %', 'in a book the player is the one named, with no rank: ' + T.fill('%Name %Rank', null));
    T.who = keep; w.WgMenus = menus; P.factions = was;
  }

  // ---- the player's factions reach the engine: joined with the rank, expelled, the reputation in each, and the sheet that
  // Rank Requirement compares.
  {
    const was = [P.factions, P.facOut, P.facRep];
    P.factions = new w.Map([['fighters guild', 2], ['mages guild', 0]]); P.facOut = new w.Set(['mages guild']); P.facRep = new w.Map([['fighters guild', 15], ['thieves guild', 3]]);
    const st = T.stateFor(null);
    t.ok(J(st.factions) === J({ 'fighters guild': 2, 'mages guild': 0 }) && st.pcFaction === '' && J(st.expelled) === J(['mages guild']), 'joined and expelled: ' + J([st.factions, st.expelled]));
    t.ok(J(st.factionReputation) === J({ 'fighters guild': 15, 'thieves guild': 3 }), 'the reputation in each faction: ' + J(st.factionReputation));
    t.ok(st.game.baseAttributes.length === 8 && st.game.baseSkills.length === 27, 'the sheet for Rank Requirement');
    P.factions = new w.Map(); P.facOut = new w.Set(); P.facRep = new w.Map();
    t.ok(T.stateFor(null).pcFaction === '-' && J(T.stateFor(null).expelled) === '[]', 'in no faction');
    [P.factions, P.facOut, P.facRep] = was;
  }

  // ---- r112 7: the conditions Play did not answer: PC Reputation, the diseases, Corprus and Vampire, the clothing's value,
  // Creature Target.
  {
    const keep = { menus: w.WgMenus, eq: P.equipped, rep: P.reputation, hst: S.hasSpellType, eff: S.effectOn };
    w.WgMenus = { rec: () => null, item: id => ({ robe_x: { t: 'CLOT', v: 30 }, helm_x: { t: 'ARMO', v: 120 }, ring_x: { t: 'CLOT', v: 5 }, sword_x: { t: 'WEAP', v: 400 } })[id] || { t: 'MISC', v: 0 } };
    P.equipped = new w.Set(['robe_x', 'helm_x', 'ring_x', 'sword_x']); P.reputation = 7;
    S.hasSpellType = (A, ty) => ty === 2; S.effectOn = (A, e) => e === 133;
    const v = T.stateFor(null).game.values;
    t.ok(v.pcclothingmodifier === 155 && v.pcreputation === 7, 'the worn armor and clothing summed (no weapon), the reputation: ' + J([v.pcclothingmodifier, v.pcreputation]));
    t.ok(v.pcblightdisease === 1 && v.pccommondisease === 0 && v.pcvampire === 1 && v.pccorprus === 0, 'blight, no common disease, a vampire, no corprus: ' + J(v));
    const rat = { key: 'r1', tag: 'CREA' };
    const A = { max: [100], hp: 50, combat: { key: 'r1' } }, keepActor = S.actorOf; S.actorOf = (x) => (x && x.key === 'r1' ? rat : null);
    t.ok(T.stateFor({ A }).game.values.creaturetarget === 1, 'the speaker fights a creature: Creature Target 1');
    A.combat = { player: true }; t.ok(T.stateFor({ A }).game.values.creaturetarget === 0, 'the player, not a werewolf: 0');
    A.combat = null; t.ok(T.stateFor({ A }).game.values.creaturetarget === 0, 'no target: 0');
    S.actorOf = keepActor; w.WgMenus = keep.menus; P.equipped = keep.eq; P.reputation = keep.rep; S.hasSpellType = keep.hst; S.effectOn = keep.eff;
  }

  // ---- a game started: the topics another game learned go (a new game knows none until a link or AddTopic teaches one).
  {
    S.topics.clear();
    T.learn('Old Topic');
    T.forget();
    t.ok(!T.known().has('old topic') && w.localStorage.getItem('wgPlayTopics') === null, 'the list starts empty');
    T.learn('latest rumors');
    t.ok(T.known().has('latest rumors') && J(JSON.parse(w.localStorage.getItem('wgPlayTopics'))) === J(['latest rumors']), 'and learns again');
  }

  // ---- voice lines: one pick with `voice`, the result run, refused when it cannot speak.
  answers.push(ans({ topic: 'Hello', id: 'h1', text: 'Hm.', script: 'set talked to 1', sound: 'Vo\\w\\m\\Hlo_WM001.mp3' }));
  const r = await T.voiceLine(F, 'hello');
  const vq = asked[asked.length - 1][1];
  t.ok(vq.voice === true && vq.topic === 'Hello' && r && r.file === 'Vo\\w\\m\\Hlo_WM001.mp3' && r.info.id === 'h1', 'the Hello line, asked as a voice: ' + J(r));
  F.fp = -1;
  t.ok(await T.voiceLine(F, 'hello') === null, 'no line from one too tired');
  F.fp = 100;
  t.ok(T.odds('iVoiceHitOdds', () => 0) === false && T.odds('nothing') === false, 'odds of 0 never speak');

  // ---- ModDisposition before the record's byte is read: kept for when it is (not on top of a guessed 50).
  {
    const stub = w.WgAI, asks = [];
    w.WgAI = { dispOf: () => null, askDisp: A => { asks.push(A.id); return Promise.resolve(); } };
    const held = F.disp; delete F.disp;
    T.runResult('ModDisposition 10\nModDisposition 5', { id: 'fargoth', t: F.t }, 'md');
    t.ok(F.dispAdd === 15 && F.disp === undefined && asks.length === 2, 'the change waits for the record: ' + J([F.dispAdd, F.disp]));
    delete F.dispAdd; F.disp = held; w.WgAI = stub;
  }

  // ---- the voice odds are read before anyone is spoken to: one voice question, its result not run.
  {
    const n = asked.length;
    answers.push(ans(null, { gmst: { fVoiceIdleOdds: 0, iVoiceHitOdds: 30 } }));
    T.idleTick(0.1); T.idleTick(0.1);
    await new Promise(r => setTimeout(r, 5));
    T.idleTick(0.1);
    t.ok(asked.length === n + 1 && asked[n][1].voice === true && T.gm.iVoiceHitOdds === 30, 'asked once: ' + (asked.length - n) + ', ' + T.gm.iVoiceHitOdds);
    T.gm.iVoiceHitOdds = 0;
  }

  // ---- idle lines only from an NPC whose lower body is in a plain idle (r101): none in a weapon's stance or a walk.
  {
    const keep = { speak: T.speak, odds: T.gm.fVoiceIdleOdds, los: S.los, dist: S.dist, canTalk: T.canTalk, cellHere: S.cellHere };
    const said = [];
    T.speak = (A, kind) => { said.push([A.id, kind]); }; T.gm.fVoiceIdleOdds = 1e9; S.los = () => true; S.dist = () => 100; T.canTalk = () => true; S.cellHere = () => true;
    const only = () => { for (const A of S.actors.values()) if (A !== F) A._helloBusy = true; };
    const free = () => { for (const A of S.actors.values()) delete A._helloBusy; };
    const lower = g => { S.anims.set(F.key, { slots: [g ? { group: g } : null, null, null, null], queue: [] }); };
    const keepAnim = S.anims.get(F.key); F.combat = null; only();
    const tick = () => { said.length = 0; T.idleTick(1, () => 0); return said.length; };
    lower(null); const none = tick();
    lower('Idle4'); const idle4 = tick();
    lower('Idle1h'); const stance = tick();
    lower('Idle2w'); const stance2 = tick();
    lower('WalkForward'); const walk = tick();
    lower('IdleSneak'); const sneak = tick();
    t.ok(none === 1 && idle4 === 1, 'a plain idle, or nothing played: the line is rolled: ' + J([none, idle4]));
    t.ok(stance === 0 && stance2 === 0 && walk === 0 && sneak === 0, 'a weapon stance, a walk or IdleSneak: no idle line: ' + J([stance, stance2, walk, sneak]));
    if (keepAnim) S.anims.set(F.key, keepAnim); else S.anims.delete(F.key);
    free(); Object.assign(T, { speak: keep.speak, canTalk: keep.canTalk }); T.gm.fVoiceIdleOdds = keep.odds; S.los = keep.los; S.dist = keep.dist; S.cellHere = keep.cellHere;
  }

  // ---- PlayBink in a result: the video plays, then the statements after it run (not an error, nothing lost).
  let ended; const played = [];
  w.WgVideo = { play: (file, opt) => { played.push([file, opt.esc]); return new Promise(done => { ended = done; }); } };
  const who = { id: 'fargoth', t: F.t }, logged = S.log.length;
  who.inst = { locals: new Map([['seen', { kind: 'short', v: 0 }]]) };
  T.runResult('set seen to 1\nif ( seen == 1 )\nPlayBink "mw_cavern.bik" 1\nset seen to 2\nendif\nset seen to ( seen + 10 )', who, 'bink');
  t.ok(J(played) === '[["mw_cavern.bik",true]]' && who.inst.locals.get('seen').v === 1, 'the result waits in its video: ' + J([played, who.inst.locals.get('seen').v]));
  t.ok(!S.log.slice(logged).some(x => x.kind === 'error'), 'PlayBink is not a script error: ' + J(S.log.slice(logged)));
  ended('ended');
  await new Promise(r => setTimeout(r, 5));
  t.ok(who.inst.locals.get('seen').v === 12, 'and goes on from the next statement: ' + who.inst.locals.get('seen').v);
  who.inst.locals.get('seen').v = 0;
  T.runResult('PlayBink "mw_cavern.bik" 0\nset seen to 5', who, 'bink2');
  ended('stopped');
  await new Promise(r => setTimeout(r, 5));
  t.ok(who.inst.locals.get('seen').v === 0, 'a video stopped by leaving Play does not go on');
  delete w.WgVideo;

  // ---- lip sync's level: the peak per 1152-sample frame, |peak| / 32768; a WAV 0.5; past the end -1.
  const ch2 = new Float32Array(2304); ch2[10] = -0.5; ch2[1500] = 0.25;
  const pk = T.peaks(ch2);
  t.ok(J(pk) === '[16384,8192]', 'a peak per frame: ' + J(pk));
  t.ok(T.level({ peaks: pk, rate: 1152, dur: 2 }, 0.5) === 0.5 && T.level({ peaks: pk, rate: 1152, dur: 2 }, 1.5) === 0.25 && T.level({ peaks: null, dur: 1, rate: 1 }, 0.5) === 0.5 && T.level({ peaks: pk, rate: 1152, dur: 2 }, 3) === -1, 'the level at a time');

  // ---- Companion Share (cs-ghidra/archive/r73_reading_list.md): the dialogue window hidden, not closed, and back when the share ends.
  { const keep = { who: T.who, open: T.open, menus: w.WgMenus }, inst = { locals: new Map([['companion', { kind: 'short', v: 1 }], ['minimumprofit', { kind: 'float', v: 0 }]]) };
    let got = null;
    w.WgMenus = { share: (tt, name, i, back) => { got = { tt, name, i, back }; return Promise.resolve(true); } };
    T.who = { t: { key: 'f1', id: 'fargoth' }, A: { tag: 'NPC_' }, id: 'fargoth', inst, name: 'Fargoth', services: [], disposition: 40 }; T.open = true; T.choices = null; T.draw();
    t.ok(T.serviceRows().some(r => r.id === 'Companion Share') && !T._el.hidden, 'a companion offers its share');
    t.ok(await T.companionShare() === true && T.open && T._el.hidden && got && got.i === inst && got.name === 'Fargoth', 'the share opens with the companion\'s locals; the dialogue is hidden, not closed');
    T.draw(); t.ok(T._el.hidden, 'and stays hidden while the share is up');
    got.back(); t.ok(T.open && !T._el.hidden, 'the dialogue window comes back when the share ends');
    T.close(true); T.who = keep.who; T.open = keep.open; w.WgMenus = keep.menus; }

  // ---- sActorInCombat (cs-ghidra/archive/r73_reading_list.md): an NPC that would attack the player on sight (its fight score to the
  // player, 77_wg_ai.js `fightFor` 0x530a20, not 0) or that is fighting anyone is not spoken to; a calm one is.
  { w.eval(src('95_wg_play_items.js'));
    const keep = { talkTo: T.talkTo, gm: T.gm, ai: w.WgAI }, talked = [], scored = [];
    let score = 0;
    T.talkTo = (tt) => { talked.push(tt.key); return Promise.resolve(true); };
    T.gm = Object.assign({}, T.gm, { sActorInCombat: 'This character is in combat.' });
    w.WgAI = Object.assign({}, keep.ai, { fightFor: (SS, A, B, TT, dd) => { scored.push([A.key, !!TT.player, Math.round(dd)]); return score; } });
    T.open = false; T._busy = false; said.length = 0;
    const F = S.actorOf({ key: 'f1', id: 'fargoth' }, true); F.combat = null; F.enemies = []; F.dead = false; F.out = false;
    score = 140;
    t.ok(T.activate({ key: 'f1', id: 'fargoth' }) === true && !talked.length && said[0] === 'This character is in combat.', 'one that would attack on sight: sActorInCombat, no talk: ' + J(said));
    t.ok(scored.length && scored[0][0] === 'f1' && scored[0][1] && scored[0][2] > 50 && scored[0][2] < 150, 'its fight score to the player, at its distance (about 100): ' + J(scored));
    score = 0; said.length = 0;
    t.ok(T.activate({ key: 'f1', id: 'fargoth' }) === true && J(talked) === '["f1"]' && !said.length, 'a calm one is spoken to');
    F.combat = { key: 'g1' }; F.enemies = [{ key: 'g1' }]; talked.length = 0;
    t.ok(T.activate({ key: 'f1', id: 'fargoth' }) === true && !talked.length && said[0] === 'This character is in combat.', 'one fighting someone else: refused');
    F.combat = null; F.enemies = [];
    const C = S.actorOf({ key: 'c1', id: 'mudcrab' }, true); score = 140; said.length = 0;
    t.ok(!w.WgPlayItems.inCombat(C), 'a creature is not refused this way (r73 names NPCs)');
    T.talkTo = keep.talkTo; T.gm = keep.gm; w.WgAI = keep.ai; }
};
