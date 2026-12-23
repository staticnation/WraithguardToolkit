/* The player's own body in Play (src/95_wg_play_body.js, src/73_wg_scripts.js `animName`). */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const { w } = page({ modules: ['src/73_wg_scripts.js', 'src/95_wg_play_body.js'], html: '' });
  const S = w.WgScripts;
  // The name an actor's animations go by keeps the race and sex of Play's character, nothing of what it wears.
  t.ok(S.animName('__npc/fargoth?night&drawn') === '__npc/fargoth' && S.animName('r/guar.nif') === 'r/guar.nif', 'a record\'s flags are cut');
  t.ok(S.animName('__npc/player?look&race=Argonian&f&head=h&hair=x&worn=a|b&drawn') === '__npc/player?look&race=Argonian&f', 'a look keeps race and sex');
};
