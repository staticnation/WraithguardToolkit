/* Sun Damage (135; 93_wg_magic.js `sunScale`, `sunBlocked`; 92_wg_combat.js `effects`, `dotsFrame`; 95_wg_play_fight.js
   `constants`' `sunDamage`; cs-ghidra/archive/r52_magic.md "Sun Damage (0x464bb0, calcSunDamageScalar 0x440630)"): health
   lost a second = magnitude x scale, never resisted; scale = max(glare x day, fMagicSunBlockedMult x day) held to 0..1,
   0 indoors (unless the room behaves as outdoors) and with no sky; day by the clock, glare the weather's Glare View
   blended by the transition over the incoming weather's Clouds Maximum Percent. */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const UI = path.join(__dirname, '..', '..');
const src = f => fs.readFileSync(path.join(UI, 'src', f), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');

module.exports = async (t) => {
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  const cells = [{ kind: 'ext', gx: 0, gy: 0, name: '', refs: [{ id: 'mage', key: 'a1', pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 }] }];
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error, Infinity, isFinite,
    performance: { now: () => 0 }, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, setTimeout: f => f(), clearTimeout() {},
    localStorage: { getItem: () => null, setItem() {} }, document: { activeElement: null },
    $: () => null, escHtml: s => String(s), schedulePreview() {}, toast() {},
    App: { _scene: { origin: [0, 0], cells }, R: { opts: {}, groundZ: () => 0, cam: { tx: 0, ty: 0, tz: 0, dist: 0, el: 0, az: 0 }, pickables: [] } },
    WgSound: { place: { on: false } },
    WALK: { step: 34, radius: 29, eye: 116 },
    Engine: { async bytes() { throw new Error('none'); }, async call() { return {}; } },
  };
  vm.createContext(ctx);
  vm.runInContext(['25_sky.js', '38_wg_cellkey.js', '19_wg_codepatch.js', '73_wg_scripts.js', '77_wg_ai.js', '92_wg_combat.js', '93_wg_magic.js'].map(src).join('\n'), ctx);
  const K = ctx.Sky, S = ctx.WgScripts, C = ctx.WgCombat, M = ctx.WgMagic;
  S.say = () => {}; S.drawState = () => {};

  // ---- No sky: nothing.
  t.ok(M.sunScale() === 0, 'no sky read: scale 0');

  // The sky: Clear's Glare View 1, Overcast's 0, Overcast's Clouds Maximum Percent 0.5; the vanilla timings (sunrise 6 for
  // 2 hours, sunset 18 for 2).
  K.data = { ini: { weathers: { Clear: { glareView: 1 }, Overcast: { glareView: 0, cloudsMaxPercent: 0.5 } }, timing: {} } };
  K.weather = 'Clear'; K.next = null; K.blend = 0;
  const at = h => { K._hourSeen = h; return M.sunScale(); };
  t.ok(at(3) === 0, 'night: 0');
  t.ok(near(at(7), 0.5), 'half through sunrise in Clear: day 0.5: ' + at(7));
  t.ok(near(at(12), 1), 'noon in Clear: 1');
  t.ok(near(at(19), 0.5) && at(21) === 0, 'half through sunset 0.5, after it 0');

  // Overcast: glare 0, so the blocked share alone (fMagicSunBlockedMult; 0.5 with no load order).
  K.weather = 'Overcast';
  t.ok(near(at(12), 0.5), 'noon under Overcast: fMagicSunBlockedMult x day = 0.5: ' + at(12));
  ctx.WgMenus = { D: { gmst: { fmagicsunblockedmult: 0.25 } } };
  t.ok(near(at(12), 0.25), "the load order's fMagicSunBlockedMult (Play): 0.25");
  ctx.WgMenus = undefined;

  // A change from Clear to Overcast: the glare goes from 1 to 0 by blend / 0.5 (Overcast's Clouds Maximum Percent).
  K.weather = 'Clear'; K.next = 'Overcast'; K.blend = 0.2;
  t.ok(near(at(12), 0.6), 'Clear to Overcast at 0.2: glare 1 - 0.4 = 0.6: ' + at(12));
  K.blend = 0.75;
  t.ok(near(at(12), 0.5), 'past its Clouds Maximum Percent: Overcast\'s glare 0, the blocked share 0.5');
  K.next = null; K.blend = 0;

  // Indoors: 0, unless the room behaves as outdoors.
  ctx.App.R.opts.room = { quasi: false };
  t.ok(at(12) === 0, 'an interior: 0');
  ctx.App.R.opts.room = { quasi: true };
  t.ok(near(at(12), 1), 'an interior that behaves as outdoors: as outside');
  ctx.App.R.opts.room = null;

  // ---- A Sun Damage spell: health a second by the scale, never resisted.
  S.readScene({ actors: [['mage', 'NPC_', 1]], actor_stats: [[0, 100], [0, 100], [0, 100], [0, 5]] });
  const got = S.readScene({ actors: [['mage', 'NPC_', 1]], actor_stats: [[0, 100], [0, 100], [0, 100], [0, 5]],
    actor_fight: [[0, 0, 0, 0, 40, 40, 40, 40, 50, 40, 40, 40, 0, 0, 0, 0, 0, 0]] });
  for (const [id, d] of Object.entries(got.actors)) S.actorDefs.set(id, d);
  const D = S.actorOf({ key: 'a1', id: 'mage', ref: cells[0].refs[0] }, true);
  const hurt = []; S.hurt = (who, n) => { hurt.push(n); who.hp -= n; };
  D.hp = 100;
  // [effect, attribute, range, area, duration, least, most]
  C.effects(S, null, D, [[135, -1, 0, 0, 10, 4, 4]], 'sunburn');
  t.ok((D.dots || []).some(x => x.e === 135 && x.sun && x.stat === 'hp' && x.keep === 1), 'a Sun Damage runs as a health loss, not resisted');
  K._hourSeen = 12; K.weather = 'Clear';
  C.dotsFrame(S, D, 1);
  t.ok(near(100 - D.hp, 4), 'noon in Clear: 4 a second: ' + (100 - D.hp));
  K._hourSeen = 2; const before = D.hp;
  C.dotsFrame(S, D, 1);
  t.ok(D.hp === before, 'at night: nothing');

  // ---- The player's own (a vampire's ability, `constants`' sum): every second by the sun.
  const P = S.actorOf({ player: true }, true);
  P.hp = 50; P.fight = Object.assign(P.fight || {}, { sunDamage: 2 });
  K._hourSeen = 12;
  C.dotsFrame(S, P, 0.5);
  t.ok(near(50 - P.hp, 1), "the player's own Sun Damage 2 at noon for half a second: 1: " + (50 - P.hp));
  // One from least to most is rolled again each frame.
  P.hp = 50; P.fight.sunRolls = [[2, 6]]; const roll = C.roll; let n = 0; C.roll = (lo, hi) => (n++ ? hi : lo);
  C.dotsFrame(S, P, 0.5); C.dotsFrame(S, P, 0.5); C.roll = roll;
  t.ok(near(50 - P.hp, 4), 'its magnitude rolled each frame: ' + (50 - P.hp));
  K._hourSeen = 2; const pb = P.hp;
  C.dotsFrame(S, P, 1);
  t.ok(P.hp === pb, 'and none at night');
};
