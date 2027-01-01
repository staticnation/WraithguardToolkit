/* Play's item use and pickpocketing (src/95_wg_play_items.js, PLAY_PLAN.md P3): a potion drunk from the pack as the NPCs
   drink one, an ingredient eaten (its first effect), and the pickpocket window:
   what the victim wears is not offered, each stack and the closing roll, one knocked out robbed with no roll, caught is the Pickpocket crime with the victim,
   what is taken is stolen from the victim. Seeded rolls. */
'use strict';
const { page } = require('./harness');

const DATA = () => ({
  items: {
    potion: { t: 'ALCH', id: 'potion', n: 'Potion', w: 1, v: 5, fx: [[75, -1, -1, 0, 0, 5, 1, 1]] },
    root: { t: 'INGR', id: 'root', n: 'Root', w: 0.5, v: 2, ingr: [[75, 3, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]] },
    ash: { t: 'INGR', id: 'ash', n: 'Ash', w: 0.5, v: 2, ingr: [[2, -1, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]] },
    ring: { t: 'CLOT', id: 'ring', n: 'Ring', st: 8, w: 0.1, v: 100 },
    dagger: { t: 'WEAP', id: 'dagger', n: 'Dagger', st: 0, w: 3, v: 10, health: 100, dmg: [1, 2, 1, 2, 1, 2] },
    gold_001: { t: 'MISC', id: 'Gold_001', n: 'Gold', w: 0, v: 1 },
  },
  ench: {}, spells: {}, races: {}, classes: {}, signs: {}, factions: {}, skills: {}, heads: {}, player: {},
  effects: { 75: { school: 5, cost: 1, flags: 0 }, 2: { school: 1, cost: 10, flags: 0x4 } },
  gmst: { fencumbrancestrmult: 5 }, effectNames: [],
});

