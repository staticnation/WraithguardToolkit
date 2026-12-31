/* Play's player in a fight (src/95_wg_play_fight.js; PLAY_PLAN.md P3): the player's blow gives the numbers an NPC's gives
   with the sheets swapped, the critical strike on one unaware, the difficulty, the target under the view, draw, the
   swing from press to release, a shot, and death. Seeded rolls. */
'use strict';
const { page } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const ref = (id, key, pos) => ({ id, key, pos, rot: [0, 0, Math.PI], scale: 1 });
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [ref('duelist_a', 'a1', [0, -500, 0]), ref('duelist_b', 'b1', [0, 100, 0])] }];
  const look = [0, 1, 0];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { _v: {}, getItem(k) { return this._v[k] || null; }, setItem(k, v) { this._v[k] = String(v); } }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R: { _uvSecs: 5, groundZ: () => 0, cam: { tx: 0, ty: 0, tz: 116, dist: 0, el: 0, az: 0 }, pickables: [], cameraLook: () => look.slice() } },
    WgSound: { place: { on: false } },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
    WgPlay: { on: true, session: { form: {} }, say() {}, FIDELITY: [], stealth(base) { return ctx.WgPlayFight.stealthTerms(ctx.WgScripts.actors.get('player'), Object.assign({}, base, { sneaking: false })); } },
  };
  vm.createContext(ctx);
  vm.runInContext(['38_wg_cellkey.js', '73_wg_scripts.js', '77_wg_ai.js', '92_wg_combat.js', '95_wg_play_fight.js'].map(src).join('\n'), ctx);
  // The copies' rules alone (a tool's use comes off its copy, 95_wg_play_menus.js `WgCopies`), without the menus themselves;
  // taken away again so that the rest runs as before.
  const copies = () => { const m = src('95_wg_play_menus.js'), a = m.indexOf('var WgCopies=') + 'var WgCopies='.length, b = m.lastIndexOf('};', m.indexOf('var WgMenus='));
    ctx.WgCopies = vm.runInContext('(' + m.slice(a, b + 1) + ')', ctx); };
  const S = ctx.WgScripts, C = ctx.WgCombat, F = ctx.WgPlayFight;
  S.say = () => {}; S.drawState = () => {}; S.los = () => true;
  let died = 0; F.died = () => { died++; };
  let rolls = []; C.rng = () => (rolls.length ? rolls.shift() : 0.5);
  t.ok(ctx.WgPlay.FIDELITY.length === 4, 'the fight adds its lines to the Fidelity card');

  const skills = (o) => { const s = new Array(27).fill(30); for (const [k, v] of Object.entries(o)) s[+k] = v; return s; };
  const attrs = (str, agi, end, luck) => [str, 40, 40, agi, 50, end, 40, luck];
  const got = S.readScene({
    actors: [['duelist_a', 'NPC_', 1], ['duelist_b', 'NPC_', 1]],
    actor_stats: [[0, 100], [0, 50], [0, 200], [1, 100], [1, 50], [1, 200]],
    actor_fight: [[0, 0, 0, 0, ...attrs(60, 50, 50, 40), 0, 0, 0, 0, 0, 0], [1, 0, 0, 0, ...attrs(40, 60, 50, 40), 0, 0, 0, 0, 0, 0]],
    actor_skills: [[0, ...skills({ 5: 60 })], [1, ...skills({ 5: 55 })]],
    actor_gear: [[0, 'iron longsword', 0, 0], [1, '', 0, 0]],
    weapons: [['iron longsword', 1, 2, 12, 3, 10, 1, 8, 1.35, 1, 20, 400]],
  });
  for (const [id, d] of Object.entries(got.actors)) S.actorDefs.set(id, d);
  for (const [id, w] of Object.entries(got.weapons)) S.weapons.set(id, w);
  const A = S.actorOf({ key: 'a1', id: 'duelist_a', ref: cells[0].refs[0] }, true);
  const B = S.actorOf({ key: 'b1', id: 'duelist_b', ref: cells[0].refs[1] }, true);

  // The player with duelist_a's numbers.
  const P = S.actorOf({ player: true }, true);
  P.attr = attrs(60, 50, 50, 40); P.max = [100, 50, 200]; P.hp = 100; P.fp = 200;
  F.spawned(P, { skills: { athletics: 30, sneak: 30, acrobatics: 30 } });
  S.famSet({ kind: 'skill', op: 'set', i: 19 }, { player: true }, 77); F.sheet(S, P);
  t.ok(P.pcSkills[19] === 77 && S.statsOf(P).skill === P.pcSkills, 'a script\'s SetSneak before the first frame is the sheet\'s: ' + P.pcSkills[19]);
  P.pcSkills[19] = 30;
  P.pcSkills[5] = 60;
  P.items = new Map([['iron longsword', 1]]); P.equipped = new Set(['iron longsword']);
  F.sheet(S, P); F.gear(S, P);
  t.ok(P.fight.gear.weapon === 'iron longsword' && C.skill(P) === 60 && C.attr(P, 0) === 60 && C.strengthNow(P) === 60, 'the player\'s sheet, skills and weapon');

  // ---- level-up and gains read the base, not the fortified value (REVIEW.md 19).
  { const was=P._enchDid, str=P.attr[0];
    P._enchDid=[['attr', 0, 30]]; P.attr[0]=105;
    t.ok(F.baseAttr(P, 0)===75 && F.bonus(P, 0)>=1, 'a fortified 105 is a base 75, still to be raised');
    P._enchDid=was; P.attr[0]=str; }

  // ---- a crossbow takes no arrows (REVIEW.md 23).
  { const eq=P.equipped, was=S.weapons.get('iron arrow'); S.weapons.set('xbow', {kind:10}); S.weapons.set('iron arrow', {kind:12});
    P.equipped=new Set(['xbow', 'iron arrow']); P._gearSig=null; F.gear(S, P); t.ok(P.fight.gear.weapon==='xbow' && P.fight.gear.ammo==='', 'no bolts, no ammunition');
    S.weapons.delete('xbow'); if(was) S.weapons.set('iron arrow', was); else S.weapons.delete('iron arrow'); P.equipped=eq; P._gearSig=null; F.gear(S, P); }

  // ---- the menus' armor number is the fight's (REVIEW.md 13): worn condition counted.
  { const a = F.armorNow(S, P, []); t.ok(a && a.ar === C.armorRating(P), 'one rating: ' + (a && a.ar)); }
  t.ok(F.pieceRating(10, -1, 90, 30) === 10 && F.pieceRating(10, 21, 60, 30) === 20, 'a weightless piece is not scaled');

  // ---- a broken weapon is taken off and stays at 0 (REVIEW.md 4).
  P.fight.gear.cond = 1; C.wear(S, P, 5); P._gearSig = null; F.gear(S, P);
  t.ok(P._cond.get('iron longsword') === 0 && !P.equipped.has('iron longsword') && P.fight.gear.weapon === '', 'broken: off, and not back whole at the next rebuild');
  P._cond.delete('iron longsword'); P.equipped.add('iron longsword'); P._gearSig = null; F.gear(S, P);

  // ---- one damage function: player against B is A against B, and B against the player is B against A.
  const sw = () => ({ lo: 2, hi: 12, type: 'chop', s: 0.7 });
  const J = JSON.stringify;
  t.ok(J(C.damage(P, B, sw(), 0.7)) === J(C.damage(A, B, sw(), 0.7)) && C.hitChance(P, B) === C.hitChance(A, B) && C.hitChance(B, P) === C.hitChance(B, A), 'the same numbers as an NPC with the same stats');
  t.ok(J(C.damage(B, P, sw(), 1)) === J(C.damage(B, A, sw(), 1)) && C.swingCost(P) === C.swingCost(A), 'and taking a blow');
  t.ok(F.scaled(A, B, 10) === 10 && F.scaled(P, B, 10) === 10, 'no difficulty between NPCs, none at 0');

  // ---- the swing's stretches in the clip: where it comes down from, and the follow-through of its strength (0x5415f0).
  {
    const T = { keyed: true, start: 0, minAttack: 1, max: 3, minHit: 5, hit: 6, stop: 9 };
    t.ok(C.letGo(T, 3) === 3 && C.letGo(T, 9) === 3 && C.letGo(T, 2) === 4 && C.letGo(T, 0) === 5, 'full wound from Max Attack, sooner nearer Min Hit');
    const at = { 'large follow start': 6.1, 'large follow stop': 7, 'small follow start': 8, 'small follow stop': 8.5 };
    t.ok(C.follow({ ...T }, 0.2, n => at[n]).stop === 6.5 && Math.abs(C.follow({ ...T }, 0.7, n => at[n]).stop - 6.9) < 1e-9 && C.follow({ ...T }, 0.5, n => at[n]).stop === 9, 'its own stretch only');
  }

  // ---- elemental shields: every hit burns the attacker, less its resistance and what it saves (r60 5).
  {
    const was = { hurt: S.hurt, noise: C.noise, scaled: C.scaled }, hit = [];
    S.hurt = (D, n, by) => hit.push([D.key === 'player' ? 'player' : D.id, n, by]); C.noise = () => {};
    const mk = (id) => ({ id, fp: 50, max: [1, 1, 100], fight: { skills: new Array(27).fill(0), sheet: { attrs: new Array(8).fill(0) } } });
    const X = mk('x'), Y = mk('y');
    C.effects(S, null, Y, [[4, -1, 0, 0, 10, 50, 50, -1]], 'flame shield');
    t.ok(C.resist(Y, 3) === 50, 'a Fire Shield resists fire: ' + C.resist(Y, 3));
    rolls = [1]; C.shieldBurn(S, X, Y);
    X.fight.skills[10] = 80; rolls = [0]; C.shieldBurn(S, X, Y);          // half its fatigue x 1.25 x 80 = 50 saved
    X.fight.resist = { 3: 100 }; rolls = [1]; C.shieldBurn(S, X, Y);      // immune
    Y.fight.shields = [[6, 100, true], [5, 100, false]]; X.fight.resist = null; Y.dots = []; rolls = [1, 1]; C.shieldBurn(S, X, Y);   // the worn one is off
    t.ok(J(hit) === J([['x', 5, null], ['x', 2.5, null], ['x', 10, null]]), 'the burns: ' + J(hit));
    Object.assign(S, { hurt: was.hurt }); C.noise = was.noise;
  }

  // ---- a fist's fatigue damage asks for the Hit voice too (r52 4).
  {
    const was = { damage: C.damage, hurt: S.hurt }, hurt = [], D2 = { id: 'd2', fp: 100, hp: 50 };
    C.damage = () => ({ fatigue: 5, health: 0, raw: 0, absorbed: 0 }); S.hurt = () => {};
    ctx.WgTalk = { onHurt: (D, died) => hurt.push([D.id, died]) };
    C.resolve(S, A, D2, { lands: true, fist: true, type: 'chop', s: 1 });
    t.ok(D2.fp === 95 && J(hurt) === '[["d2",false]]', 'fatigue damage says Hit: ' + J([D2.fp, hurt]));
    delete ctx.WgTalk; C.damage = was.damage; S.hurt = was.hurt; A.fp = 200;
  }

  // ---- a sentence's points toward the level (0x56a620): 1 a point for a major or minor skill, none for a misc one.
  {
    const was = F.skillType, J2 = { levelProgress: 2 };
    F.skillType = (A, i) => ({ type: i === 18 ? 'major' : 'misc', attr: i === 18 ? 1 : 6 });
    F.jailGains(J2, [18, 19, 18]);
    t.ok(J2.levelProgress === 4 && J(J2.attrCount) === '[0,2,0,0,0,0,0,0]', 'jail gains: ' + J([J2.levelProgress, J2.attrCount]));
    F.skillType = was;
  }

  // ---- the difficulty (0x557cf0): fDifficultyMult 5.
  F.setDifficulty(100);
  t.ok(F.scaled(B, P, 10) === 60 && Math.abs(F.scaled(P, B, 10) - 8) < 1e-9 && F.scaled(A, B, 10) === 10, 'hardest: taken x6, dealt x0.8');
  F.setDifficulty(-100);
  t.ok(Math.abs(F.scaled(B, P, 10) - 8) < 1e-9 && F.scaled(P, B, 10) === 60, 'easiest: taken x0.8, dealt x6');
  F.setDifficulty(500); t.ok(F.difficulty() === 100, 'the slider\'s range');
  F.setDifficulty(0);

  // ---- the critical strike: x4 before armor, and only the player's.
  const crit = C.damage(P, B, Object.assign(sw(), { crit: true }), 0.7);
  t.ok(Math.abs(crit.raw - 4 * C.damage(P, B, sw(), 0.7).raw) < 1e-9, 'fCombatCriticalStrikeMult 4');

  // ---- paralysis (cs-ghidra/archive/r52_misc.md 1b): no double damage, and a fist goes to health.
  B._ss = []; B._ss[22] = 1;
  t.ok(C.damage(P, B, sw(), 0.7).raw === C.damage(P, A, sw(), 0.7).raw, 'a paralyzed target takes a blade\'s own damage');
  const punch = C.damage(P, B, { lo: 10, hi: 10, fist: true }, 1);
  t.ok(punch.fatigue === 0 && punch.health > 0 && Math.abs(punch.health - punch.raw * 0.1) < 1e-9, 'and a fist on its health: ' + J(punch));
  delete B._ss;

  // ---- the target under the view: B ahead at 100, A behind at 500.
  t.ok(F.aimed(S, P, C.reach(P)) === B, 'the one ahead');
  look[0] = 0; look[1] = -1;
  t.ok(F.aimed(S, P, C.reach(P)) === null, 'behind: out of reach the other way');
  look[1] = 0; look[0] = 1;
  t.ok(F.aimed(S, P, C.reach(P)) === null, '90 degrees off: past fCombatAngleXY 60');
  t.ok(F.aimed(S, P, C.reach(P), true) === B, 'a blow or Touch takes the whole front half');
  look[0] = 0; look[1] = 0; look[2] = 1; t.ok(F.aimed(S, P, C.reach(P)) === null, 'looking straight up');
  look[1] = 1; look[2] = 0;

  // ---- unaware: no alert, not noticing (the player sneaks behind it: B faces away, +y).
  S.moved.set('b1', { pos: [0, 100, 0], rot: [0, 0, 0] });
  ctx.App.R.walk = true; ctx.App.R._sneaking = true; P.pcSkills[19] = 100;
  rolls = [0.0]; t.ok(F.unaware(S, B) === true, 'sneaking behind, a low roll: unnoticed');
  ctx.App.R._sneaking = false;
  rolls = [0.99]; t.ok(F.unaware(S, B) === false, 'walking up: noticed');
  S.los = () => false; t.ok(F.unaware(S, B) === true, 'no line of sight: unnoticed'); S.los = () => true;
  S.alertSet(B.t, 0); t.ok(F.unaware(S, B) === false, 'alerted'); if (S._alert) S._alert.clear();

  // ---- draw, then press and release: the direction from the movement, the strength from the time held.
  t.ok(F.press() === false, 'nothing drawn: Use is left to the Preview');
  F.toggle(); for (let i = 0; i < 6; i++) F.frame(S, P, 0.1);
  t.ok(P._cb.drawn === true && !P._cb.draw, 'drawn after the draw');
  F.held.add('forward'); t.ok(F.press() === true && P._cb.swing.type === 'thrust' && P._cb.swing.hi === 8, 'forward: thrust'); P._cb.swing = null; F.held.clear();
  F.held.add('left'); F.press(); t.ok(P._cb.swing.type === 'slash', 'a side: slash'); P._cb.swing = null; F.held.clear();
  // Always Use Best Attack (the registry's Use Best Attack): the kind with the most damage, least and most together, whatever is held.
  F.setBestAttack(true);
  F.held.add('left'); t.ok(F.attackType({ attack: [1, 5, 2, 4, 3, 9] }) === 'thrust' && F.attackType({ attack: [1, 9, 5, 6, 1, 1] }) === 'slash' && F.attackType({ attack: [1, 7, 1, 7, 1, 7] }) === 'slash', 'best attack: the strongest kind, held or not'); F.held.clear();
  { const seen = new Set(), r = Math.random; for (const x of [0, 0.5, 0.9]) { Math.random = () => x; seen.add(F.attackType(null)); } Math.random = r; t.ok([...seen].join() === 'slash,chop,thrust', 'and bare hands any of the three: ' + [...seen]); }
  F.setBestAttack(false);
  F.held.add('forward'); F.held.add('left'); t.ok(F.attackType(null) === 'chop', 'forward and a side together: chop'); F.held.clear();
  F.press(); t.ok(P._cb.swing.type === 'chop', 'else chop');
  const hp0 = B.hp, fp0 = P.fp;
  P._cb.swing.t = 0.175;   // half the wind-up
  rolls = [0.0, 0.99, 0.99]; F.release();
  t.ok(Math.abs(P._cb.swing.s - 0.175 * P._cb.swing.rate / 0.35) < 1e-9 && P._cb.swing.lands === true && P._cb.swing.target === B, 'the strength, the hit, the target: ' + P._cb.swing.s);
  const s = P._cb.swing.s;
  for (let i = 0; i < 12; i++) F.swingStep(S, P, 0.1), P._cb.swing || (i = 99);
  const want = C.damage(P, B, { lo: 2, hi: 12, type: 'chop' }, s);
  t.ok(Math.abs((hp0 - B.hp) - Math.round(want.health * 10) / 10) < 1e-9, 'B took the blow: ' + [hp0 - B.hp, want.health]);
  t.ok(P.fp < fp0 && !P._cb.swing, 'the swing cost fatigue and ended');

  // ---- the first-person animation's text keys time the swing, its Sound: keys and the swish are heard.
  {
    const heard = [], wasSound = S.sound, wasKnown = S.groupsKnown, B0 = B.hp;
    const keys = new Map([['chop start', 0], ['chop min attack', 0.2], ['chop max attack', 0.6], ['chop min hit', 0.8], ['chop hit', 0.9], ['chop small follow stop', 1.1], ['chop large follow stop', 1.4]]);
    ctx.WgAnimPool = { libs: new Map(), ready: new Map(), load() {}, keys: (m, g) => (m === 'xbase_anim.1st.nif' && g === 'WeaponOneHand' ? keys : null) };
    S.groupsKnown = () => [['WeaponOneHand', 0, 1.4, 0, [[0.1, 'sound', 'draw back', 1, 1], [0.7, 'sound', 'skipped', 1, 1], [0.85, 'sound', 'through', 0.5, 1], [0.3, 'gen', 0]]]];
    S.sound = (id, vol, at, pitch) => heard.push([id, at ? at.key : 'player', Math.round(pitch * 100) / 100]);
    rolls = [0.99];
    F.press(); const sw1 = P._cb.swing;
    t.ok(sw1.T.keyed && sw1.T.max === 0.6 && sw1.T.hit === 0.9, 'the times are the keys\': ' + J(sw1.T));
    F.swingStep(S, P, 0.3 / sw1.rate); F.swingStep(S, P, 0.01);
    F.release();
    for (let i = 0; i < 20 && P._cb.swing; i++) F.swingStep(S, P, 0.05 / sw1.rate);
    const ids = heard.map(h => h[0]);
    t.ok(ids[0] === 'draw back' && ids[1] === 'Weapon Swish' && ids[2] === 'through' && !ids.includes('skipped') && ids.filter(x => x === 'through').length === 1, 'heard: ' + J(heard));
    t.ok(heard[1][1] === 'player' && Math.abs(heard[1][2] - (0.75 + 0.4 * sw1.s)) < 0.01, 'the swish pitched by the swing: ' + J(heard[1]));
    heard.length = 0; F.toggle(); F.frame(S, P, 1);
    F.toggle();
    for (let i = 0; i < 12; i++) F.frame(S, P, 0.1);
    t.ok(heard.map(h => h[0]).filter(x => x.startsWith('Item')).join() === 'Item Weapon Longblade Down,Item Weapon Longblade Up', 'put away and drawn: ' + J(heard));
    delete ctx.WgAnimPool; S.sound = wasSound; S.groupsKnown = wasKnown; B.hp = B0; P.fp = 200;
  }
  t.ok(S.alertOf(B.t) != null, 'the assault alerts it');

  // A swing at nothing costs fatigue too.
  look[1] = -1; const fp1 = P.fp; F.press(); F.release(); for (let i = 0; i < 12 && P._cb.swing; i++) F.swingStep(S, P, 0.1);
  t.ok(P.fp < fp1, 'a swing in the air'); look[1] = 1;

  // ---- what the player carries: the armor rated by its own skill (rating x skill / 30), bare slots by Unarmored.
  F.take(S, P, { item_rules: [[30, 0.0065]], item_defs: [['iron cuirass', 30, 1, 3, 10, 400], ['short bow', 8, -1, -1, 0, 0]], weapons: [['short bow', 9, 1, 10, 1, 10, 1, 10, 1, 1, 8, 200], ['iron arrow', 12, 1, 3, 1, 3, 1, 3, 1, 1, 0.1, 0]] });
  P.pcSkills[3] = 60; P.items.set('iron cuirass', 1); P.items.set('short bow', 1); P.items.set('iron arrow', 2);
  P.equipped = new Set(['iron cuirass', 'short bow', 'iron arrow']); F.gear(S, P);
  const bare = 30 * 30 * 0.0065;
  t.ok(Math.abs(P.fight.gear.ar - (0.3 * 20 + 0.7 * bare)) < 1e-9 && P.fight.armor.length === 1 && P.fight.gear.weapon === 'short bow' && P.fight.gear.ammo === 'iron arrow' && P.fight.gear.ammoCount === 2,
    'armor rating, bow and arrows: ' + J(P.fight.gear));
  P._cb.drawn = true;
  F.press(); t.ok(P._cb.swing.type === 'shoot', 'a bow shoots'); P._cb.swing.t = 1; F.release();
  for (let i = 0; i < 12 && P._cb.swing; i++) F.swingStep(S, P, 0.1);
  t.ok(C.arrows.length === 1 && C.arrows[0].shooter === P && C.arrows[0].v[1] > 0 && P.items.get('iron arrow') === 1, 'an arrow flies where the view looks, one fewer carried');
  C.arrows.length = 0;

  // ---- magic: learned from the program's tables, readied, picked, cast on self and along the view.
  F.take(S, P, {
    spells: [['mend', 0, 10, 0], ['spark', 0, 8, 0], ['gift', 5, 0, 0]],
    spell_all: [['mend', 75, -1, 0, 0, 0, 20, 20, -1], ['spark', 15, -1, 2, 0, 0, 7, 7, -1], ['gift', 75, -1, 0, 0, 0, 1, 1, -1]],
    mgef_info: [[75, 5, 0, 5, 1], [15, 2, 0x10, 7, 1]],
  });
  ctx.WgPlay.session.form.spells = 'Mend, spark, gift, no such';
  t.ok(J(F.spells(S, P)) === J(['mend', 'spark', 'gift']), 'the spells it has and the load order knows: ' + J(F.spells(S, P)));
  P.fp = 200; P.mp = 50; P.hp = 40; P.pcSkills[15] = 100; P.pcSkills[10] = 100;
  t.ok(F.toggleMagic() && P._cb.magic && !P._cb.drawn && P._cb.spell === 'mend', 'Ready Magic puts the weapon away');
  const finish = () => { for (let i = 0; i < 12 && P._cb.cast; i++) F.castStep(S, P, 0.1); };
  rolls = [0.0];
  t.ok(F.press() && P.mp === 40 && P._cb.cast, 'Use casts: the magicka paid');
  finish();
  t.ok(P.hp === 60 && !P._cb.cast, 'the heal lands on itself: ' + P.hp);
  P.mp = 3; F.press(); t.ok(P.mp === 3 && !P._cb.cast, 'not enough magicka: nothing paid');
  P.mp = 50; P.hp = 40; rolls = [0.999]; P.pcSkills[15] = 5; F.press(); finish();
  t.ok(P.mp === 40 && P.hp === 40, 'a failed cast costs its magicka and does nothing');
  P.pcSkills[15] = 100;
  t.ok(F.pick(2) && P._cb.spell === 'gift', 'the third spell');
  rolls = [0.5]; F.press(); finish();
  t.ok(P.mp === 40 && P.hp === 41, 'a power costs no magicka');
  F.press(); t.ok(!P._cb.cast, 'and is spent');
  S.state.day += 1; F.press(); t.ok(!P._cb.cast, 'still at 24 hours'); S.state.day += 1; rolls = [0.5]; F.press();
  t.ok(P._cb.cast, 'back past 24 game hours'); finish(); P.hp = 41;
  F.pick(1);
  let bolt = null; S.launchBolt = (caster, named, k) => { bolt = { named, k }; };
  S.spellBolts.set('spark', { effect: 15, speed: 1000, rgb: [1, 1, 1], model: '' });
  rolls = [0.0]; F.press(); finish();
  t.ok(bolt && bolt.k === 'spark' && bolt.named.base.pos[1] > 1000, 'a Target spell\'s bolt flies where the view looks');
  t.ok(F.toggleMagic() && !P._cb.magic, 'and put away');
  t.ok(F.selectSpell(P, { kind: 'spell', id: 'mend' }) && P._cb.spell === 'mend' && !F.selectSpell(P, { kind: 'item', id: 'ring' }), 'the magic window\'s choice');
  ctx.WgMenus = { holds: () => true };
  t.ok(F.toggleMagic() === false && F.press() === false, 'nothing is done behind a menu');
  delete ctx.WgMenus;

  // ---- what a script turns off, each on its own, with the reason in the Log (0x568910; REVIEW 12).
  const lines = [], off = new Set(); ctx.WgLog = { add: m => lines.push(m) };
  ctx.WgChargen = { off, blocked: x => off.has(x) };
  P._cb.draw = null; P._cb.away = 0; P._cb.magic = false; P._cb.cast = null; P._cb.swing = null; P._cb.drawn = false;
  off.add('fighting');
  t.ok(F.toggle() === false && /DisablePlayerFighting/.test(lines.pop()), 'fighting off: no weapon, and the Log says why');
  t.ok(F.toggleMagic() && P._cb.magic, 'fighting off leaves magic');
  P.mp = 50; rolls = [0.5]; t.ok(F.press() && P._cb.cast, 'and casting'); finish();
  off.clear(); off.add('magic');
  P._cb.cast = null; t.ok(F.press() === false && !P._cb.cast, 'magic off: no cast');
  P._cb.magic = false; t.ok(F.toggleMagic() === false && /DisablePlayerMagic/.test(lines.pop()), 'magic off: none readied, and why');
  t.ok(F.free(P, 'fighting'), 'magic off leaves the weapon');
  off.clear(); S.controlsOff = true;
  t.ok(F.toggle() === false && F.toggleMagic() === false && lines.every(l => /DisablePlayerControls/.test(l)) && lines.length === 2, 'controls off: neither');
  S.controlsOff = false; lines.length = 0;
  delete ctx.WgChargen;

  // ---- an error in one part of the player's frame stops neither its tick nor the draw.
  const gear = F.gear; F.gear = () => { throw new Error('broken gear'); };
  P.fp = 100; P._cb.draw = { g: '', t: 0, start: 0, attach: 0.3, stop: 0.5, keyed: false, attached: true }; P._cb.drawn = false;
  F.frame(S, P, 1); F.frame(S, P, 0.1);
  t.ok(P.fp > 100 && P._cb.drawn, 'fatigue comes back and the weapon is out: ' + P.fp);
  t.ok(lines.length === 1 && /broken gear/.test(lines[0]), 'the error is logged once');
  F.gear = gear; P._cb.drawn = false; P.fp = 200; delete ctx.WgLog;

  // ---- whose a thing is, and a plugin's lock (0x52c010, 0x4de380).
  P.factions = new Map([['guild', 1]]);
  t.ok(F.owned(P, { owner: 'fargoth' }) === 'npc' && F.owned(P, { owner: 'player' }) === '' && F.owned(P, {}) === '', 'another\'s, and the player\'s own');
  t.ok(F.owned(P, { faction: 'Guild', rank: 2 }) === 'faction' && F.owned(P, { faction: 'guild', rank: 1 }) === '' && F.owned(P, { faction: 'other' }) === 'faction', 'a faction\'s: joined and of the rank');
  S.state.globals.set('rented', { v: 1, kind: 's' });
  t.ok(F.owned(P, { owner: 'fargoth', ownerGlobal: 'rented' }) === '', 'the owner\'s global set: free to take');
  const lk = (lock) => Object.assign({ level: 0, locked: false, key: '', trap: '' }, lock);
  const lockOf = o => S.lockState(F.lockRef(o));
  // ---- the door's order: rattles while locked; the key unlocks and disarms; else the trap fires.
  const sounds = []; S.sound = id => { sounds.push(id); };
  const door = { id: 'a door', refKey: 'd1', door: {}, lock: lk({ level: 30, locked: true, key: 'Door Key', trap: 'spark' }) };
  t.ok(F.blocked(S, P, door, 'd1') === true && sounds.pop() === 'LockedDoor', 'locked, no key');
  P.items.set('door key', 1);
  t.ok(F.blocked(S, P, door, 'd1') === false && !lockOf(door).locked && lockOf(door).level === 30 && sounds.pop() === 'Disarm Trap' && !F.trapOf(door), 'the key unlocks and the trap goes');
  F._noTrap.clear(); P.items.delete('door key');
  t.ok(F.blocked(S, P, door, 'd1') === true && sounds.pop() === 'Open Lock Fail' && !F.trapOf(door), 'an unlocked, trapped door fires and stays shut');

  // ---- lockpick and probe (0x4eb160), a use off each; another's: trespass.
  const crimes = []; S.commitCrime = type => { crimes.push(type); return []; };
  ctx.WgMenus = { holds: () => false, D: { gmst: {} }, rec: (tb, id) => ({ pick: { t: 'LOCK', quality: 1, health: 2 }, probe: { t: 'PROB', quality: 1, health: 5 } })[id], item(id) { return this.rec('items', id) || {}; } };
  copies();
  P.pcSkills[18] = 80; P.attr[3] = 50; P.attr[7] = 40; P.fp = 200;
  P.items.set('pick', 1); P.equipped.add('pick');
  F._ref.set('c1', { owner: 'fargoth' });
  const chest = { id: 'chest', refKey: 'c1', lock: lk({ level: 5, locked: true }) };
  rolls = [0.99];
  await F.useTool(chest);
  t.ok(lockOf(chest).level === 5 && lockOf(chest).locked && J(crimes) === '["Trespass"]', 'a failed pick on another\'s is trespass');
  rolls = [0.0];
  await F.useTool(chest);
  t.ok(!lockOf(chest).locked && !P.items.has('pick') && !F.tool(P), 'picked, and the pick is used up');
  // Two in the stack (duet_plans/REVIEW.md 27): the last use breaks one, and the next is in hand with all its uses.
  P.items.set('pick', 2); P.equipped.add('pick'); P._tools = null;
  const chest2 = { id: 'chest', refKey: 'c3', lock: lk({ level: 5, locked: true }) }; rolls = [0.99, 0.99];
  await F.useTool(chest2); await F.useTool(chest2);
  t.ok(P.items.get('pick') === 1 && P.equipped.has('pick') && !(P._tools && P._tools.has('pick')) && F.tool(P), 'one of two broke: the other is equipped, as new');
  P.items.delete('pick'); P.equipped.delete('pick');
  P.items.set('pick', 1); P.equipped.add('pick'); P._tools = null;
  t.ok(await F.useTool(chest) === false && P.items.get('pick') === 1 && crimes.length === 2, 'an open lock takes no pick, and no crime');
  P.items.delete('pick'); P.equipped.delete('pick');
  // A pick left in `equipped` with none carried (a save's list, a script's RemoveItem) takes no Use (code audit 2026-12-27).
  P.equipped.add('pick');
  t.ok(!F.tool(P) && await F.useTool(chest) === false, 'a pick in the equipped list but not in the inventory is not to hand');
  P.equipped.delete('pick');
  P.items.set('probe', 1); P.equipped.add('probe');
  const trapped = { id: 'chest', refKey: 'c2', lock: lk({ trap: 'spark' }) }; rolls = [0.0];
  await F.useTool(trapped);
  t.ok(!F.trapOf(trapped) && crimes.length === 2, 'the probe disarms; no one\'s: no crime');
  delete ctx.WgMenus; delete ctx.WgCopies;

  // ---- skill gain and the level (cs-ghidra/archive/r52_rest_level.md 4 and 5).
  const recs = { skills: { 5: { attr: 0, spec: 0, use: [1] }, 26: { attr: 4, spec: 2, use: [1] } } };
  ctx.WgMenus = { holds: () => false, D: { gmst: {} }, SKILL_IDS: [], ATTR_NAMES: [], rec: (tb, id) => (recs[tb] || {})[id], classOf: () => ({ spec: 0, major: [5], minor: [26] }) };
  F.spawned(P, null); F.sheet(S, P);
  t.ok(F.requirement(P, 5) === 31 * 0.75 * 0.8 && F.requirement(P, 26) === 31 && F.requirement(P, 8) === 31 * 1.25, 'the experience each takes');
  t.ok(!F.skillUse(5, 17.9) && F.skillUse(5, 1) && P.pcSkills[5] === 31 && P.skillXp[5] === 0, 'one point at the whole requirement, nothing carried');
  t.ok(P.levelProgress === 1 && P.attrCount[0] === 1 && P.specCount[0] === 1, 'a major skill counts toward the level');
  F.skillUse(8, 100);
  t.ok(P.levelProgress === 1, 'a misc skill does not');
  P.pcSkills[26] = 100; t.ok(!F.skillUse(26, 1000) && P.pcSkills[26] === 100, 'none past 100');
  P.attrCount = [10, 0, 5, 0, 0, 0, 0, 0]; P.attr = [60, 40, 40, 40, 96, 50, 40, 40]; P.levelProgress = 12; P.level = 1; P.max = [50, 80, 200]; P.hp = 50; P.mp = 80; P.fp = 200;
  t.ok(F.levelDue(P) && F.bonus(P, 0) === 5 && F.bonus(P, 2) === 3 && F.bonus(P, 1) === 1, 'the gains by the counters');
  P.attrCount[4] = 10; P.attrCount[3] = 10; P.attr[3] = 96;
  t.ok(F.bonus(P, 4) === 4 && F.bonus(P, 3) === 1, 'at the cap: Speed keeps the gain capped, Agility gives 1');
  t.ok(!F.levelUp([0, 2]) && F.levelUp([0, 2, 5]) && P.level === 2 && J(P.attr.slice(0, 6)) === J([65, 40, 43, 96, 96, 51]), 'three picks: ' + J(P.attr));
  t.ok(P.levelProgress === 2 && P.attrCount.every(c => c === 0) && Math.abs(P.max[0] - 55.1) < 1e-9 && P.max[2] === 255 && P.fp === 255 && P.max[1] === 80 && Math.abs(P.hp - 55.1) < 1e-9, 'progress less 10, health by Endurance: ' + J(P.max));
  F._hp = null; delete ctx.WgMenus;

  // ---- a hit on the player practices the struck piece's skill, or Unarmored, armor or none (0x54d820).
  const uses = []; const was = F.used; F.used = (k) => uses.push(k);
  const hold = P.fight; P.fight = { armor: [{ id: 'helm', slot: 0, cond: 10, health: 10 }] }; P._defs = new Map([['helm', { skill: 21 }]]);
  rolls = [0.75]; C.armorWear(S, P, 0); rolls = [0.1]; C.armorWear(S, P, 0); C.armorWear(S, B, 0);
  t.ok(J(uses) === J([21, 17]) && P.fight.armor[0].cond === 10, 'helmet: Light Armor; bare cuirass: Unarmored; ' + J(uses));
  // Claws and fists wear no armor, a weapon does (0x556a5f); the slot is rolled in both.
  const wore = [], aw = C.armorWear, wp = C.weapon; C.armorWear = (S2, D, n) => wore.push(n);
  const wd = C.damage; C.damage = () => ({ health: 5, fatigue: 0, raw: 1, absorbed: 4.5 });
  const land = w => { C.weapon = () => w; rolls = [0.5]; C.resolve(S, B, P, { type: 'chop', s: 1, lands: true, inReach: false, lo: 1, hi: 1 }); };
  const bodyHurt = S.hurt; S.hurt = () => {};
  land(null); land({ kind: 1, health: 0 });
  S.hurt = bodyHurt; C.damage = wd; C.weapon = wp; C.armorWear = aw; uses.length = 2;
  t.ok(J(wore) === J([0, 4]), 'claws take nothing off the piece, a blade what it absorbed: ' + J(wore));
  // The sneak roll's feet: only shoes weigh unpatched, the boots with fix 155.
  const feet = { pcSkills: new Array(27).fill(30), attr: new Array(8).fill(40), equipped: new Set(['ib', 'sh']), _defs: new Map([['ib', { slot: 5, weight: 20 }]]) };
  const ir = F.itemRec; F.itemRec = id => id === 'sh' ? { t: 'CLOT', st: 1, w: 3 } : { t: 'ARMO', st: 5, w: 20 };
  const cp = ctx.WgCodePatch; ctx.WgCodePatch = { on: n => n === 155 };
  const patched = F.stealthTerms(feet, {}).boots; ctx.WgCodePatch = { on: () => false };
  t.ok(F.stealthTerms(feet, {}).boots === 3 && patched === 20, 'sneaking: shoes 3 unpatched, armored boots 20 with fix 155');
  ctx.WgCodePatch = cp; F.itemRec = ir;
  // Any actor's struck piece sounds by its weight class, armor taken off or none; a bare slot or a creature makes none.
  const heard = [], sound = S.sound; S.sound = (id) => heard.push(id);
  const bf = B.fight; B.fight = { armor: [{ slot: 1, cond: 9, health: 9, skill: 3 }, { slot: 5, cond: 9, health: 9, skill: 2 }, { slot: 0, cond: 9, health: 9, skill: -1 }] };
  for (const r of [0.1, 0.85, 0.75, 0.45]) { rolls = [r]; C.armorWear(S, B, 0); }
  B.fight = { sheet: { creature: true }, armor: [{ slot: 1, cond: 9, health: 9, skill: 3 }] }; rolls = [0.1]; C.armorWear(S, B, 0);
  t.ok(J(heard) === J(['Heavy Armor Hit', 'Medium Armor Hit', 'Light Armor Hit']), 'the struck pieces: ' + J(heard));
  B.fight = bf; S.sound = sound;
  // ---- the armor hit's volume (applyAR 0x54d8e0-0x54d970, r73_reading_list 6.2): taken at least twice what is left, the full
  // 250 past the sliders; else (200 + floor(50 x swing)) / 250 of them; fix 38 takes the swing's share in every case (r113 3).
  {
    const got = [], snd = S.sound; S.sound = (id, vol, at, pitch, flat) => got.push([id, vol, pitch, !!flat]);
    const bf2 = B.fight; B.fight = { armor: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(slot => ({ slot, cond: 99, health: 99, skill: 3 })) };
    const hitWith = (h) => { rolls = [0.1]; C.armorWear(S, B, 0, h); };
    hitWith({ taken: 10, left: 5, s: 0.2 }); hitWith({ taken: 9.9, left: 5, s: 0 }); hitWith({ taken: 1, left: 5, s: 1 }); hitWith({ taken: 1, left: 5, s: 0.33 });
    const cp2 = ctx.WgCodePatch; ctx.WgCodePatch = { on: n => n === 38 }; hitWith({ taken: 10, left: 5, s: 0.2 }); ctx.WgCodePatch = cp2;
    t.ok(J(got) === J([['Heavy Armor Hit', 1, 1, true], ['Heavy Armor Hit', 0.8, 1, false], ['Heavy Armor Hit', 1, 1, false], ['Heavy Armor Hit', 0.864, 1, false], ['Heavy Armor Hit', 0.84, 1, false]]), 'armor hit volumes: ' + J(got));
    // r113 3: what the armor took is before the floor of 1, what is left after it: a blow of 2 against rating 98 at the
    // floor mult (0.25) leaves 1 but took 1.5.
    {
      const keepAr = C.armorRating, keepW = C.weapon; C.armorRating = () => 98; C.weapon = () => null;
      const dm = C.damage(P, { fight: {} }, { lo: 2, hi: 2 }, 0);
      C.armorRating = keepAr; C.weapon = keepW;
      const mult = C.g('fCombatArmorMinMult'), pre = 2 * Math.max(2 / 100, mult);
      t.ok(dm.health === Math.max(1, pre) && Math.abs(dm.taken - (2 - pre)) < 1e-9 && Math.abs(dm.absorbed - (2 - Math.max(1, pre))) < 1e-9, 'taken before the floor, absorbed after it: ' + J(dm));
    }
    // The blow's own split reaches it: a blade's hit (taken 4.5, left 5) at swing 0.5 is 0.9 of the sliders; a shot taken
    // twice what is left is full.
    got.length = 0;
    const wd = C.damage, wp = C.weapon, bh = S.hurt; C.damage = () => ({ health: 5, fatigue: 0, raw: 9.5, absorbed: 4.5 }); C.weapon = () => ({ kind: 1, health: 0 }); S.hurt = () => {};
    rolls = []; C.resolve(S, P, B, { type: 'chop', s: 0.5, lands: true, inReach: false, lo: 1, hi: 1 });
    C.damage = wd; C.weapon = wp; S.hurt = bh;
    const armor = got.filter(g => /Armor Hit/.test(g[0]));
    t.ok(J(armor) === J([['Heavy Armor Hit', 0.9, 1, false]]), 'a blade\'s hit at swing 0.5: ' + J(got));
    B.fight = bf2; S.sound = snd;
    // A flat sound goes straight out, past the master and effects gains (73_wg_scripts.js `playAt`).
    const ws = ctx.WgSound, outs = [];
    const node = (n) => ({ n, gain: { value: 1 }, connect(x) { outs.push([n, x && x.n]); return x; } });
    const ac = { destination: { n: 'out' }, createBufferSource: () => Object.assign(node('src'), { start() {}, stop() {} }), createGain: () => node('g') };
    ctx.WgSound = { audio: () => ac, placeGraph() {}, async playable() { return { duration: 1 }; }, place: { on: true, fx: { n: 'fx' }, master: { n: 'master' } } };
    await S.playAt({ gain: 1 }, 1, null, 'player|a', 1, true); await S.playAt({ gain: 1 }, 1, null, 'player|b', 1);
    // r113 2: a file under Vo\ takes the voice ranges, 200 to 3000 units, whatever its record's.
    const pans = [];
    ac.createPanner = () => { const p = Object.assign(node('pan'), { positionX: { value: 0 }, positionY: { value: 0 }, positionZ: { value: 0 } }); pans.push(p); return p; };
    await S.playAt({ file: 'Vo\\d\\m\\Hlo_DM001.mp3', gain: 1, min: 5, max: 10, own: true }, 1, { key: 'n1', id: 'n1' }, 'n1|#say');
    await S.playAt({ file: 'Fx\\item\\drop.wav', gain: 1, min: 5, max: 10 }, 1, { key: 'n1', id: 'n1' }, 'n1|drop');
    // r113 2: the same sound on the same thing again restarts it, at the raw byte (the record's volume left out); on
    // another thing a copy plays.
    const lv = [], stops = [];
    ctx.WgSound.level = (d, m, how) => { lv.push(d.volume); return 1; };
    ac.createBufferSource = () => Object.assign(node('src'), { start() {}, stop() { stops.push(1); } });
    const rec = { file: 'Fx\\inter\\chime.wav', gain: 0.5, volume: 128 };
    await S.playAt(rec, 1, null, 'player|chime', 1); await S.playAt(rec, 1, null, 'player|chime', 1); await S.playAt(rec, 1, { key: 'n2', id: 'n2' }, 'n2|chime', 1);
    t.ok(J(lv) === J([128, 255, 128]) && stops.length === 1, 'restarted at the raw byte on the same thing, a copy at the record\'s on another: ' + J([lv, stops]));
    ctx.WgSound = ws;
    t.ok(pans.length >= 2 && pans[0].refDistance === 200 && pans[0].maxDistance === 3000 && pans[1].refDistance === 5 && pans[1].maxDistance === 10, 'a voice file: 200 to 3000; another: its record\'s: ' + J(pans.map(p => [p.refDistance, p.maxDistance])));
    t.ok(J(outs.filter(o => o[0] === 'g').slice(0, 2)) === J([['g', 'out'], ['g', 'fx']]), 'flat past the sliders, else through effects: ' + J(outs));
  }
  P.fight = hold; F.used = was;

  // ---- Athletics by the second: running, swimming, both; none standing, walking or levitating.
  const by = []; const u0 = F.used; F.used = (k, a, n) => by.push([k, a, n]);
  F.moved(0.5, { mode: 'walk', moving: true, run: true }); F.moved(0.25, { mode: 'swim', moving: true, run: true }); F.moved(1, { mode: 'swim', moving: true });
  F.moved(1, { mode: 'walk', moving: true }); F.moved(1, { mode: 'walk', run: true }); F.moved(1, { mode: 'fly', moving: true, run: true });
  t.ok(J(by) === J([[8, 0, 0.5], [8, 0, 0.25], [8, 1, 0.25], [8, 1, 1]]), 'by the second: ' + J(by));
  F.used = u0;

  // ---- enchanted items: used with their own charge, struck with, thrown, recharged, worn (r60).
  {
    const keep = { used: F.used, spells: ctx.WgPlay.session.form.spells, items: P.items, eq: P.equipped, noise: C.noise, menus: ctx.WgMenus };
    const uses = [], said = []; F.used = (k, a) => uses.push([k, a]); C.noise = (s, a, id) => said.push(id);
    ctx.WgPlay.session.form.spells = '';
    F.take(S, P, {
      item_ench: [['ring', 'heal_en'], ['scroll', 'once_en'], ['iron longsword', 'burn_en'], ['iron arrow', 'burn_en']],
      ench_defs: [['heal_en', 2, 50, 60], ['once_en', 0, 90, 90], ['burn_en', 1, 100, 40]],
      ench_all: [['heal_en', 75, -1, 0, 0, 0, 10, 10, -1], ['once_en', 75, -1, 0, 0, 0, 5, 5, -1], ['burn_en', 14, -1, 1, 0, 0, 6, 6, -1]],
      mgef_info: [[14, 2, 0x10, 5, 1]],
    });
    P.items = new Map([['ring', 1], ['scroll', 1], ['iron longsword', 1]]); P.equipped = new Set(['iron longsword']);
    P.pcSkills[9] = 10; P.hp = 40; P.mp = 0; P._charge = new Map(); P.readyMagic = null; F.state(P).cast = null; P._cb.magic = false; P.spells = new Set();
    t.ok(J(F.castables(S, P)) === J(['item:ring', 'item:scroll']), 'to hand: ' + J(F.castables(S, P)));
    const past = () => { P._cb.cast = null; };
    F.selectSpell(P, { kind: 'item', id: 'ring' }); F.toggleMagic();
    t.ok(F.press() && P.hp === 50 && P._charge.get('ring') === 10 && P._cb.cast && P.mp === 0, 'cast at once, (110 - 10)% of 50 off the charge: ' + J([P.hp, P._charge.get('ring')]));
    past(); F.press();
    t.ok(P.hp === 50 && P._charge.get('ring') === 10 && said.includes('Spell Failure Restoration'), 'too little charge: ' + J(said));
    t.ok(J(uses) === J([[9, 1]]), 'Enchant trained by the paid use alone: ' + J(uses));
    past(); C.recharge(S, P, 45 / C.g('fMagicItemRechargePerSecond')); t.ok(Math.abs(P._charge.get('ring') - 55) < 1e-6, 'recharging');
    C.recharge(S, P, 1e6); t.ok(!P._charge.has('ring') && C.chargeOf(P, 'ring', { charge: 60 }) === 60, 'full again');
    F.pick(1); t.ok(F.press() && P.hp === 55 && !P.items.has('scroll') && !P._cb.magic && !P.readyMagic, 'a scroll: used up, nothing readied');
    past();
    F.gear(S, P); const hp = B.hp; B.fight.resist = null; rolls = [0.99, 0.99];
    t.ok(C.strikeCast(S, P, B) === false && B.hp === hp, 'on strike: 100 asked of 40, nothing');
    P.pcSkills[9] = 90; rolls = [1]; t.ok(C.strikeCast(S, P, B) && B.hp < hp && P._charge.get('iron longsword') === 20 && J(uses[1]) === '[9,3]', 'on strike with the skill: ' + J([B.hp, uses]));
    const h2 = B.hp; P._charge = new Map(); rolls = [1]; C.shotCast(S, P, B, 'iron arrow'); t.ok(B.hp < h2 && !P._charge.size, 'an arrow brings its own charge');
    // Worn constant effects, on with the thing and off with it.
    ctx.WgMenus = { D: {}, rec: (tb, id) => ({ items: { belt: { ench: 'str_en' } }, ench: { str_en: { type: 3, fx: [[79, -1, 0, 0, 0, 0, 10, 10], [90, -1, -1, 0, 0, 0, 25, 25], [4, -1, -1, 0, 0, 0, 7, 7], [8, -1, -1, 0, 0, 0, 30, 30]] } }, spells: { stone: { type: 1, fx: [[93, -1, -1, 0, 0, 0, 20, 20]] } } }[tb] || {})[id] || null };
    const str = P.attr[0]; P.spells = new Set(['stone']); P.equipped = new Set(['belt']); P.move.burdenMod = 0; F.gear(S, P);
    t.ok(P.attr[0] === str + 10 && C.resist(P, 3) === 32 && C.resist(P, 2) === 20 && P.move.burdenMod === -30 && J(P.fight.shields) === '[[4,7,true]]', 'worn: ' + J([P.attr[0] - str, C.resist(P, 3), C.resist(P, 2), P.move.burdenMod, P.fight.shields]));
    P.equipped = new Set(); F.gear(S, P);
    t.ok(P.attr[0] === str && C.resist(P, 3) === 0 && P.move.burdenMod === 0, 'taken off');
    P._numbersHold = true; P._constSig = null; P.equipped = new Set(['belt']); P._gearSig = null; F.gear(S, P);
    t.ok(P.attr[0] === str && C.resist(P, 3) === 32, 'a save\'s numbers hold it already'); P.equipped = new Set(); F.gear(S, P); t.ok(P.attr[0] === str - 10, 'and lose it when it comes off'); P.attr[0] = str;
    // Worn and ability effects in every slot, Reflect and Absorption among them (REVIEW.md 5).
    ctx.WgMenus = { D: {}, rec: (tb, id) => ({ items: { cloak: { ench: 'c' } }, ench: { c: { type: 3, fx: [[68, -1, -1, 0, 0, 0, 40, 40], [42, -1, -1, 0, 0, 0, 25, 25]] } }, spells: { atro: { type: 1, fx: [[67, -1, -1, 0, 0, 0, 50, 50], [117, -1, -1, 0, 0, 0, 10, 10]] } } }[tb] || {})[id] || null };
    P.spells = new Set(['atro']); P.equipped = new Set(['cloak']); P._constSig = null; P._gearSig = null; F.gear(S, P);
    t.ok(J(C.wards(S, P).map(x => x.join())) === '["67,50","68,40"]' && C.resist(P, 0) === 10 && C.resist(P, 1) === 25, 'wards and slots: ' + J([C.wards(S, P), C.resist(P, 0), C.resist(P, 1)]));
    // A disease's and a blight's Fortify and Drain Attribute and Skill on the player's numbers while carried, off when cured.
    ctx.WgMenus = { D: {}, rec: (tb, id) => ({ spells: { ataxia: { type: 3, fx: [[17, -1, 3, 0, 0, 0, 5, 5], [21, 8, -1, 0, 0, 0, 10, 10], [22, -1, 1, 0, 0, 0, 3, 3]] }, blight: { type: 2, fx: [[79, -1, 0, 0, 0, 0, 7, 7]] } } }[tb] || {})[id] || null };
    const agi = P.attr[3], st0 = P.attr[0], int0 = P.attr[1], ath = P.pcSkills[8];
    P.spells = new Set(['ataxia', 'blight']); P.equipped = new Set(); P._gearSig = null; F.gear(S, P);
    t.ok(P.attr[3] === agi - 5 && P.pcSkills[8] === Math.max(0, ath - 10) && P.attr[0] === st0 + 7 && P.attr[1] === int0 - 3, 'a disease drains Agility and Athletics, a blight fortifies Strength, and Damage takes its first roll: ' + J([P.attr, P.pcSkills[8]]));
    F.wearStep(S, P, 0.5); F.gear(S, P);
    t.ok(Math.abs(P.attr[1] - (int0 - 4.5)) < 1e-9, 'Damage Attribute 3 wears 3 a second off while the disease lasts: ' + P.attr[1]);
    P.spells = new Set(['blight']); P._gearSig = null; F.gear(S, P); F.wearStep(S, P, 1);
    t.ok(Math.abs(P.attr[1] - (int0 - 4.5)) < 1e-9, 'cured: it stops, and gives nothing back');
    P.attr[1] = int0;
    { const e = [79, -1, 0, 0, 0, 0, 5, 9], roll = C.roll, H = {}; C.roll = () => 7;
      t.ok(F.held1(H, 'x', 0, e) === 7, 'a constant effect is rolled as it starts'); C.roll = () => 8; t.ok(F.held1(H, 'x', 0, e) === 7, 'and held'); C.roll = roll; }
    t.ok(P.attr[3] === agi && P.pcSkills[8] === ath && P.attr[0] === st0 + 7, 'cured of the disease: its drain given back');
    P.spells = new Set(); P._gearSig = null; F.gear(S, P);
    t.ok(P.attr[0] === st0, 'and of the blight');
    P.spells = new Set(); P.equipped = new Set(); P._gearSig = null; F.gear(S, P);
    F.used = keep.used; C.noise = keep.noise; P.items = keep.items; P.equipped = keep.eq; ctx.WgPlay.session.form.spells = keep.spells; ctx.WgMenus = keep.menus; if (!keep.menus) delete ctx.WgMenus; P.spells = new Set();
  }

  // ---- stolen things: marked by kind and owner, taken to the prison's chest, forgiven.
  {
    const it = P.items, eq = P.equipped; P._stolen = new Map(); P.items = new Map([['cup', 2], ['gold_001', 9], ['knife', 1]]); P.equipped = new Set(['cup']);
    t.ok(F.ownerMark(P, { owner: 'Arrille' }) === 'n:arrille' && F.ownerMark(P, { faction: 'Hlaalu', rank: 1 }) === 'f:hlaalu' && F.ownerMark(P, {}) === '', 'whose');
    F.markStolen(P, 'Cup', 'n:arrille'); F.markStolen(P, 'cup', 'f:hlaalu'); F.markStolen(P, 'gold_001', 'n:arrille');
    t.ok(F.stolenFrom(P, 'cup', ['f:hlaalu']) && !F.stolenFrom(P, 'cup', ['n:other']) && !F.stolenFrom(P, 'gold_001') && !F.stolenFrom(P, 'knife'), 'gold is never marked');
    // The chest is the first stolen_goods in the cell the PrisonMarker leads to (cs-ghidra/archive/r73_reading_list.md 2.6).
    const mk0 = ctx.WgPlay.marker, asked = [], L0 = S.locks.size; let found = null;
    ctx.WgPlay.marker = async (id) => { asked.push(id); return found; };
    t.ok(await F.confiscate(P) === 0 && P.items.get('cup') === 2 && P.equipped.has('cup') && asked[0] === 'PrisonMarker', 'no marker: nothing is taken');
    found = { cell: '', pos: [0, 0, 0], door: null, chest: 'Morrowind.esm:7' };
    t.ok(await F.confiscate(P) === 0 && P.items.get('cup') === 2, 'a marker that leads nowhere: nothing is taken');
    found = { cell: '', pos: [0, 0, 0], door: { cell: 'Prison', pos: [0, 0, 0] }, chest: null };
    t.ok(await F.confiscate(P) === 0 && P.items.get('cup') === 2 && S.locks.size === L0, 'no stolen_goods there: nothing is taken');
    found = { cell: '', pos: [0, 0, 0], door: { cell: 'Prison', pos: [0, 0, 0] }, chest: 'Morrowind.esm:7' };
    t.ok(await F.confiscate(P) === 1 && !P.items.has('cup') && !P.equipped.has('cup') && P.items.get('knife') === 1 && P._confiscated.get('morrowind.esm:7').get('cup') === 2, 'taken away, into that chest');
    t.ok(S.locks.get('Morrowind.esm:7') === 50 && S.locks.size === L0 + 1, 'that chest locked at 50, no other');
    S.locks.delete('Morrowind.esm:7'); ctx.WgPlay.marker = mk0; if (!mk0) delete ctx.WgPlay.marker;
    F.forgive(P, 'n:arrille'); t.ok(!F.stolenFrom(P, 'cup', ['n:arrille']) && !!F.stolenFrom(P, 'cup'), 'forgiven by the one alone');
    P.items = it; P.equipped = eq; P._stolen = new Map(); P._confiscated = null; P._confData = null;
  }

  // ---- a scripted container's lock and trap stand when its script activates it.
  {
    const noises = [], snd = F.sound; F.sound = (id) => noises.push(id);
    const lk = { locked: true, level: 20 }, M0 = ctx.WgMenus; ctx.WgMenus = Object.assign({}, M0, { kindAt: () => 'container' });
    t.ok(F.scriptedLock({ id: 'crate', key: 'sc1', lock: lk }) === true && noises[0] === 'LockedChest', 'locked: ' + J(noises));
    S.locks.set('sc1', 0); t.ok(F.scriptedLock({ id: 'crate', key: 'sc1', lock: lk }) === false, 'open');
    F.sound = snd; S.locks.delete('sc1'); if (M0) ctx.WgMenus = M0; else delete ctx.WgMenus;
  }

  // ---- running's fatigue: base + mult x load a second, down to 0 and no further; sneaking and flying cost the player none.
  {
    const ai = ctx.WgAI.gs.ai, keep = [ai.fFatigueRunBase, ai.fFatigueRunMult, P.fp, F.used, C.burden, C.capacity]; F.used = () => {};
    ai.fFatigueRunBase = 5; ai.fFatigueRunMult = 2; C.burden = () => 50; C.capacity = () => 100;
    P.fp = 100; F.moved(1, { moving: true, run: true, mode: 'walk' }); t.ok(P.fp === 94, 'a second of running: ' + P.fp);
    F.moved(1, { moving: true, run: true, mode: 'swim' }); t.ok(P.fp === 88, 'and of swimming with Run held: ' + P.fp);
    F.moved(1, { moving: true, run: false, mode: 'walk' }); F.moved(1, { moving: true, run: true, mode: 'fly' }); t.ok(P.fp === 88, 'none at a walk or in the air');
    P.fp = 3; F.moved(1, { moving: true, run: true, mode: 'walk' }); t.ok(P.fp === 0 && !P.out, 'not under 0, and no knock out');
    [ai.fFatigueRunBase, ai.fFatigueRunMult, P.fp, F.used, C.burden, C.capacity] = keep;
  }

  // ---- the name of a newly readied weapon or spell: four seconds.
  {
    const g = P.fight.gear, keep = [g.weapon, P.readyMagic, F.gmst, F._names]; F.gmst = (k, d) => d; F._names = null;
    t.ok(F.nameNow(P, 0) === '', 'nothing for what it starts with');
    g.weapon = 'dagger'; t.ok(F.nameNow(P, 10) === 'dagger' && F.nameNow(P, 13.9) === 'dagger' && F.nameNow(P, 14) === '', 'another weapon');
    P.readyMagic = { kind: 'item', id: 'ring' }; t.ok(F.nameNow(P, 20) === 'ring', 'an item to cast'); g.weapon = ''; t.ok(F.nameNow(P, 21) === 'Hand-to-hand', 'and the hands');
    [g.weapon, P.readyMagic, F.gmst, F._names] = keep;
  }

  // ---- a scene built again: the dead lie at the end of their death group, held, whatever drew them anew.
  {
    const set = [], live = { base: 'm', pool: null, batches: [], spec: null }, keep = [B.dead, B._lie, B._laid];
    ctx.App._liveRefs = new Map([[B.key, live]]);
    ctx.WgAnimPool = { on: true, ready: new Map([['m', { death3: [2, {}] }]]), keys: () => null, adopt: async () => { live.pool = {}; return true; }, set: (L, sl, quiet, label) => { set.push([sl[0], label]); return true; } };
    B.dead = true; B._lie = 'Death3'; B._laid = false; C.keep(S, B); await new Promise(r => setImmediate(r));
    t.ok(live.hold && set.length === 1 && set[0][0].at === 3 && set[0][0].to === 2 && set[0][0].hold, 'laid at its last frame: ' + J(set));
    C.keep(S, B); await new Promise(r => setImmediate(r)); t.ok(set.length === 1, 'once for each drawing');
    [B.dead, B._lie, B._laid] = keep; delete ctx.WgAnimPool; ctx.App._liveRefs = null;
  }

  // ---- in Play the Fight score is always on.
  t.ok(ctx.WgAI.fightNear === true, 'fight on sight');

  // ---- the console's god mode (tgm): hit, but nothing lost and no death; nothing is filled up either.
  P.hp = 1; P.mp = 0; S.god = true; S._godV = null; S.hurt(P, 5, B, null);
  t.ok(!P.dead && P.hp === 1 && P.mp === 0, 'god mode: the blow takes nothing and kills no one: ' + J([P.hp, P.mp, P.max]));
  P.fp = 40; S.godHold(P); P.fp = 10; S.godHold(P); P.fp += 5; P.mp = -1; S.godHold(P);
  t.ok(P.fp === 45 && P.mp === -1, 'fatigue is not lost, what is gained stays, magicka is not held: ' + J([P.fp, P.mp]));
  P.mp = 0; S.god = false;

  // ---- death.
  P.hp = 1; S.hurt(P, 5, B, null); F.frame(S, P, 0.1);
  t.ok(P.dead && died === 1 && F.stuck(), 'dead: the panel, and the body stands still');
  t.ok(F.press() === false && F.toggle() === false, 'the dead do nothing');

  // ---- the start form's rows and the death panel, in a page.
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play.js', 'src/95_wg_play_fight.js'], html: '<div id="brand"><i>Cell Preview</i></div><div id="vpwrap"></div>' });
  w.WgPlay.session = { form: { gear: 'iron dagger' } };
  w.WgPlay.card();
  t.ok(d.querySelector('#plDifficulty') && d.querySelector('#plGear').value === 'iron dagger' && w.WgPlay.readForm(w.WgPlay._card).gear === 'iron dagger', 'the form has the difficulty and what to equip');
  w.WgPlayFight.died({ dead: true });
  t.ok(d.querySelector('#wgPlayDead #plAgain') && d.querySelector('#wgPlayDead #plLoad'), 'the death panel: reload from the start, or a save');
  w.WgPlayFight.spawned({}, null);
  t.ok(!d.querySelector('#wgPlayDead'), 'a new character: the panel goes');

  // ---- the level-up picture: tenths of the specializations' increases, a later match in place of an earlier one
  {
    const { w: v } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_fight.js'], html: '' }), pic = (...n) => v.WgPlayFight.levelPicture({ specCount: n });
    const got = [pic(9, 1, 0), pic(5, 3, 2), pic(5, 2, 3), pic(3, 6, 1), pic(6, 12, 2), pic(3, 3, 3), pic(3, 1, 6), pic(0, 0, 0)].join();
    t.ok(got === 'warrior,archer,scout,healer,battlemage,bard,agent,acrobat', 'the picture for each mix: ' + got);
  }
};
