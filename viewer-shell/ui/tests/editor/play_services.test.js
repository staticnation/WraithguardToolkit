/* Play's service windows (src/95_wg_play_services.js, cs-ghidra/archive/r52_services.md): persuasion's ratings, rolls and
   disposition changes (temporary against permanent), the skill uses, the bribe's gold, the reply topic and Goodbye. */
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
  w.eval(`var App={_scene:{origin:[0,0], centre:{kind:'int', name:'Balmora, Shop'}, cells:[{kind:'int', name:'Balmora, Shop', refs:[{id:'ra', key:'r1', pos:[0,0,0], rot:[0,0,0], scale:1}]}]},
    R:{cam:{tx:0, ty:0, tz:116, dist:1, el:0, az:0}}};`);
  w.eval(src('73_wg_scripts.js'));
  w.eval(src('95_wg_play_look.js')); w.eval(src('95_wg_play_talk.js'));
  w.eval(src('95_wg_play_services.js'));
  w.eval(src('95_wg_play_rest.js'));
  w.eval(src('95_wg_play_menus.js'));
  const S = w.WgScripts, T = w.WgTalk, V = w.WgPlaySvc, J = JSON.stringify;
  clearInterval(T._tick);
  S.drawState = () => {}; S.drawLog = () => {};
  S.actorDefs.set('ra', { tag: 'NPC_', stats: [50, 50, 100, 5], rates: [30, 30, 20, 0] });
  const P = S.actorOf({ player: true }, true);
  Object.assign(P, { name: 'Ilen', race: 'Dark Elf', sex: 'm', level: 4, attr: [40, 50, 50, 50, 50, 50, 50, 40], fp: 200, max: [80, 50, 200] });
  P.items.set('gold_001', 120);
  w.WgPlay = { on: true, session: { started: true }, _ini: {}, say() {} };
  w.WgAI = { dispOf: A => (A.disp != null ? +A.disp : 40), playerUnseen: () => false };

  const skills = new Array(27).fill(20); skills[24] = 45; skills[25] = 35;
  const svc = {
    speaker: { id: 'ra', attributes: [40, 40, 40, 40, 40, 40, 50, 40], skills, level: 5, reputation: 2, disposition: 40 },
    items: {}, spells: {}, class: null, skills: Array.from({ length: 27 }, () => ({ attribute: 0, uses: [1, 1, 1, 1] })),
    gmst: { fFatigueBase: 1.25, fFatigueMult: 0.5, fPersonalityMod: 5, fLuckMod: 10, fReputationMod: 1, fLevelMod: 5, iPerMinChance: 5, iPerMinChange: 10,
      fPerDieRollMult: 0.3, fPerTempMult: 2, fBribe10Mod: 35, fBribe100Mod: 75, fBribe1000Mod: 150, sAdmire: 'Admire', sBribe10Gold: 'Bribe 10 Gold', sPersuasion: 'Persuasion' },
  };
  svc.skills[25].uses = [1, 0.25, 0, 0]; svc.skills[24].uses = [7, 9, 0, 0];
  const asked = [];
  let line = null, refusal = null;
  w.WgEditor = {
    nativeLinks: async () => new Set(),
    ask: async (link, body) => {
      asked.push([link, body]);
      if (link === 'editPlayServices') return svc;
      if (body.topic === 'Service Refusal') return { topics: [], line: refusal, disposition: 40 };
      if (/ (Success|Fail)$/.test(body.topic)) return { topics: [], line: { topic: body.topic, id: 'p1', text: 'Reply to ' + body.topic, segments: [{ t: 'Reply to ' + body.topic }], script: '' }, disposition: 45 };
      return { speaker: { id: 'ra', name: 'Ra' }, topics: [], line, disposition: 40, services: ['Barter'], gmst: {} };
    },
  };
  await T.talkTo({ key: 'r1', id: 'ra' }, {});
  const A = T.who.A;

  // ---- the ratings and the target: fatigue full (term 1.25 - 0) for both.
  V.data = svc; V.who = T.who;
  const pc = V.pc(), npc = V.npc();
  t.ok(pc.fp === 1.25 && npc.fp === 1.25, 'the fatigue term at full fatigue: ' + J([pc.fp, npc.fp]));
  // Player: P 10, L 4, R 0, V 20, Speechcraft 20 (the form's default is 30 for skills: see below).
  const a = V.ratings({ attr: [0, 0, 0, 0, 0, 0, 50, 40], skills, level: 4, rep: 0, fp: 1 }, false);
  t.ok(a.r1 === 4 + 10 + 35 && a.r2 === a.r1 + 20 && a.r3 === 45 + 4 + 10, 'the player\'s three ratings (level not scaled): ' + J(a));
  const b = V.ratings({ attr: [0, 0, 0, 0, 0, 0, 50, 40], skills, level: 5, rep: 2, fp: 1 }, true);
  t.ok(b.r1 === 2 + 4 + 10 + 35 && b.r2 === 25 + b.r1 && b.r3 === 45 + 2 + 4 + 10, 'the NPC\'s, with level and reputation: ' + J(b));
  const eq = { attr: [0, 0, 0, 0, 0, 0, 50, 40], skills, level: 0, rep: 0, fp: 1 };
  t.ok(V.target('admire', eq, eq, 50) === 50 && V.target('admire', eq, eq, 100) === 5 && V.target('bribe100', eq, eq, 50) === 125, 'd and iPerMinChance, the bribe mod: ' + J([V.target('admire', eq, eq, 50), V.target('admire', eq, eq, 100), V.target('bribe100', eq, eq, 50)]));

  // ---- outcomes. fPerTempMult 2, iPerMinChange 10.
  let o = V.outcome('admire', 60, 50, 40);
  t.ok(o.success && o.temp === 20 && o.perm === 10, 'admire success: c raised to iPerMinChange, temp x fPerTempMult, perm back: ' + J(o));
  o = V.outcome('admire', 20, 60, 40);
  t.ok(!o.success && o.temp === -24 && o.perm === -12, 'admire failure: no floor: ' + J(o));
  o = V.outcome('admire', 90, 0, 95);
  t.ok(o.temp === 5 && o.perm === 2, 'held to 100, perm from what was applied: ' + J(o));
  o = V.outcome('intimidate', 80, 30, 50);
  t.ok(o.success && o.flee === 30 && o.fight === -30 && o.temp === 30 && o.perm === -15, 'intimidate success: flee up, fight down, disposition up now and down after: ' + J(o));
  o = V.outcome('intimidate', 60, 40, 50);
  t.ok(o.success && o.flee === 12 && o.temp === 0 && o.perm === 0, 'a small-margin intimidate changes no disposition (the game\'s own): ' + J(o));
  o = V.outcome('intimidate', 20, 70, 50);
  t.ok(!o.success && o.temp === -30 && o.perm === -15 && !o.fight && !o.flee, 'intimidate failure: ' + J(o));
  o = V.outcome('taunt', 80, 10, 50);
  t.ok(o.success && o.fight === 42 && o.flee === -42 && o.temp === -42 && o.perm === -21, 'taunt success: ' + J(o));
  o = V.outcome('taunt', 40, 40, 50);
  t.ok(!o.success && !o.fight && !o.flee && !o.temp && !o.perm, 'a taunt that ties its target fails and changes nothing: ' + J(o));
  t.ok(V.outcome('admire', 40, 40, 50).success && V.outcome('intimidate', 40, 40, 50).success, 'the others succeed on a tie');
  o = V.outcome('taunt', 20, 60, 50);
  t.ok(!o.success && !o.fight && o.temp === -24 && o.perm === -12, 'a failed taunt also lowers disposition: ' + J(o));

  // ---- the window: from the dialogue's service button, after no refusal.
  let btn = d.querySelector('#wgTalk [data-ts="Persuasion"]');
  t.ok(btn && !btn.classList.contains('sv'), 'Persuasion is live');
  V.data = null;
  await V.show('Persuasion');
  const box = d.getElementById('wgSvc');
  t.ok(box && !box.hidden && box.querySelectorAll('[data-pk]').length === 6, 'the six choices');
  t.ok(box.querySelector('[data-pk="bribe1000"]').classList.contains('off') && !box.querySelector('[data-pk="bribe100"]').classList.contains('off'), 'a bribe the player cannot pay is greyed');
  t.ok(!asked.some(x => x[1].topic === 'Service Refusal'), 'persuasion asks no service refusal');
  box.querySelector('#wgSvcClose').onclick();
  t.ok(box.hidden && T.open, 'Cancel goes back to the dialogue window');

  // ---- a bribe that succeeds: gold, the two uses, the reply.
  await V.show('Persuasion');
  V.rand = () => 0;
  A.items.set('gold_001', 5);
  o = await V.persuade('bribe10');
  t.ok(o && o.success && P.items.get('gold_001') === 110 && A.items.get('gold_001') === 15, 'ten gold moves: ' + J([P.items.get('gold_001'), A.items.get('gold_001')]));
  t.ok(P.skillUses[25] === 1 && P.skillUses[24] === 0.25, 'Speechcraft use 0, and Mercantile gets Speechcraft\'s use-1 amount: ' + J(P.skillUses));
  t.ok(asked.some(x => x[1].topic === 'Bribe Success') && /Reply to Bribe Success/.test(d.getElementById('wgTalk').textContent), 'the reply is the Bribe Success response');
  t.ok(A.disp === 40 + o.temp && box.hidden, 'the temporary disposition shows: ' + A.disp + ' for ' + J(o));
  V.rand = () => 0.999;
  await V.show('Persuasion');
  const o2 = await V.persuade('taunt');
  t.ok(o2 && !o2.success && P.skillUses[25] === 1.25, 'a failure gives use 1: ' + J(P.skillUses));
  const perm = o.perm + o2.perm, temp = o.temp + o2.temp;
  t.ok(A.disp === 40 + temp, 'both temporary changes: ' + A.disp);
  T.goodbye();
  t.ok(!T.open && A.disp === 40 + perm, 'Goodbye keeps only the permanent part: ' + A.disp + ' = 40 + ' + perm);

  // ---- a service refused: the response is said and no window opens.
  await T.talkTo({ key: 'r1', id: 'ra' }, {});
  refusal = { topic: 'Service Refusal', id: 'sr', text: 'Not for you.', segments: [{ t: 'Not for you.' }], script: '' };
  t.ok(await V.refused(T.who) === true && /Not for you/.test(d.getElementById('wgTalk').textContent), 'the refusal is said');
  refusal = { topic: 'Info Refusal', id: 'ir', text: 'Hm.', segments: [], script: '' };
  t.ok(await V.refused(T.who) === false, 'an Info Refusal is no refusal of the service');
  T.close(true);

  // ---- the price formula (r52 1): equal sides at disposition 50 pay base and are paid half.
  const side = (merc, luck, per, fp) => { const s = new Array(27).fill(0); s[24] = merc; return { skills: s, attr: [0, 0, 0, 0, 0, 0, per, luck], fp }; };
  const even = side(30, 40, 50, 1);
  t.ok(V.priceFrom(100, true, even, even, 50) === 100 && V.priceFrom(100, false, even, even, 50) === 50, 'base and half: ' + J([V.priceFrom(100, true, even, even, 50), V.priceFrom(100, false, even, even, 50)]));
  t.ok(V.priceFrom(100, true, even, even, 90) === 80 && V.priceFrom(100, false, even, even, 90) === 70, 'disposition 90 takes 20 off and adds 20: ' + V.priceFrom(100, true, even, even, 90));
  t.ok(V.priceFrom(100, true, even, even, 10) === 120, 'above the base: base + trunc: ' + V.priceFrom(100, true, even, even, 10));
  t.ok(V.priceFrom(100, true, side(200, 0, 0, 1), side(0, 0, 0, 1), 50) === 50, 'Mercantile capped at 100: ' + V.priceFrom(100, true, side(200, 0, 0, 1), side(0, 0, 0, 1), 50));
  t.ok(V.priceFrom(1, false, even, even, 50) === 1 && V.priceFrom(77, true, even, even, 0, true) === 77, 'at least 1; a creature the base price');

  // ---- what the merchant trades (0x5a5f00).
  const flags = ['BARTERS_WEAPONS', 'BARTERS_MISC_ITEMS'];
  t.ok(V.canTrade('a', { tag: 'WEAP' }, flags) && !V.canTrade('a', { tag: 'ARMO' }, flags) && !V.canTrade('k', { tag: 'MISC', key: true }, flags) && !V.canTrade('gold_001', { tag: 'MISC' }, flags), 'by type; no keys, no gold');
  t.ok(V.canTrade('a', { tag: 'ARMO', enchanted: true }, ['BARTERS_ENCHANTED_ITEMS']) && !V.canTrade('a', { tag: 'ARMO', enchanted: true }, flags), 'enchanted by the magic items flag');

  // ---- a trade from the window: stock with a leveled list and a restocking entry, gold both ways.
  svc.speaker = Object.assign({}, svc.speaker, { gold: 100, serviceFlags: flags, inventory: [[-3, 'dart'], [1, 'list']] });
  svc.items = { dart: { tag: 'WEAP', name: 'Dart', value: 10 }, list: { tag: 'LEVI', list: [['club', 1], ['axe', 9]], chanceNone: 0, allLevels: false, each: false },
    club: { tag: 'WEAP', name: 'Club', value: 40 }, axe: { tag: 'WEAP', name: 'Axe', value: 900 }, cup: { tag: 'MISC', name: 'Cup', value: 20 }, shoe: { tag: 'CLOT', name: 'Shoe', value: 5 } };
  refusal = null; V.rand = () => 0;
  await T.talkTo({ key: 'r1', id: 'ra' }, {});
  const M = T.who.A;
  M.items = new w.Map([['dart', 3], ['list', 1]]);
  P.items.set('cup', 2); P.items.set('shoe', 1); P.items.set('gold_001', 100);
  // What the merchant owns in the cell is on the pane too: its container's contents and its loose things.
  const menus = w.WgMenus, D0 = menus.D;
  menus.D = { items: { ring: { t: 'CLOT', w: 1 }, air: { t: 'MISC', w: 0 } } };
  const who = T.who.id, chest = { items: new w.Map([['ring', 2], ['gold_001', 9]]) }, actorOf = S.actorOf;
  w.listCellRefs = async () => ({ rows: [['chest', 'box', 'CONT', [0, 0, 0], '', who, false], ['r1', 'ring', 'CLOT', [0, 0, 0], '', who.toUpperCase(), false],
    ['r2', 'air', 'MISC', [0, 0, 0], '', who, false], ['r3', 'ring', 'CLOT', [0, 0, 0], '', 'someone else', false]] });
  S.actorOf = (x, make) => x.key === 'chest' ? chest : actorOf.call(S, x, make);
  const shelves = await V.shelves(T.who);
  t.ok(shelves.length === 2 && shelves[0].C === chest && shelves[1].key === 'r1', 'the chest and the loose ring: ' + shelves.length);
  V.sources = shelves;
  t.ok(V.shelf().get('ring') === 3 && !V.shelf().has('gold_001'), 'three rings, no gold: ' + J([...V.shelf()]));
  V.unstock('ring', 3);
  t.ok(!chest.items.has('ring') && S.disabled.has('r1') && !V.shelf().has('ring'), 'bought off the chest and the floor');
  S.disabled.delete('r1'); if (S.deleted) S.deleted.delete('r1'); delete w.listCellRefs; S.actorOf = actorOf; menus.D = D0; V.sources = [];
  t.ok(await V.show('Barter') === true && d.querySelector('#wgSvc [data-bi="club"]'), 'the window opens with the stock');
  const m = V.merchant();
  t.ok(m.stock.get('club') === 1 && !m.stock.has('list') && m.stock.get('dart') === 3 && m.gold === 100, 'the leveled list picked for the level: ' + J([...m.stock]));
  t.ok(V.pick('sell', 'shoe', 1) === false, 'clothing refused by this merchant');
  // Dragged between the panes: onto the table and back off it; let go in its own pane, nothing.
  { const mine = d.querySelector('[data-el=MenuInventory_scrollpane]'), theirs = d.querySelector('[data-el=MenuBarter_scrollpane]');
    t.ok(mine && theirs && (await V.dropTile('buy', 'club', 1, false, theirs, true, { id: 'club' })) === false && !V.deal.buy.size, 'let go where it came from: nothing');
    t.ok((await V.dropTile('buy', 'club', 1, false, mine, true, { id: 'club' })) === true && V.deal.buy.get('club') === 1, 'a merchant\'s thing dragged to your side goes on the table');
    t.ok((await V.dropTile('buy', 'club', 1, true, d.querySelector('[data-el=MenuBarter_scrollpane]'), true, { id: 'club' })) === true && !V.deal.buy.size, 'and dragged back, off it');
    t.ok(V.paneOf(d.body) === null, 'outside both panes: no pane'); }
  V.pick('buy', 'dart', 3); V.pick('sell', 'cup', 1);
  const asked2 = V.total();
  t.ok(asked2 === V.price(20, false) - V.price(30, true), 'a stack priced as one: ' + asked2);
  const before = P.items.get('gold_001'), d0 = M.disp == null ? 40 : M.disp;
  t.ok(V.makeOffer(asked2) === true, 'the asking total is taken without a roll');
  t.ok(P.items.get('dart') === 3 && P.items.get('cup') === 1 && P.items.get('gold_001') === before + asked2 && m.gold === 100 - asked2 && m.stock.get('cup') === 1, 'items and gold move: ' + J([...P.items]) + ' ' + m.gold);
  t.ok(M.disp === d0 + 1, 'an accepted offer adds iBarterSuccessDisposition for the talk: ' + M.disp);
  t.ok(V.merchant().stock.get('dart') === 3, 'a restocking stack is not lowered by a sale');
  { const kept = V.merchant().stock; w.WgCopies ? w.WgCopies.give(V.merchant(), 'dart', 2) : kept.set('dart', 5); V.prepareBarter(); V.unstock('dart', 4);
    t.ok(kept.get('dart') === 5, 'what is sold onto it stays: ' + kept.get('dart')); }
  // Something stolen from this merchant, offered: kept for nothing, a theft, the window closed.
  {
    const crimes = [], cc = S.commitCrime; S.commitCrime = (c, o) => crimes.push([c, o.value, o.known]);
    w.WgPlayFight = { stolenFrom: (A, id, marks) => (id === 'cup' ? marks.find(m => m === 'n:' + String(V.who.id).toLowerCase()) || '' : ''), itemRec: () => ({ v: 30, n: 'Cup' }), everyone() {}, say() {} };
    P.items.set('cup', 2); V.pick('sell', 'cup', 1); const gold = P.items.get('gold_001'), had = V.merchant().stock.get('cup') || 0;
    t.ok(V.makeOffer(V.total()) === false && P.items.get('cup') === 1 && P.items.get('gold_001') === gold && V.merchant().stock.get('cup') === had + 1 && J(crimes) === '[["Theft",30,true]]' && !V.open, 'stolen from it: ' + J(crimes));
    S.commitCrime = cc; delete w.WgPlayFight; P._offered = null; P.items.set('cup', 1); V.merchant().stock.set('cup', had);
    await V.show('Barter');
  }
  // A worse offer is rolled; a refusal costs disposition and moves nothing.
  V.pick('buy', 'club', 1);
  const want = V.total(), h = V.haggleTarget(want, want + 20);
  V.rand = () => 0.999;
  t.ok(want < 0 && h.percent === Math.trunc(100 * 20 / -want) && V.makeOffer(want + 20) === (h.target >= 99), 'rolled: ' + J([h, want]));
  V.rand = () => 0;
  const merc = P.skillUses[24];
  t.ok(V.makeOffer(want + 1) === true && P.skillUses[24] > merc, 'a rolled success gives Mercantile percent x use value 0: ' + J(P.skillUses));
  svc.items.axe.health = 100; V.data.items.axe = svc.items.axe;
  P._cond = new w.Map([['axe', 25]]);
  t.ok(V.worth('sell', 'axe') === 225 && V.worth('buy', 'axe') === 900, 'the player\'s worn weapon is worth its condition\'s share: ' + V.worth('sell', 'axe'));
  V.data.items.pick = { tag: 'LOCK', name: 'Pick', value: 100, uses: 25 };
  P.items.set('pick', 3); P._tools = new w.Map([['pick', 10]]);
  t.ok(V.worth('sell', 'pick') === 40 && V.worth('buy', 'pick') === 100 && V.stackWorth('sell', 'pick', 2) === 200 && V.stackWorth('sell', 'pick', 3) === 240, 'a worn tool is priced by its uses, one of the stack: ' + V.stackWorth('sell', 'pick', 3));
  P.items.delete('pick'); P._tools.delete('pick'); delete V.data.items.pick;
  V.pick('sell', 'dart', 3); m.gold = 0;
  t.ok(V.makeOffer(V.total()) === false && P.items.get('dart') === 3, 'the merchant cannot pay without gold');
  S.state.day += 2;
  t.ok(V.merchant().gold === 100, 'the barter gold is back after the delay');
  T.close(true);

  // ---- training: the three highest, the refusals, the swapped level settings, two hours.
  const hourBox = d.createElement('input'); hourBox.id = 'p_hour'; d.body.appendChild(hourBox); hourBox.value = '23';
  w.$ = (s, r) => (r || d).querySelector(s);
  const theirs = new Array(27).fill(5); theirs[26] = 80; theirs[11] = 70; theirs[3] = 70; theirs[0] = 60;
  svc.speaker = Object.assign({}, svc.speaker, { skills: theirs, inventory: [] });
  svc.class = { major: [11], minor: [26] };
  svc.skills[26].attribute = 6; svc.skills[11].attribute = 2; svc.skills[3].attribute = 0;
  Object.assign(svc.gmst, { iTrainingMod: 10, iLevelupMajorMult: 2, iLevelupMinorMult: 1, iLevelupMiscMultAttriubte: 1, iLevelupTotal: 10 });
  await T.talkTo({ key: 'r1', id: 'ra' }, {});
  P.items.set('gold_001', 2000); P.fp = 10; P.attrCount = new Array(8).fill(0); P.levelProgress = 0;
  P.pcSkills = new Array(27).fill(30); P.pcSkills[3] = 40; P.pcSkills[11] = 75;
  t.ok(await V.show('Training') === true, 'the training window opens');
  t.ok(J(V.trained()) === J([26, 3, 11]), 'the three highest: ' + J(V.trained()));
  t.ok(d.querySelectorAll('#wgSvc [data-train]').length === 3, 'three rows');
  t.ok(V.train(11) === false && P.pcSkills[11] === 75, 'above the trainer is refused');
  t.ok(V.train(3) === false && P.pcSkills[3] === 40, 'not below Strength is refused');
  // Training reads the skill as it stands, a fortified part counted; the Code Patch's fix 33 takes it off and wants a better
  // trainer.
  const mod = V.baseOf, tb = V.trainBase; V.baseOf = (p, k, i, v) => v - (k === 'skill' ? 10 : 0);
  const asIs = V.trainingPrice(26); V.trainBase = () => true; const byBase = V.trainingPrice(26);
  V.baseOf = mod; V.trainBase = tb;
  t.ok(asIs === V.price(300, true) && byBase === V.price(200, true), 'fortified by 10: 300 unpatched, 200 with fix 33: ' + J([asIs, byBase]));
  const price = V.trainingPrice(26), day = S.state.day;
  t.ok(price === V.price(300, true), 'the price on iTrainingMod x skill: ' + price);
  t.ok(V.train(26) === true && P.pcSkills[26] === 31 && P.items.get('gold_001') === 2000 - price, 'a point for gold: ' + P.pcSkills[26]);
  t.ok(P.levelProgress === 2 && P.attrCount[6] === 2, 'a minor skill takes the Major settings: ' + J([P.levelProgress, P.attrCount]));
  t.ok(!T.open && !V.open && hourBox.value === '0' && S.state.day !== day && P.fp > 10, 'the talk closes and two hours pass: ' + J([hourBox.value, S.state.day, day, P.fp]));

  // ---- travel: the guild guide's flat fare indoors; outdoors by distance, with the hours and sleep's recovery.
  Object.assign(svc.gmst, { fTravelMult: 1000, fTravelTimeMult: 8000, fMagesGuildTravel: 10, fRestMagicMult: 0.15 });
  svc.speaker = Object.assign({}, svc.speaker, { travel: [{ cell: 'Vivec, Guild of Mages', pos: [100, 200, 0], rot: [0, 0, 1] }, { cell: '', pos: [80000, 8192, 0], rot: [0, 0, 0] }] });
  const went = [];
  w.WgPlay.goDoor = async door => { went.push(door); return true; };
  w.WgPlay.isInterior = () => true;
  await T.talkTo({ key: 'r1', id: 'ra' }, {});
  await V.show('Travel');
  t.ok(d.querySelectorAll('#wgSvc [data-go]').length === 2, 'two destinations');
  let f = V.fare(1);
  t.ok(f.hours === 0 && f.charge === 10 && f.listed === V.price(10, true), 'indoors: the flat fare: ' + J(f));
  w.App._scene.centre = { kind: 'ext', x: 1, y: 1 };
  S.posOf = tg => tg.player ? [16000, 8192, 0] : [16100, 8192, 0];
  f = V.fare(1);
  t.ok(f.hours === 8 && f.charge === V.price(64, true) && f.listed === f.charge, 'outdoors by distance: ' + J(f));
  const here = S.here; S.here = () => true;   // their cells are not built here
  S.actors.set('pal', { key: 'pal', t: { key: 'pal' }, ai: { kind: 'follow', who: { player: true } } });
  t.ok(V.followers() === 1 && V.fare(1).charge === f.charge, 'one follower costs what none does');
  S.actors.set('pal2', { key: 'pal2', t: { key: 'pal2' }, ai: { kind: 'follow', who: { player: true } } });
  t.ok(V.fare(1).charge === 2 * f.charge, 'two double it');
  // A travel hour restores every living actor; a training hour the player alone.
  const hurt = { key: 'hurt', max: [50, 40, 100], hp: 10, mp: 5, fp: 0, attr: [40, 40, 40, 40, 40, 50] };
  S.actors.set('hurt', hurt);
  V.passHours(1);
  t.ok(hurt.hp === 10 && hurt.mp === 5, 'training leaves others as they are');
  V.passHours(1, true);
  t.ok(hurt.hp === 15 && hurt.mp > 5 && hurt.fp === 100, 'travel restores them: ' + J([hurt.hp, hurt.mp, hurt.fp]));
  S.actors.delete('hurt');
  // The followers are taken along: placed at the destination, their state with them.
  const pals = V.followerList(), placed0 = S.placed.length;
  S.inst.set('pal2', { key: 'pal2', id: 'pal2', locals: new w.Map([['stayoutside', { kind: 'short', v: 1 }]]) });
  V.moveFollowers(pals, 'Vivec, Guild of Mages', [1, 2, 3], 1);
  t.ok(S.placed.length === placed0 + 1 && S.disabled.has('pal') && !S.actors.has('pal') && !S.disabled.has('pal2'), 'one goes in, the stay-outside one waits');
  const gone = S.placed[S.placed.length - 1];
  t.ok(S.actors.get(gone.key) === pals[0] && gone.cell === 'vivec, guild of mages' && J(gone.pos) === J([1, 2, 3]) && pals[0].t.key === gone.key, 'its state is the placed one\'s');
  V.moveFollowers(pals, '', [80000, 8192, 0], 0);
  t.ok(S.placed.length === placed0 + 2 && pals[0].t.key === gone.key && gone.cell === '' && gone.pos[0] === 80000, 'outdoors both go, a placed one is moved: ' + S.placed.length);
  // Through a door: a fight with someone left behind is over, the package goes on, and the count of placed ones stands.
  { const B = pals[0]; let ended = 0; const was = S.combatEnd; S.combatEnd = A => { ended++; A.combat = null; A._back = true; };
    B.hp = 7; B.combat = { key: 'bandit' }; B.enemies = [{ key: 'bandit' }];
    V.moveFollowers([B], 'Addamasartus', [5, 6, 7], 2); S.combatEnd = was;
    t.ok(ended === 1 && B.enemies.length === 0 && B.hp === 7 && B.ai.kind === 'follow' && !B.ai.done && !B._back, 'its fight is over, its health and package are its own');
    t.ok(gone.cell === 'addamasartus' && J(gone.pos) === J([5, 6, 7]) && S.placed.length === placed0 + 2, 'it is in the cave again, once'); }
  // Whoever is in another cell neither walks nor counts as near.
  { const on = w.WgPlay.on, sc = w.App._scene; w.WgPlay.on = true; S.here = here;
    w.App._scene = { cells: [{ kind: 'int', name: 'Addamasartus', refs: [] }], centre: { kind: 'int', name: 'Addamasartus' } };
    t.ok(S.here(pals[0]) && !S.here({ key: 'far', t: { key: 'far' } }) && !S.here(pals[1]), 'who is here');
    // Set down on the player's spot, each stands beside it where it is free.
    const at = new w.Map(), pl = S.place, fl = S.floorAt, wk = w.WgWalk; S.place = (x, c) => at.set(x.key, c.pos); S.floorAt = p => p[2];
    w.WgWalk = { aiBlocked: (o, dx) => dx > 0 };
    V.besidePlayer([pals[0]], [0, 0, 0], 0);
    t.ok(at.size === 1 && Math.abs(at.get(pals[0].key)[0] + 72) < 1e-6, 'beside, on the free side: ' + J([...at.values()]));
    S.place = pl; S.floorAt = fl; w.WgWalk = wk;
    w.App._scene = sc; w.WgPlay.on = on; }
  S.actors.delete(pals[0].key); S.actors.delete(pals[1].key); S.inst.delete(pals[1].key); S.placed.length = placed0; S.disabled.delete('pal'); S.disabled.delete('pal2');
  P.items.set('gold_001', 1000); P.hp = 10; P.mp = 0; hourBox.value = '1';
  t.ok(await V.travel(1) === true && P.items.get('gold_001') === 1000 - f.charge && !T.open, 'paid, and the talk ends');
  t.ok(went.length === 1 && went[0].cell === '' && went[0].pos[0] === 80000 && hourBox.value === '9' && P.hp === 50 && P.mp > 0, 'moved, hours passed and rested: ' + J([went, hourBox.value, P.hp, P.mp]));

  // ---- spells: what the speaker has that the player has not, at fSpellValueMult x cost.
  svc.gmst.fSpellValueMult = 2;
  svc.speaker = Object.assign({}, svc.speaker, { spells: ['Fire', 'ward', 'Fire'], travel: [] });
  svc.spells = { fire: { name: 'Fire', cost: 10, type: 'Spell' }, ward: { name: 'Ward', cost: 500, type: 'Ability' } };
  await T.talkTo({ key: 'r1', id: 'ra' }, {});
  P.spells = new w.Set(); P.items.set('gold_001', 100);
  await V.show('Spells');
  t.ok(J(V.forSale()) === J(['fire', 'ward']), 'every type, once: ' + J(V.forSale()));
  t.ok(V.spellPrice('fire') === V.price(20, true), 'the price');
  t.ok(d.querySelector('#wgSvc [data-spell="ward"]').className.includes('off') && V.buySpell('ward') === false, 'too dear');
  const cost = V.spellPrice('fire');
  t.ok(V.buySpell('fire') === true && P.spells.has('fire') && P.items.get('gold_001') === 100 - cost && V.open && !d.querySelector('#wgSvc [data-spell="fire"]'), 'learned, and the window stays');
  T.close(true);

  // ---- repair: the NPC's price in whole condition steps; a tool's roll over the fatigue term.
  Object.assign(svc.gmst, { fRepairMult: 3, fRepairAmountMult: 3 });
  svc.speaker = Object.assign({}, svc.speaker, { spells: [] });
  svc.items = { blade: { tag: 'WEAP', name: 'Blade', value: 50, health: 400 }, hammer: { tag: 'REPA', name: 'Hammer', value: 5, uses: 2, quality: 0.5 } };
  await T.talkTo({ key: 'r1', id: 'ra' }, {});
  P.items = new w.Map([['blade', 1], ['hammer', 1], ['gold_001', 500]]); P._cond = new w.Map([['blade', 299]]); P._tools = new w.Map(); P.fight = null; P.fp = 200;
  await V.show('Repair');
  t.ok(J(V.damaged()) === J(['blade']), 'the damaged things: ' + J(V.damaged()));
  t.ok(V.repairPrice('blade') === V.price(3 * 12, true), 'steps of max / value: ' + V.repairPrice('blade'));
  const fix = V.repairPrice('blade');
  t.ok(V.repairBy('blade') === true && V.condOf('blade').now === 400 && P.items.get('gold_001') === 500 - fix && !V.damaged().length, 'repaired in full');
  T.close(true);
  P._cond.set('blade', 100); P.pcSkills[1] = 50; P.attr[0] = 40; P.attr[7] = 40; P.skillUses = {};
  t.ok(await V.openRepair('hammer') === true && d.querySelector('#wgSvc [data-fix="blade"]'), 'the tool\'s window opens');
  // Over the menus: beside `#wgMenus` in the view, and above its z-index (310).
  t.ok(d.getElementById('wgSvc').parentNode === (d.getElementById('vpwrap') || d.body) && +d.getElementById('wgSvc').style.zIndex > 310, 'and stands over the menus');
  const chance = (50 + 4 + 4) / V.pc().fp;
  V.rand = () => (Math.ceil(chance) + 0.5) / 100;
  // Each attempt ends the player's Invisibility (cancelInvis 0x52d200, cs-ghidra/archive/r52_followups.md 4).
  const unseen = []; w.WgMagic = { cancelInvis: (S0, A0, why) => { unseen.push(A0 === P && why); return 0; } };
  t.ok(V.useTool('blade') === false && V.condOf('blade').now === 100 && P._tools.get('hammer') === 1, 'a failed attempt still takes a use');
  t.ok(J(unseen) === '["it repairs"]', 'and ends Invisibility: ' + J(unseen));
  delete w.WgMagic;
  V.rand = () => 0.205;
  t.ok(V.useTool('blade') === true && V.condOf('blade').now === 100 + 30 && !P.items.has('hammer') && !V.open && P.skillUses[1] > 0, 'the roll sets what comes back, and the last use breaks the tool: ' + V.condOf('blade').now);
  // The item script's OnPCRepair: its script starts running with the local set.
  await V._marking;
  S.inst = S.inst || new w.Map(); S.inst.delete('inv:blade');
  S.objScript.set('blade', 'bladescript'); S.parsed.set('bladescript', { locals: [{ name: 'onpcrepair', kind: 'short' }], body: [] });
  await V.markRepaired('blade');
  t.ok(S.inst.get('inv:blade').locals.get('onpcrepair').v === 1, 'OnPCRepair is set');
  S.inst.delete('inv:blade'); S.objScript.delete('blade'); S.parsed.delete('bladescript');
};
