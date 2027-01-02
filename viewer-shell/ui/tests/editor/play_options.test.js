/* Play's main menu, Options window, console and the HUD's new parts (src/95_wg_play_options.js, src/95_wg_play_menus.js
   `blocked`, src/95_wg_play.js `effects`, `foeBar`; PLAY_PLAN.md P4): Esc opens the game's main menu (MenuOptions: Return,
   New, Save, Load, Options, Credits, Exit) as in the game and Shift+Esc is Play's own, Options goes back to the main menu,
   the settings reach the Preview's sliders, the fight and the talk, the console runs a line with the picked reference,
   Menu Mode does not open under a video, the death panel, a message box or the console, the active-effects row lists
   what is in force and the target's bar lasts fNPCHealthBarTime, fading at its end over fNPCHealthBarFade. */
'use strict';
const { page } = require('./harness');

const DATA = () => ({
  items: {}, ench: {}, spells: { shield: { id: 'shield', n: 'Shield', type: 1, fx: [[3, -1, -1, 0, 0, 0, 10, 10]] } },
  effects: { 3: { icon: 's\\tx_s_shield.dds' }, 14: { icon: 's\\tx_s_fire_dmg.dds' } }, races: {}, classes: {}, signs: {}, factions: {},
  skills: {}, heads: {}, player: {}, gmst: { fnpchealthbartime: 4, fnpchealthbarfade: 2, seffectshield: 'Shield', seffectfiredamage: 'Fire Damage' },
  effectNames: Object.assign([], { 3: 'sEffectShield', 14: 'sEffectFireDamage' }),
});