module.exports = async (t) => {
  const J = JSON.stringify;
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play_items.js'], html: '<div id="vpwrap"></div>',
    engine: (c) => (c === 'play_data' ? JSON.stringify(DATA()) : {}) });
  w.eval(`var VFS={read:async()=>null}; var WgWalk={st:{encumbrance:0}};
    var App={R:{_sneaking:false}};
    var sheet=(skill, attr)=>({skill:new Array(27).fill(skill), attr:new Array(8).fill(attr)});
    var WgScripts={actors:new Map(), placed:[], weapons:new Map(), potionDefs:new Map(), mgefInfo:new Map(), crimes:[],
      actorDefs:new Map([['fargoth', {tag:'NPC_'}], ['rat', {tag:'CREA'}]]), inst:new Map(), disabled:new Set(),
      actorOf(x){ if(x && x.player){ let A=this.actors.get('player'); if(!A){ A={key:'player', attr:new Array(8).fill(50), items:new Map(), equipped:new Set(), pcSkills:new Array(27).fill(50), sheet:sheet(50, 50)}; this.actors.set('player', A); } return A; }
        const k=x && x.key; if(!k) return null; let V=this.actors.get(k); if(!V){ V={key:k, t:{key:k}, tag:(this.actorDefs.get(x.id)||{}).tag, items:new Map(), sheet:sheet(50, 50)}; this.actors.set(k, V); } return V; },
      statsOf(A){ return A.sheet; }, posOf(){ return [0,0,0]; }, cellOf(){ return ''; },
      commitCrime(type, o){ this.crimes.push([type, o.victim && o.victim.key, !!o.known]); return []; }};
    var drunk=[], effects=[], used=[], marks=[], rolls=[];
    var WgCombat={ft(){ return 1; }, r100(){ return rolls.length? rolls.shift() : 50; },
      drink(S, A, k){ drunk.push([k, S.potionDefs.get(k).effects]); const n=(A.items.get(k)||0)-1; if(n>0) A.items.set(k, n); else A.items.delete(k); },
      effects(S, A, D, list, k, src){ effects.push([list, src]); }};
    var WgPlayFight={gmst(n, d){ const v=WgMenus.D.gmst[n.toLowerCase()]; return v==null? d : v; }, used(i, a){ used.push([i, a]); }, markStolen(A, id, m){ marks.push([id, m]); }, everyone(){}};`);
  w.HTMLCanvasElement.prototype.getContext = () => null;
  const M = w.WgMenus, I = w.WgPlayItems, S = w.WgScripts;
  await M.load();
  const A = M.player();

  // ---- a potion: clicked in the pack, drunk as the NPCs drink, its effects in the fight's order
  A.items.set('potion', 2);
  await M.show();
  const tile = d.querySelector('[data-el="MenuInventory_Thing"][data-id="potion"]');
  t.ok(!!tile, 'the potion is in the pack');
  if (tile) tile.click();
  t.ok(A.items.get('potion') === 1 && w.drunk.length === 1 && J(w.drunk[0][1]) === '[[75,-1,0,0,5,1,1,-1]]', 'drunk, one fewer, the record\'s effects as the fight keeps them: ' + J(w.drunk));
  t.ok(S.mgefInfo.get(75) && S.mgefInfo.get(75).base === 1, 'its effect\'s row from the load order\'s MGEF');

  // ---- an ingredient: x = (Alchemy 50 + 0.2 x Intelligence 50 + 0.1 x Luck 50) x 1 = 65
  A.items.set('root', 3);
  w.effects.length = 0; w.used.length = 0;
  t.ok(I.eat('root', 99) === null && A.items.get('root') === 2 && !w.effects.length && !w.used.length, 'a roll over 65: no effect, and used up');
  const fx = I.eat('root', 26);
  // y = 26 / 65 x 0.25 x 65 = 6.5: 6 seconds; magnitude floor(0.05 x 6.5 / (0.1 x 1)) = 3
  t.ok(J(fx) === '[75,-1,0,1,6,3,3,-1]' && A.items.get('root') === 1, 'its first effect on the eater: ' + J(fx));
  t.ok(J(w.effects[0]) === J([[fx], 'ingredient:root']) && J(w.used) === '[[16,1]]', 'as an alchemy source; Alchemy practised');
  A.items.set('ash', 1);
  t.ok(J(I.eat('ash', 26)) === '[2,-1,0,1,1,6,6,-1]', 'an effect with no duration: 1 second, magnitude floor(6.5 / 1)');
  t.ok(!A.items.has('ash') && I.eat('ash', 0) === null, 'none left: nothing to eat');
  A.items.set('bark', 1); M.D.items.bark = { t: 'INGR', id: 'bark', n: 'Bark', w: 1, v: 1, ingr: [[-1, 75, -1, -1], [-1, -1, -1, -1], [-1, -1, -1, -1]] };
  t.ok(I.eat('bark', 0) === null && A.items.get('bark') === 1, 'no first effect: nothing happens');

  // ---- the pickpocket roll: thief and victim (Agility 50, Luck 50, Sneak 50) each 65 before the value
  t.ok(I.caught(S.actorOf({ key: 'v0', id: 'fargoth' }), 0, 65) === false && I.caught(S.actorOf({ key: 'v0', id: 'fargoth' }), 0, 66) === true, 'no value: t = 130 - 65 = 65');
  // value 100: the victim's term + 10 x 0.5 x 100 = 565, t = -435, under Sneak / iPickMinChance = 10
  t.ok(I.caught(S.actorOf({ key: 'v0', id: 'fargoth' }), 100, 10) === false && I.caught(S.actorOf({ key: 'v0', id: 'fargoth' }), 100, 11) === true, 'a dear stack: caught over 10');

  // ---- the window: only while sneaking, only a living NPC
  const o = { id: 'fargoth', refKey: 'f1' };
  const V = S.actorOf({ key: 'f1', id: 'fargoth' });
  V.items = new w.Map([['ring', 1], ['dagger', 1], ['gold_001', 20]]);
  V.equipped = new w.Set(['ring']);
  M.close(); M.undialog();
  t.ok(!I.canPick(o) && M.open_(o) === false, 'not sneaking: someone to talk to');
  w.App.R._sneaking = true;
  t.ok(!I.canPick({ id: 'rat', refKey: 'r1' }), 'a creature has no pockets');
  V.combat = { player: true }; t.ok(!I.canPick(o), 'not one that is fighting'); V.combat = null;

  // ---- sActorInCombat (cs-ghidra/archive/r73_reading_list.md): one fighting, or one whose fight score to the player (77_wg_ai.js
  // `fightFor`, 0x530a20) is not 0, is neither robbed nor spoken to; the line is the game's
  const said = []; const say0 = M.say; M.say = (x) => said.push(x);
  M.D.gmst.sactorincombat = 'This character is in combat.';
  w.eval(`var aiAsked=[]; var WgAI={score:0, fightFor(S, A, B, T, d){ aiAsked.push([A.key, !!T.player, d]); return this.score; }};`);
  w.WgAI.score = 120;
  t.ok(!I.canPick(o) && M.open_(o) === true && said[0] === 'This character is in combat.' && !M._cont, 'sneaking, one that would attack on sight: sActorInCombat, no pockets: ' + J(said));
  t.ok(w.aiAsked.length && w.aiAsked[0][0] === 'f1' && w.aiAsked[0][1] === true, 'asked of its fight score to the player: ' + J(w.aiAsked));
  w.App.R._sneaking = false; said.length = 0;
  t.ok(M.open_(o) === true && said[0] === 'This character is in combat.', 'not sneaking: the same refusal, it is not spoken to');
  w.WgAI.score = 0; said.length = 0;
  t.ok(M.open_(o) === false && !said.length, 'a calm one: someone to talk to');
  V.combat = { key: 'guard1' };
  t.ok(M.open_(o) === true && said[0] === 'This character is in combat.', 'one fighting someone else: refused all the same');
  V.combat = null; said.length = 0;
  // r95 1, r90 3: a living creature in a fight is in combat with no score asked, knocked out or not; a calm one is not; the
  // menu's score takes no flee veto and no sneak or sight test.
  const rat = S.actorOf({ key: 'r1', id: 'rat' }); w.aiAsked.length = 0; w.WgAI.score = 120;
  t.ok(!I.inCombat(rat) && !w.aiAsked.length, 'a calm creature: no score asked, not in combat');
  rat.combat = { key: 'guard1' }; rat.out = true;
  t.ok(I.inCombat(rat), 'a creature in a fight, knocked out too: in combat');
  rat.combat = null; rat.out = false; w.WgAI.score = 0;
  w.eval(`WgAI.fightFor=function(S, A, B, T, d, l, o){ aiAsked.push([A.key, !!(o && o.asked)]); return 0; }`); w.aiAsked.length = 0; I.wouldAttack(V);
  t.ok(w.aiAsked.length === 1 && w.aiAsked[0][1] === true, 'the menu asks the score without the flee veto: ' + J(w.aiAsked));
  M.say = say0; w.WgAI = undefined; w.App.R._sneaking = true;
  t.ok(M.open_(o) === true, 'sneaking: the Activate is taken');
  await new Promise(r => setTimeout(r, 0));
  t.ok(M._cont && M._cont.pick && d.querySelector('[data-el="MenuContents"]'), 'the Contents window, as a pickpocket');
  t.ok(!!d.querySelector('[data-el="MenuContents_takeallbutton"]'), 'Take All is there');
  t.ok(M.move('potion', 1, false) === false && A.items.get('potion') === 1, 'nothing goes into its pockets');
  t.ok(!d.querySelector('[data-el="MenuContents_Thing"][data-id="ring"][data-take="1"]') && d.querySelector('[data-el="MenuContents_Thing"][data-id="dagger"][data-take="1"]'), 'what the victim wears is not offered');
  w.rolls.push(0);
  d.querySelector('[data-el="MenuContents_Thing"][data-id="dagger"][data-take="1"]').click();
  t.ok(A.items.get('dagger') === 1 && !V.items.has('dagger') && J(w.marks) === '[["dagger","n:fargoth"]]' && J(w.used.slice(-1)) === '[[19,1]]', 'taken unseen: stolen from the victim, Sneak practised');
  w.rolls.push(99, 0);   // caught, then the closing roll
  d.querySelector('[data-el="MenuContents_Thing"][data-id="gold_001"][data-take="1"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true, shiftKey: true }));   // all of it, not asked
  t.ok(V.items.get('gold_001') === 20 && !M._cont && !d.querySelector('[data-el="MenuContents"]'), 'caught: nothing taken, the window shut');
  t.ok(J(S.crimes) === '[["Pickpocket","f1",true]]', 'the Pickpocket crime, the victim its witness: ' + J(S.crimes));

  // ---- closing: one more roll
  S.crimes.length = 0;
  await I.pickpocket(o);
  w.rolls.push(0); M.closeContainer();
  t.ok(!S.crimes.length && !M._cont, 'closed unseen');
  await I.pickpocket(o);
  w.rolls.push(99); M.closeContainer();
  t.ok(J(S.crimes) === '[["Pickpocket","f1",true]]', 'caught as the window closes');

  // ---- caught at a stack and again as the window shuts: two crimes
  S.crimes.length = 0;
  await I.pickpocket(o);
  w.rolls.push(99, 99); M.move('gold_001', 1, true);
  t.ok(S.crimes.length === 2 && !M._cont, 'the closing roll is its own crime');

  // ---- Take All goes on after it is caught; two of the clothing worn: one is offered
  V.items = new w.Map([['ring', 2], ['dagger', 1]]); S.crimes.length = 0;
  await I.pickpocket(o);
  t.ok(d.querySelector('[data-el="MenuContents_Thing"][data-id="ring"][data-take="1"]'), 'the second ring is offered');
  w.rolls.push(99, 0, 0);
  d.querySelector('[data-el="MenuContents_takeallbutton"]').click();
  t.ok(V.items.get('ring') === 2 && !V.items.has('dagger') && S.crimes.length === 1 && !M._cont, 'caught at the ring, the dagger taken: ' + J(S.crimes));

  // ---- knocked out: no sneaking needed, no roll and no practice, a theft as it closes, and the closing roll
  w.App.R._sneaking = false; V.out = true; V.combat = { key: 'x' }; w.used.length = 0; S.crimes.length = 0;
  t.ok(!!I.canPick(o), 'one knocked out by another');
  V.enemies = [{ player: true }]; t.ok(!I.canPick(o), 'not the player\'s own enemy'); V.enemies = [];
  V.items.set('dagger', 1);
  await I.pickpocket(o);
  t.ok(M.move('dagger', 1, true) === true && !w.used.length, 'taken with no roll');
  w.rolls.push(0); M.closeContainer();
  t.ok(J(S.crimes.map(c => c[0])) === '["Theft"]', 'a theft as it closes: ' + J(S.crimes));
};
