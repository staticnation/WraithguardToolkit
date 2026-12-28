/* Play's save and load lists (src/95_wg_play_save.js `saveMenu`, `nameBox`, `loadMenu`; cs-ghidra/ui_menus_and_video.md 14.2):
   a click on a save loads it, asked while a game is on, and the save list's first row or a save opens the name box. */
'use strict';
const { page } = require('./harness');

module.exports = async (t) => {
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play.js', 'src/95_wg_play_options.js', 'src/95_wg_play_save.js'],
    html: '<div id="vpwrap"></div>', engine: () => ({}) });
  const P = w.WgPlay, V = w.WgPlaySave, q = s => d.querySelector(s), rest = () => new Promise(r => setTimeout(r, 0));
  P.on = true; P.session = { started: true };
  const said = []; P.say = x => said.push(x);
  const saves = [{ slot: 'b', name: 'Two', made: '2026-02-01T00:00:00Z' }, { slot: 'a', name: 'One', made: '2026-01-01T00:00:00Z' }];
  const wrote = [], loaded = [];
  V.list = async () => saves; V.whyNot = () => ''; V.save = async (slot, name) => { wrote.push([slot, name]); return true; };
  V.get = async slot => ({ slot }); V.load = async rec => { loaded.push(rec.slot); return true; };
  const slots = m => [...d.querySelectorAll('[data-dlg=' + m + '] [data-slot]')].map(e => e.dataset.slot).join();
  const press = s => q(s).click();

  await V.saveMenu();
  t.ok(slots('MenuSave') === ',b,a', 'the save list: a new save\'s row, then the saves');
  press('[data-dlg=MenuSave] [data-slot=""]');
  const box = q('[data-el=MenuInputSave_NameSpace]');
  t.ok(box && box.value === '' && box.maxLength === 31, 'a new save: an empty name of up to 31 characters');
  press('[data-el=MenuInputSave_OkNextbutton]');
  t.ok(!wrote.length && said.length === 1, 'it needs a name');
  box.value = 'Mine'; press('[data-el=MenuInputSave_OkNextbutton]'); await rest();
  t.ok(JSON.stringify(wrote) === '[[null,"Mine"]]' && !V.shown(), 'then it is written and the lists shut');

  await V.saveMenu(); press('[data-dlg=MenuSave] [data-slot=a]');
  t.ok(q('[data-el=MenuInputSave_NameSpace]').value === 'One', 'a save clicked: its name');
  press('[data-el=MenuInputSave_OkNextbutton]');
  t.ok(w.WgPlayOptions.askShown() && wrote.length === 1, 'writing over it is asked');
  press('[data-el=MenuOptions_ask_yes]'); await rest();
  t.ok(wrote.length === 2 && wrote[1][0] === 'a', 'Yes writes over it');

  await V.loadMenu(); press('[data-dlg=MenuLoad] [data-slot=b]');
  t.ok(w.WgPlayOptions.askShown() && !loaded.length, 'in a game a load is asked');
  press('[data-el=MenuOptions_ask_no]'); await rest();
  t.ok(!loaded.length && V.shown(), 'No keeps the list');
  press('[data-dlg=MenuLoad] [data-slot=b]'); press('[data-el=MenuOptions_ask_yes]'); await rest(); await rest();
  t.ok(loaded.join() === 'b' && !V.shown(), 'Yes loads it');
  P.session = null; let back = 0;
  await V.loadMenu(() => { back++; }); press('[data-dlg=MenuLoad] [data-slot=a]'); await rest(); await rest();
  t.ok(loaded.join() === 'b,a', 'before a game a click loads at once');
  await V.loadMenu(() => { back++; }); press('[data-el=MenuLoad_Okbutton]');
  t.ok(back === 1 && !V.shown(), 'Cancel goes back to what opened it');
};