module.exports = async (t) => {
  const J = JSON.stringify;
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play.js', 'src/95_wg_play_options.js'],
    html: '<div id="vpwrap"></div><input type="range" id="p_sndvol" min="0" max="100" value="80"><input type="range" id="p_sndfx" min="0" max="100" value="70"><input type="range" id="p_musvol" min="0" max="100" value="60">',
    engine: (c) => (c === 'play_data' ? JSON.stringify(DATA()) : {}) });
  w.eval(`var VFS={read:async()=>null}; var WgWalk={st:{encumbrance:0}};
    var WgScripts={actors:new Map(), placed:[], weapons:new Map(), log:[], _logged:new Set(), RETURN:{}, inst:new Map(),
      actorOf(){ let A=this.actors.get('player'); if(!A){ A={key:'player', attr:[50,50,50,50,50,50,50,50], items:new Map(), equipped:new Set(), spells:new Set(), pcSkills:new Array(27).fill(30), hp:50, max:[50, 20, 100]}; this.actors.set('player', A); } return A; },
      posOf(){ return [0,0,0]; }, cellOf(){ return ''; }, refByKey(k){ return {key:k}; },
      parse(src){ const line=src.split('\\n')[1].trim(), m=/^(?:(\\w+)->)?(\\w+)/.exec(line); return {body:[{k:'call', line:2, ref:m[1]? m[1].toLowerCase() : null, fn:m[2].toLowerCase(), args:[], raw:line}]}; },
      fn(e, ctx){ this._asked={name:e.name, ref:e.ref, self:ctx.self}; return 12.5; },
      block(list, ctx){ this._ran={fn:list[0].fn, self:ctx.self}; this.log.push({script:ctx.run.script, kind:'do', text:'Enable ('+((ctx.self&&ctx.self.id)||'?')+')'}); return false; }};
    var WgPlayFight={_d:0, _panel:null, _best:false, difficulty(){ return this._d; }, setDifficulty(v){ this._d=Math.round(v); }, bestAttack(){ return this._best; }, setBestAttack(v){ this._best=!!v; }, stuck(){ return false; }, begin(){}};
    var WgTalk={_subs:false, open:false, subtitles(){ return !!this._subs; }, allTopics(){ return localStorage.getItem('wgTalkAllTopics')==='1'; }};`);
  w.HTMLCanvasElement.prototype.getContext = () => null;
  const P = w.WgPlay, M = w.WgMenus, O = w.WgPlayOptions;
  await M.load();
  const A = M.player();
  const sliders = {}; for (const id of ['p_sndvol', 'p_sndfx', 'p_musvol']) { const e = d.getElementById(id); e.oninput = () => { sliders[id] = +e.value; }; }

  // In the assembled page: after the quick keys, before 11_events.js.
  const order = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'ORDER'), 'utf8').split(/\r?\n/).map(l => l.trim());
  t.ok(order.indexOf('95_wg_play_options.js') > order.indexOf('95_wg_play_quick.js') && order.indexOf('95_wg_play_options.js') < order.indexOf('11_events.js'), 'assembled after the quick keys, before 11_events.js');

  // ---- what may open: nothing outside a started Play
  P.on = true; P.session = { started: true }; P._alwaysRun = false; P._held = { alwaysRun: false };
  t.ok(O.free(), 'Play running with nothing up: free');
  P.session.started = false; t.ok(!O.free() && !O.show(), 'before the start: no Options'); P.session.started = true;

  // ---- Menu Mode under something else (duet_plans/REVIEW.md 17)
  t.ok(M.blocked() === '', 'nothing in the way');
  w.WgVideo = { _cur: {} };
  t.ok(M.blocked() === 'video' && (await M.show()) === false && !M.open, 'no Menu Mode under a video');
  w.WgVideo._cur = null;
  w.WgPlayFight._panel = {};
  t.ok(M.blocked() === 'death' && (await M.toggle()) === false && !M.open, 'none beside the death panel');
  w.WgPlayFight._panel = null;
  M._msg = { text: 'Hi', buttons: ['Ok'] };
  t.ok(M.blocked() === 'message' && (await M.show()) === false, 'none under a script\'s message box');
  M.open = true; t.ok((await M.toggle()) === true && M.open, 'and its key does not shut Menu Mode under one either');
  M.open = false; M._msg = null;
  const tm = d.createElement('div'); tm.id = 'wgTalkMsg'; d.body.appendChild(tm);
  t.ok(M.blocked() === 'message', 'nor under the dialogue\'s message'); tm.remove();

  // ---- Options: the settings
  const v = O.values();
  t.ok(v.master === 80 && v.effects === 70 && v.music === 60, 'the volumes are the Preview\'s sliders: ' + J(v));
  t.ok(O.set('effects', 35) && sliders.p_sndfx === 35 && O.values().effects === 35, 'a volume moved here moves the Preview\'s slider');
  t.ok(O.set('master', 140) && O.values().master === 100, 'kept to 0..100');
  t.ok(O.set('difficulty', -250) && w.WgPlayFight.difficulty() === -100, 'the fight\'s difficulty, kept to -100..100');
  t.ok(O.set('alwaysRun', true) && P._alwaysRun && P._held.alwaysRun, 'Always Run, as its key turns it');
  t.ok(!O.values().bestAttack && O.set('bestAttack', true) && w.WgPlayFight.bestAttack() && O.values().bestAttack, 'Always Use Best Attack, the fight\'s');
  O.set('bestAttack', false);
  t.ok(O.set('subtitles', true) && w.WgTalk.subtitles(), 'Subtitles for the session');
  t.ok(O.set('allTopics', true) && w.WgTalk.allTopics(), 'the all topics switch is the dialogue window\'s');
  // Shuffled music (cs-ghidra/archive/r69_open_rows.md: the game picks each track afresh): off at first, kept in the browser for 63_wg_sound.js.
  t.ok(!O.values().musicShuffle && O.set('musicShuffle', true) && O.values().musicShuffle && w.localStorage.getItem('wgPlayMusicShuffle') === '1'
    && O.set('musicShuffle', false) && !O.values().musicShuffle, 'Shuffled music: off (the game\'s pick) at first, kept in the browser');
  t.ok(O.values().voice === 100 && O.set('voice', 40) && O.values().voice === 40 && w.localStorage.getItem('wgPlayVoiceVol') === '40', 'Voice: its own volume, kept in the browser');
  t.ok(O.values().footsteps === 65 && O.set('footsteps', 55) && O.values().footsteps === 55 && O.set('footsteps', -5) && O.values().footsteps === 0 && !('footVol' in w.WgWalk.st), 'Footsteps: Play\'s own volume, 65 at first, kept to 0..100, the Preview\'s left alone');
  t.ok(O.values().restSave && O.values().crosshair && O.set('restSave', false) && !O.quickSaveRest() && O.set('restSave', true), 'Quick save and the crosshair are on at first');
  // No crosshair in the third person, whatever Options says (r77 6); the first person shows it when Options has it on.
  {
    const hud = P._hud || (P._hud = d.createElement('div')), keepR = w.App.R, R = w.App.R = Object.assign({}, keepR || {}, { thirdDist: 200 });
    O.drawCross(); const third = hud.classList.contains('nox');
    R.thirdDist = 0; O.drawCross(); const first = hud.classList.contains('nox');
    O.set('crosshair', false); const off = hud.classList.contains('nox'); O.set('crosshair', true);
    t.ok(third && !first && off, 'the crosshair: hidden in the third person, shown in the first, hidden when Options turns it off: ' + J([third, first, off]));
    w.App.R = keepR;
  }
  t.ok(O.values().videoMaster === false && O.set('videoMaster', true) && O.videoMaster() && O.set('videoMaster', false) && !O.videoMaster(), 'Videos follow the Master volume: off at first, kept');
  t.ok(O.values().enchantTakeOff === false && O.set('enchantTakeOff', true) && O.enchantTakeOff() && w.localStorage.getItem('wgPlayEnchantTakeOff') === '1' && O.set('enchantTakeOff', false) && !O.enchantTakeOff(),
    'Enchanting takes a worn piece off: Play\'s fix, off (the game\'s way) at first, kept in the browser');
  t.ok(O.values().precipDepth === false && O.set('precipDepth', true) && O.precipDepth() && w.localStorage.getItem('wgPlayPrecipDepth') === '1' && O.set('precipDepth', false) && !O.precipDepth(),
    'Rain and snow behind walls: not the game\'s rule, off at first, kept in the browser (r77 7)');
  { let asked = 0; w.schedulePreview = () => { asked++; };
    t.ok(O.values().wideView === false && O.set('wideView', true) && O.wideView() && w.localStorage.getItem('wgPlayWideView') === '1' && asked === 1 && O.set('wideView', false) && !O.wideView(),
      'Wider view: not the game\'s, off at first, kept in the browser, and the scene is built again when it changes'); }
  t.ok(!O.set('nothing', 1), 'an unknown setting changes nothing');
  // View Distance (the game's Video page): the install's own until moved, then 2500 to 7168, kept in the browser.
  w.WgScripts.viewDistance = () => 4000;
  t.ok(O.viewDist() === null && O.values().viewDistance === 4000 && O.values().viewInstall, 'never moved: the install\'s distance');
  t.ok(O.set('viewDistance', 3000) && O.viewDist() === 3000 && !O.values().viewInstall && w.localStorage.getItem('wgPlayViewDist') === '3000', 'moved: its own, kept');
  t.ok(O.set('viewDistance', 100) && O.viewDist() === 2500 && O.set('viewDistance', 99999) && O.viewDist() === 7168, 'held to the game\'s limits');
  t.ok(O.set('viewInstall', true) && O.viewDist() === null && O.set('viewInstall', false) && O.viewDist() === 4000 && O.set('viewInstall', true), 'the switch goes back to the install\'s, and off takes what stands');

  // ---- Esc: the game's main menu (Static 2026-12-25), Shift+Esc Play's own
  O.begin();
  const key = (code, more) => { const e = new w.KeyboardEvent('keydown', Object.assign({ code, bubbles: true, cancelable: true }, more || {})); w.dispatchEvent(e); return e; };
  const btn = k => d.querySelector('[data-dlg=MenuOptions] [data-main=' + k + ']');
  key('Escape', { shiftKey: true });
  t.ok(!O.mainShown() && !O.shown(), 'Shift+Esc opens nothing here (it lets the mouse go)');
  key('Escape');
  t.ok(O.mainShown() && !O.shown() && M.holds(), 'Esc opens the main menu, not Options, and the world holds');
  t.ok(J([...d.querySelectorAll('[data-dlg=MenuOptions] [data-main]')].map(b => b.dataset.main)) === '["return","new","save","load","options","exit"]', 'its buttons are the game\'s: no Credits in a game');
  t.ok(btn('save').disabled && btn('load').disabled && !btn('options').disabled && !btn('exit').disabled, 'Save and Load are shown but not usable: Play keeps no saves yet');
  t.ok(M.blocked() === 'main' && !(await M.show()), 'Menu Mode does not open over it');
  key('Escape');
  t.ok(!O.mainShown(), 'Esc again closes it');
  key('Escape'); btn('return').click();
  t.ok(!O.mainShown(), 'Return closes it');
  // Options from the main menu, and back.
  key('Escape'); btn('options').click();
  t.ok(O.shown() && !O.mainShown() && M.holds(), 'Options opens from the main menu');
  const box = d.querySelector('[data-dlg=MenuPrefs]');
  t.ok(box && box.querySelector('[data-opt=difficulty]') && box.querySelector('[data-opt=bestAttack]').textContent === 'Off' && box.querySelector('[data-opt=subtitles]').textContent === 'On', 'its first page, the game\'s Preferences, shows what is set');
  t.ok([...box.querySelectorAll('[data-opt]')].map(e => e.dataset.opt).join() === 'difficulty,helpDelay,menuAlpha,aiDistance,restSave,bestAttack,subtitles,crosshair', 'in the game\'s order (r73 5.1: the three sliders under the difficulty)');
  const df = box.querySelector('[data-opt=difficulty]');
  df.value = '135'; df.oninput();
  t.ok(w.WgPlayFight.difficulty() === 50 && df.max === '180' && /\(50\)$/.test(df.previousSibling.textContent), 'the difficulty slider runs 0 to 180 and shows the value: ' + df.previousSibling.textContent);
  t.ok(M.blocked() === 'options' && !(await M.show()), 'Menu Mode does not open over it');
  key('Escape');
  t.ok(!O.shown() && O.mainShown(), 'Esc in Options goes back to the main menu');
  btn('options').click();
  d.querySelector('[data-dlg=MenuPrefs] [data-page=audio]').click();
  t.ok([...d.querySelectorAll('[data-dlg=MenuPrefs] input[type=range]')].map(e => e.dataset.opt).join() === 'master,voice,effects,footsteps,music', 'Options: the game\'s five sound sliders, in its order');
  d.querySelector('[data-dlg=MenuPrefs] [data-page=video]').click();
  { const r = d.querySelector('[data-dlg=MenuPrefs] [data-opt=viewDistance]');
    t.ok(r && r.max === '4668' && r.value === '1500' && r.getAttribute('aria-label') === 'View Distance', 'Video: the slider runs 0 to 4668 over 2500: ' + (r && [r.max, r.value]));
    r.value = '4668'; r.oninput(); t.ok(O.viewDist() === 7168, 'its far end is 7168'); O.set('viewInstall', true);
    d.querySelector('[data-dlg=MenuPrefs] [data-page=audio]').click(); }
  d.querySelector('[data-dlg=MenuPrefs] [data-el=MenuPrefs_Okbutton]').click();
  t.ok(!O.shown() && O.mainShown(), 'so does its OK');
  btn('options').click();
  t.ok(d.querySelector('[data-dlg=MenuPrefs] [data-opt=master]'), 'the page used last opens first');
  key('Escape'); O._page = 'prefs';
  // Exit and New ask first.
  let left = 0; P.leave = () => { left++; };
  btn('exit').click();
  t.ok(O.askShown() && !left, 'Exit asks first');
  key('Escape');
  t.ok(O.askShown() && O.mainShown() && !left, 'Esc does nothing to a question');
  d.querySelector('[data-el=MenuOptions_ask_no]').click();
  t.ok(!O.askShown() && O.mainShown() && !left, 'No: the main menu stays');
  btn('exit').click(); d.querySelector('[data-el=MenuOptions_ask_yes]').click();
  t.ok(left === 1 && !O.mainShown() && !O.askShown(), 'Yes leaves Play');
  delete P.leave;
  let fresh = 0; w.WgChargen = { newGame() { fresh++; } };
  key('Escape'); btn('new').click(); d.querySelector('[data-el=MenuOptions_ask_no]').click();
  t.ok(!fresh && O.mainShown(), 'New asks first, and No keeps the game');
  btn('new').click(); d.querySelector('[data-el=MenuOptions_ask_yes]').click();
  t.ok(fresh === 1 && !O.mainShown(), 'Yes starts a new game');
  delete w.WgChargen;
  M.open = true; key('Escape');
  t.ok(O.mainShown() && !btn('save') && btn('return'), 'over Menu Mode, Esc opens the main menu, without Save');
  key('Escape'); t.ok(!O.mainShown() && M.open, 'and Esc again goes back to the windows'); M.open = false;
  M.dialog('MenuContents', 'Chest', []); key('Escape'); t.ok(O.mainShown() && !!d.querySelector('[data-dlg=MenuContents]'), 'the same over a container, which stays');
  key('Escape'); M.undialog('MenuContents');
  M.dialog('MenuRestWait', '', []); key('Escape'); t.ok(!O.mainShown(), 'the rest window turns Esc away'); M.undialog('MenuRestWait');
  M._cont = { share: true }; M.dialog('MenuContents', 'Mia', []); key('Escape'); t.ok(!O.mainShown(), 'and so do a companion\'s things'); M.undialog('MenuContents'); M._cont = null;
  w.WgTalk.open = true; key('Escape'); t.ok(!O.mainShown(), 'and a dialogue'); w.WgTalk.open = false;
  // The first main menu, after the logos: menu_morrowind.tga behind its buttons.
  { const wasOn = P.on, wasArt = P.art, wasCard = P.card, wasLeave = P.leave; P.on = true;
    const asked = []; P.art = f => { asked.push(f); return f.endsWith('.tga') ? 'data:image/png;base64,AA' : null; };
    let carded = 0, out = 0; P.card = () => { carded++; }; P.leave = () => { out++; };
    t.ok(O.title() === true && O.titleShown() && O.title() === false, 'the first main menu opens once');
    const tb = k => d.querySelector('#wgPlayTitle [data-main=' + k + ']');
    t.ok([...d.querySelectorAll('#wgPlayTitle [data-main]')].map(b => b.dataset.main).join() === 'new,load,options,start,credits,exit', 'its buttons: the game\'s before a game, and Start');
    await new Promise(r => setTimeout(r, 0));
    const im = d.querySelector('#wgPlayTitle > img');
    t.ok(asked.includes('textures/menu_newgame.tga') && asked.includes('textures/menu_newgame_over.tga') && asked.includes('textures/menu_exitgame_pressed.tga') && tb('new').querySelector('img').style.height === '50px', 'the buttons\' pictures by the game\'s names');
    t.ok(asked[0] === 'textures/menu_morrowind.tga' && im.src.startsWith('data:image/png') && im.style.display === 'block', 'the menu logo behind it: ' + asked.join());
    t.ok(tb('new').disabled && tb('credits').disabled === false, 'New off without character creation');
    tb('start').click();
    t.ok(carded === 1 && !O.titleShown(), 'Start shows the start form');
    O.title(); tb('options').click();
    t.ok(O.shown() && O.titleShown(), 'Options opens over the splash');
    d.querySelector('[data-dlg=MenuPrefs] [data-el=MenuPrefs_Okbutton]').click();
    t.ok(!O.shown() && O.titleShown() && tb('options').parentNode.style.visibility === '', 'and goes back to the first menu');
    const played = []; w.WgVideo.play = async (n, o) => { played.push([n, o.esc]); }; w.WgVideo.nameOf = (slot) => (slot === 'credits' ? 'mw_credits.bik' : '');
    tb('credits').click(); await new Promise(r => setTimeout(r, 0));
    t.ok(J(played) === '[["mw_credits.bik",true]]' && O.titleShown(), 'Credits plays mw_credits.bik over it: ' + J(played));
    delete w.WgVideo.play; delete w.WgVideo.nameOf;
    tb('exit').click();
    t.ok(O.askShown() && !out, 'Exit asks here too');
    d.querySelector('[data-el=MenuOptions_ask_yes]').click();
    t.ok(out === 1 && !O.titleShown(), 'Exit leaves Play');
    O.title(); O.begin();
    t.ok(!O.titleShown(), 'a game starting shuts it');
    P.on = wasOn; P.art = wasArt; P.card = wasCard; P.leave = wasLeave; }
  w.WgVideo._cur = {}; key('Escape'); t.ok(!O.mainShown(), 'no main menu over a video'); w.WgVideo._cur = null;

  // ---- the console
  key('Backquote');
  t.ok(O._con && M.holds() && M.blocked() === 'console', 'the key left of 1 opens the console; the world holds and Menu Mode waits');
  t.ok(!O.show() && !O.main(), 'no Options or main menu over the console');
  let out = O.run('player->GetHealth');
  t.ok(w.WgScripts._asked.name === 'gethealth' && w.WgScripts._asked.ref === 'player' && out.some(l => l.text === 'GetHealth >> 12.50'), 'a function that answers prints its value: ' + J(out));
  O.pick({ obj: { id: 'Fargoth', refKey: 'r1' } });
  t.ok(d.querySelector('[data-el=MenuConsole_selected]').textContent === 'Fargoth', 'the picked object is named at the top');
  out = O.run('Enable');
  t.ok(w.WgScripts._ran.fn === 'enable' && w.WgScripts._ran.self.key === 'r1' && out.some(l => l.text === 'Enable (Fargoth)'), 'a line runs with the picked object as its reference, and its log line is shown');
  w.WgScripts.fn = () => 1;
  t.ok(O.run('GetAttacked').some(l => l.text === 'GetAttacked >> 1'), 'one the game prints whole');
  out = O.run('tcb');
  t.ok(out.length === 1 && /console command Play does not run yet/.test(out[0].text) && out[0].kind === 'error', 'a console-only command Play lacks says it is not run');
  // FixMe: out of what holds the player to the nearest free spot (128 units off, ahead first, then right, behind, left; 0x45d490).
  { const R = w.App.R, keep = {}; for (const k of ['_eye', '_floorAt', '_blocked', '_moveEye', 'walkSt']) keep[k] = R[k];
    let eye = [0, 0, 116];
    Object.assign(R, { _eye: () => eye.slice(), _floorAt: () => 0, _blocked: (e) => Math.hypot(e[0], e[1]) < 100, _moveEye(d) { eye = eye.map((x, i) => x + d[i]); }, walkSt: {} });
    const wasWalk = w.WALK; w.WALK = { eye: 116, step: 34, radius: 29 };
    out = O.run('fixme');
    t.ok(Math.round(eye[0]) === 0 && Math.round(eye[1]) === 128 && eye[2] === 116 && /FixMe: moved 128 units/.test(out[0].text), 'FixMe moves the player 128 units ahead: ' + J([eye, out]));
    eye = [0, 0, 116]; O.run('fixme');
    t.ok(Math.round(eye[0]) === 128 && Math.round(eye[1]) === 0, 'the next call to its right: ' + J(eye));
    eye = [0, 0, 116]; R._blocked = () => true; out = O.run('fixme');
    t.ok(eye[0] === 0 && /no side is free/.test(out[0].text), 'with no side free nothing moves');
    Object.assign(R, keep); w.WALK = wasWalk; }
  // ToggleCollision (0x118, r73 5.2): off, the speeds zeroed and the player left where it is; on again, the player put on the
  // ground (the floor under it, else the land above it) and every other actor too (73_wg_scripts.js `groundAll`).
  { const R = w.App.R, keep = {}; for (const k of ['_eye', '_floorAt', '_moveEye', 'walkSt', 'fly', 'noclip', 'groundZ']) keep[k] = R[k];
    let eye = [0, 0, 616], downs = 0;
    Object.assign(R, { _eye: () => eye.slice(), _floorAt: () => 100, _moveEye(d) { eye = eye.map((x, i) => x + d[i]); }, groundZ: () => 50,
      walkSt: { vz: -300, ground: false, mom: [5, 5], z0: 700 }, fly: { vel: [10, 20, 30] }, noclip: false });
    const wasWalk = w.WALK, wasDown = w.WgScripts.groundAll; w.WALK = { eye: 116, step: 34 }; w.WgScripts.groundAll = () => { downs++; return 0; };
    out = O.run('tcl');
    t.ok(R.noclip && out[0].text === 'Collision -> Off' && J(R.fly.vel) === '[0,0,0]' && R.walkSt.vz === 0 && R.walkSt.mom === null && R.walkSt.z0 === null
      && eye[2] === 616 && downs === 0, 'tcl: collision off, the speeds zeroed, the player left in the air: ' + J([R.walkSt, eye]));
    out = O.run('ToggleCollision');
    t.ok(!R.noclip && out[0].text === 'Collision -> On' && eye[2] === 216 && R.walkSt.ground === true && downs === 1,
      'on again: the player stands on the floor under it, and everyone else is put down: ' + J([eye, downs]));
    R.groundZ = () => 900; O.run('tcl'); O.run('tcl');
    t.ok(eye[2] === 1016 && downs === 2, 'under the land: up onto it: ' + J(eye));
    Object.assign(R, keep); w.WALK = wasWalk; w.WgScripts.groundAll = wasDown; }
  // ToggleMenus (0x11e, 0x583e24, r73 5.2): every window, the HUD, the tooltips and the cursor hidden, a dialogue shut and the
  // console with them; opening the console brings them back.
  { if (!P._hud) P._hud = d.createElement('div');
    const tip = M.tipEl(); tip.hidden = false;
    let shut = 0; const wasTalk = { open: w.WgTalk.open, close: w.WgTalk.close };
    w.WgTalk.open = true; w.WgTalk.close = () => { shut++; w.WgTalk.open = false; };
    out = O.run('tm');
    t.ok(out.some(l => l.text === 'Menus -> Off') && O._tm && d.body.classList.contains('wg-tm') && shut === 1 && tip.hidden && !O._con && !M.holds(),
      'tm hides the menus (the page\'s wg-tm), shuts the dialogue, the tooltip and the console: ' + J(out));
    P.styles(); const css = (d.getElementById('wgPlayCss') || {}).textContent || '';
    t.ok((/body\.wg-tm #vpwrap>:not\(#gl\)/.test(css) && /body\.wg-tm #wgTip/.test(css) && /body\.wg-tm #vpwrap \*\{cursor:none/.test(css)),
      'its rules hide every window in the view, the tooltip and the cursor');
    key('Backquote');
    t.ok(O._con && !O._tm && !d.body.classList.contains('wg-tm') && O._out.some(l => l.text === 'Menus -> Off'), 'the console opened brings them back');
    O.run('tm'); t.ok(O._tm && !O._con, 'tm again hides them');
    O.end(); t.ok(!O._tm && !d.body.classList.contains('wg-tm'), 'leaving Play shows them again');
    O.begin(); key('Backquote'); O.pick({ obj: { id: 'Fargoth', refKey: 'r1' } });
    Object.assign(w.WgTalk, wasTalk); }
  t.ok(O._con, 'the console is up again');
  // ---- the console-only commands Play runs
  t.ok(J(O.words('player->coe -2, 3')) === J(['coe', '-2', '3']) && J(O.words('COC "Balmora, Caius Cosades\' House"')) === J(['coc', "Balmora, Caius Cosades' House"]),
    'the words of a line: the ref taken off, a quoted name whole, commas dropped');
  const wasOn = P.on; P.on = false;
  out = O.run('coc "Balmora"'); P.on = wasOn;
  t.ok(out.length === 1 && /Only in a Play session/.test(out[0].text) && out[0].kind === 'error', 'coc outside a Play session says so: ' + J(out));
  out = O.run('tgm'); t.ok(w.WgScripts.god === true && out[0].text === 'God Mode -> On', 'tgm turns god mode on: ' + J(out));
  out = O.run('ToggleGodMode'); t.ok(w.WgScripts.god === false && out[0].text === 'God Mode -> Off', 'ToggleGodMode turns it off');
  out = O.run('tai'); t.ok(w.WgScripts.aiOff === true && out[0].text === 'AI -> Off', 'tai holds the AI: ' + J(out));
  O.run('tai'); t.ok(w.WgScripts.aiOff === false, 'tai again lets it go');
  out = O.run('help'); t.ok(/coc, .*tgm/.test(out[0].text), 'help lists the commands Play runs: ' + J(out));
  w.WgScripts.state = { globals: new Map([['gamehour', { name: 'GameHour', kind: 'f', v: 9.5 }], ['day', { name: 'Day', kind: 's', v: 16 }]]) };
  w.WgScripts.globalRun = new Map([['main', { script: 'Main', locals: new Map() }]]);
  out = O.run('sv'); t.ok(out.map(l => l.text).join('|') === '--- Globals|GameHour = 9.5000|Day = 16|--- Global scripts|No variables in script Main', 'sv on an object with no script lists the globals: ' + J(out));
  w.WgScripts.inst.set('r1', { script: 'FargothScript', locals: new Map([['state', { kind: 's', v: 2 }], ['timer', { kind: 'f', v: 0.5 }]]) });
  out = O.run('sv'); t.ok(out.map(l => l.text).join('|') === 'FargothScript->state = 2|FargothScript->timer = 0.5000', 'sv lists its script\'s locals: ' + J(out));
  out = O.run('show timer'); t.ok(out[0].text === 'FargothScript->timer = 0.5000', 'show prints one: ' + J(out));
  w.WgScripts.actors.set('r1', { key: 'r1', id: 'Fargoth', t: { key: 'r1' }, enemies: [{ player: true }, { id: 'rat' }] });
  out = O.run('st'); t.ok(out.map(l => l.text).join() === 'player,rat', 'st lists whom it fights: ' + J(out));
  w.WgScripts.actors.delete('r1');
  w.WgScripts.inst.delete('r1');
  // In a session: coc names a room, coe a square; both go through goCell with where to stand.
  const gone = [];
  const keep = { on: P.on, session: P.session, goCell: P.goCell, resolveName: P.resolveName };
  P.on = true; P.session = { started: true }; P.goCell = (to, arrive) => { gone.push({ to, pre: arrive(null) }); gone[gone.length - 1].arrive = arrive; return Promise.resolve(true); };
  P.resolveName = (n) => (n.toLowerCase() === 'balmora, guild of mages' ? 'int:Balmora, Guild of Mages' : n === 'Balmora' ? '-3,-2' : null);
  out = O.run('coc "Balmora, Guild of Mages"');
  t.ok(gone.length === 1 && gone[0].to.kind === 'int' && gone[0].to.name === 'Balmora, Guild of Mages' && gone[0].pre === null && !O._con, 'coc to a room loads it, standing found after the load, the console shut: ' + J(gone));
  const room = { cells: [{ refs: [{ pos: [0, 0, 0] }, { pos: [200, 0, 0] }, { pos: [400, 0, 0], door: { pos: [1, 2, 3] } }, { id: 'DoorMarker', pos: [300, 20, 5] }] }] };
  const inRoom = gone[0].arrive(room);
  t.ok(J(inRoom) === J({ pos: [300, 20, 5], rot: 0 }), 'in the room: at its first DoorMarker, facing north: ' + J(inRoom));
  t.ok(J(O.inside({ cells: [{ refs: [{ pos: [0, 0, 0] }, { pos: [100, 50, 10] }] }] }).pos) === J([0, 0, 0]), 'a room with none: at its first reference');
  key('Backquote');
  O.run('coe -2 3');
  t.ok(gone.length === 2 && gone[1].to.kind === 'ext' && gone[1].to.x === -2 && gone[1].to.y === 3 && J(gone[1].pre.pos) === J([-12288, 28672, null]), 'coe goes to the middle of that square, on the land: ' + J(gone[1]));
  key('Backquote');
  O.run('coc Balmora'); t.ok(gone.length === 3 && gone[2].to.kind === 'ext' && gone[2].to.x === -3, 'coc with an exterior\'s name goes to its square');
  key('Backquote');
  out = O.run('coc Nowhere'); t.ok(/No cell named Nowhere/.test(out[0].text) && gone.length === 3, 'an unknown cell is said, nothing loads');
  out = O.run('coe x 1'); t.ok(/needs a cell/.test(out[0].text), 'coe needs two numbers');
  Object.assign(P, keep);
  t.ok(O.run('   ').length === 0, 'an empty line runs nothing');
  O.pick(null); t.ok(O._sel === null, 'a click on nothing drops the pick');
  key('Backquote');
  t.ok(!O._con && !M.holds(), 'the same key closes it');

  // ---- the HUD: the active-effects row
  A._mg = [{ e: 14 }];
  A.spells = new Set(['shield']);
  const fx = P.effects(A);
  t.ok(J(fx.map(x => x.id).sort()) === '[14,3]' && fx.find(x => x.id === 3).icon === 'icons/s\\tx_s_shield.dds' && fx.find(x => x.id === 14).name === 'Fire Damage',
    'what is cast on the player and its abilities\' effects, with their icons and names: ' + J(fx));
  t.ok(J(P.effects(null)) === '[]', 'no player, no row');

  // ---- the HUD: the target's health bar
  const B = { key: 'r1', hp: 25, max: [100, 0, 0] };
  P.noteFoe(B);
  const at = P._foe.at;
  let b = P.foeBar(at + 1000);
  t.ok(b && b.frac === 0.25 && b.alpha === 1, 'struck: its health shows in full for fNPCHealthBarTime: ' + J(b));
  b = P.foeBar(at + 3000);
  t.ok(b && Math.abs(b.alpha - 0.75) < 1e-9, 'the last fNPCHealthBarFade seconds of it fade to half: ' + J(b));
  t.ok(P.foeBar(at + 4001) === null && P._foe === null, 'and it is gone at fNPCHealthBarTime');
  P.noteFoe(A); t.ok(P._foe === null, 'the player is no target of its own');
  P.noteFoe(B); B.hp = -3; t.ok(P.foeBar(P._foe.at).frac === 0, 'a dead target\'s bar is empty');

  O.end(); P.on = false;
  t.ok(!O._con && !O.shown() && !O.mainShown() && !O._kd, 'leaving Play closes them all and stops listening');
};
