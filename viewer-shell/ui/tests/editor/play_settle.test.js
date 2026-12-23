/* An actor standing still in Play drops onto what is under it, once the collision world of the scene as drawn
   reaches it (73_wg_scripts.js `settleActor`). */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const { w } = page({ modules: ['src/73_wg_scripts.js'], html: '<div></div>' });
  const picks = [{}], world = {}, placed = [];
  w.App = { R: { pickables: picks, cam: { tx: 0, ty: 0 } }, _scene: { origin: [0, 0] } };
  w.WgPlay = { on: true };
  w.WgWalk = { st: { collide: true }, NEAR: 12000, watch() {}, _ai: { _world: world, _picksRef: null, _builtAt: [0, 0] } };
  const S = w.WgScripts;
  S.posOf = () => [10, 10, 300]; S.floorAt = () => 100; S.place = (x, c) => placed.push(c.pos[2]);
  const A = { key: 'a', t: {} };
  S.settleActor(A, null);
  t.ok(placed.length === 0, 'held while the world is of an older scene');
  w.WgWalk._ai._picksRef = picks;
  S.settleActor(A, null); S.settleActor(A, null);
  t.ok(placed.length === 1 && placed[0] === 100, 'dropped once: ' + placed);
  S.floorAt = () => 500; S.settleActor({ key: 'b', t: {} }, null);
  t.ok(placed.length === 1, 'never raised');
  S.floorAt = () => 100; S.settleActor({ key: 'c', t: {} }, { flying: () => true });
  t.ok(placed.length === 1, 'a flier stays');
};
