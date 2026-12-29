/* Play's character creation (src/95_wg_play_chargen.js, PLAY_PLAN.md P4): the class quiz's scoring
   (cs-ghidra/archive/r50_play_research.md 3.4), the numbers a new character gets (3.3), the Morrowind.ini questions and the
   menus' element names (cs-ghidra/archive/r46_tables.md Table A), driven through the menus. */
'use strict';
const { page } = require('./harness');

const skill = (i, spec) => [String(i), { id: String(i), attr: 0, spec }];
const DATA = () => ({
  items: { common_shirt_01: { t: 'CLOT', id: 'common_shirt_01', n: 'Shirt', st: 2, w: 1, v: 1 } },
  ench: {}, factions: {},
  spells: {
    gift: { id: 'gift', n: 'Gift', type: 1, fx: [[84, -1, -1, 0, 0, 0, 5, 5], [79, -1, 3, 0, 0, 0, 25, 25]] },
    spark: { id: 'spark', n: 'Spark', type: 0, flags: 2, cost: 5, fx: [[14, -1, -1, 2, 0, 1, 1, 1]] },
    dear: { id: 'dear', n: 'Dear', type: 0, flags: 2, cost: 500, fx: [[14, -1, -1, 2, 0, 1, 1, 1]] },
    plain: { id: 'plain', n: 'Plain', type: 0, flags: 0, cost: 1, fx: [[14, -1, -1, 0, 0, 1, 1, 1]] },
  },
  effects: { 14: { id: '14', school: 2, cost: 1 } },
  races: {
    elf: { id: 'Elf', n: 'Elf', playable: true, attr: [[40, 30], [50, 50], [30, 30], [40, 40], [50, 50], [30, 30], [30, 30], [40, 40]], skills: [[10, 10], [0, 5]], spells: [], wt: [1, 0.9] },
    ape: { id: 'Ape', n: 'Ape', playable: true, attr: [], skills: [] },
    ghost: { id: 'Ghost', n: 'Ghost', playable: false },
  },
  classes: {
    warrior: { id: 'Warrior', n: 'Warrior', playable: true, spec: 0, fav: [0, 5], major: [0, 1, 2, 3, 4], minor: [5, 6, 7, 8, 9], desc: 'W' },
    mage: { id: 'Mage', n: 'Mage', playable: true, spec: 1, fav: [1, 2], major: [10, 11, 12, 13, 14], minor: [15, 16, 17, 18, 19], desc: 'M' },
  },
  signs: { b: { id: 'B', n: 'Beta', spells: ['gift'] }, a: { id: 'A', n: 'alpha', spells: [] } },
  skills: Object.fromEntries(Array.from({ length: 27 }, (_, i) => skill(i, i < 9 ? 0 : i < 18 ? 1 : 2))),
  heads: {
    h1: { id: 'b_n_elf_m_head_01', race: 'Elf', part: 0, female: false, playable: true, vampire: false },
    h1v: { id: 'b_v_elf_m_head_01', race: 'Elf', part: 0, female: false, playable: true, vampire: true },
    h2: { id: 'b_n_elf_f_head_01', race: 'Elf', part: 0, female: true, playable: true, vampire: false },
    hr: { id: 'b_n_elf_m_hair_01', race: 'Elf', part: 1, female: false, playable: true, vampire: false },
  },
  player: { player: { id: 'player', items: [['common_shirt_01', 1]] } },
  gmst: { fpcbasemagickamult: 1, iautospellattskillmin: 70, fautopcspellchance: 50, iautopcspellmax: 100, swarrior: 'Warrior', smage: 'Mage' }, effectNames: [],
});
const INI = Array.from({ length: 10 }, (_, i) => `[Question ${i + 1}]\r\nQuestion=Q${i + 1}?\r\nAnswerOne=fight\r\nAnswerTwo=magic\r\nAnswerThree=steal\r\nSound=Vo\\x.wav\r\n`).join('\r\n');

module.exports = async (t) => {
  const J = JSON.stringify;
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play_chargen.js'], html: '<div id="vpwrap"></div>',
    engine: (c) => (c === 'play_data' ? JSON.stringify(DATA()) : {}) });
  w.eval(`var WgWalk={st:{encumbrance:0}};
    var WgPlay={on:true, session:null, say(){}};
    var WgScripts={actors:new Map(), weapons:new Map(), state:{}, controlsOff:false, actorOf(){ let A=this.actors.get('player'); if(!A){ A={attr:[30,30,30,30,30,30,30,30], items:new Map(), equipped:new Set()}; this.actors.set('player', A); } return A; }};`);
  w.VFS = { read: async (p) => (p === 'Morrowind.ini' ? new w.TextEncoder().encode(INI) : null) };
  w.TextDecoder = TextDecoder;
  const C = w.WgChargen, M = w.WgMenus;
  await M.load();

  // ---- the quiz: ten answers, the first rule that matches
  const table = [[8, 1, 1, 'Warrior'], [1, 8, 1, 'Mage'], [1, 1, 8, 'Thief'], [7, 2, 1, 'Warrior'], [6, 3, 1, 'Barbarian'], [6, 1, 3, 'Crusader'], [6, 2, 2, 'Knight'],
    [5, 2, 3, 'Scout'], [5, 3, 2, 'Archer'], [4, 3, 3, 'Rogue'], [2, 7, 1, 'Mage'], [2, 6, 2, 'Sorcerer'], [3, 6, 1, 'Healer'], [1, 6, 3, 'Battlemage'], [2, 5, 3, 'Witchhunter'],
    [3, 4, 3, 'Spellsword'], [2, 1, 7, 'Thief'], [3, 1, 6, 'Agent'], [1, 3, 6, 'Assassin'], [2, 2, 6, 'Acrobat'], [2, 3, 5, 'Monk'], [3, 2, 5, 'Pilgrim'], [3, 3, 4, 'Warrior']];
  for (const [c, m, s, want] of table) t.ok(C.quizClass(c, m, s) === want, `quiz ${c}/${m}/${s} is ${want}, got ${C.quizClass(c, m, s)}`);
  const all = new Set();
  for (let c = 0; c <= 10; c++) for (let m = 0; m <= 10 - c; m++) all.add(C.quizClass(c, m, 10 - c - m));
  t.ok(!all.has('Bard'), 'Bard never comes out');
  const q = C.parseQuiz(INI);
  t.ok(q && q.length === 10 && q[9].q === 'Q10?' && J(q[0].answers) === '["fight","magic","steal"]' && q[0].sound === 'Vo\\x.wav', 'the ten questions read');
  t.ok(C.parseQuiz('[Question 1]\nQuestion=a') === null, 'a partial set is refused');

  // ---- lists
  t.ok(J(C.races(M.D).map(r => r.id)) === '["Ape","Elf"]', 'playable races by name');
  t.ok(J(C.signs(M.D).map(r => r.id)) === '["A","B"]', 'every birthsign, by name without case');
  t.ok(J(C.parts(M.D, 'elf', false, 0)) === '["b_n_elf_m_head_01","b_v_elf_m_head_01"]', 'a playable vampire head is offered, not the other sex\'s (r70, 0x60aeb0)');
  {
    // r70: load order kept (no sort by id); a replaced part keeps its place (0x4c0d34), a new one goes at the end
    // (0x4c0cee, 0x4f1a40); vampire and first-person-named parts offered if playable; a part not playable left out.
    const p = (id, order, more) => [id.toLowerCase(), Object.assign({ id, race: 'Elf', part: 0, female: false, playable: true, vampire: false, order }, more)];
    const D = { heads: Object.fromEntries([
      p('Z_head', 0), p('a_head_replaced', 1), p('b_v_head', 2, { vampire: true }), p('c_head_1st', 3), p('m_shut', 4, { playable: false }),
      p('a_new_head', 5), p('hair_x', 6, { part: 1 }),
    ].sort((a, b) => a[0].localeCompare(b[0]))) };
    t.ok(J(C.parts(D, 'Elf', false, 0)) === '["Z_head","a_head_replaced","b_v_head","c_head_1st","a_new_head"]', 'heads in load order: ' + J(C.parts(D, 'Elf', false, 0)));
    t.ok(J(C.parts(D, 'elf', false, 1)) === '["hair_x"]' && J(C.parts(D, 'elf', true, 0)) === '[]', 'hair by part, sex kept');
  }

  // ---- the numbers (3.3): female Elf warrior under the sign with Fortify Maximum Magicka and Agility
  const r = C.compute({ race: 'elf', female: true, cls: M.rec('classes', 'warrior'), sign: 'b' });
  t.ok(J(r.attr) === '[40,50,30,65,50,40,30,40]', 'race by sex, +10 favored, the ability\'s Fortify: ' + J(r.attr));
  t.ok(r.skills[0] === 40 && r.skills[5] === 20 && r.skills[10] === 15 && r.skills[9] === 15 && r.skills[20] === 5, 'major, minor, other, specialization, race: ' + J(r.skills));
  t.ok(r.hp === 40 && r.mp === 75 && r.fp === 175, 'health (Str+End)/2, magicka Int x (1 + 0.1 x 5), fatigue: ' + J([r.hp, r.mp, r.fp]));
  t.ok(J(r.spells) === '[]', 'no start spell under iAutoSpellAttSkillMin\'s cast chance');
  const good = C.startSpells(M.D, { attr: new Array(8).fill(50), skills: new Array(27).fill(60), mp: 100, known: [] });
  t.ok(J(good) === '["spark"]', 'start spells: flagged, affordable, castable: ' + J(good));

  // ---- through the menus
  const q1 = (el) => d.querySelector('[data-el="' + el + '"]');
  const click = (el) => q1(el).dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  C.c = { name: '', race: '', female: false, head: '', hair: '', cls: null, sign: '' };
  C.script('disableplayerfighting'); C.script('disableplayerjumping');
  t.ok(C.blocked('fighting') && C.off.has('jumping'), 'turned off');
  C.script('enableplayerfighting');
  t.ok(!C.blocked('fighting'), 'and on');
  M.allowed.inventory = false; C.script('enableinventorymenu');
  t.ok(M.allowed.inventory, 'the inventory allowed');

  await C.script('enablenamemenu');
  t.ok(M.holds() && q1('MenuName') && q1('MenuName_NameSpace') && q1('MenuName_OkNextbutton'), 'the name menu holds the world');
  click('MenuName_OkNextbutton');
  t.ok(C.menu === 'name', 'an empty name is not taken');
  q1('MenuName_NameSpace').value = 'Ada'; click('MenuName_OkNextbutton');
  const A = M.player();
  t.ok(A.name === 'Ada' && !M.holds(), 'named, and gone');
  // The records still being read: the name is asked at once, another menu says that it comes.
  {
    const D = M.D, load = M.load; let there; M.D = null; M.load = () => new Promise(r => { there = () => { M.D = D; r(D); }; });
    C.script('enablenamemenu'); t.ok(q1('MenuName'), 'the name menu waits for nothing');
    C.close(); const race = C.script('enableracemenu');
    t.ok(M.holds() && !q1('MenuRaceSex') && /Loading/.test(d.querySelector('[data-dlg="chargen"]').textContent), 'the race menu says that it loads');
    there(); await race; t.ok(q1('MenuRaceSex'), 'and comes'); C.close(); M.load = load;
  }

  await C.script('enableracemenu');
  for (const el of ['MenuRaceSex', 'MenuRaceSex_RaceList', 'MenuRaceSex_ChangeSexbuttonForward', 'MenuRaceSex_ChangeFacebuttonBack', 'MenuRaceSex_ChangeHairbuttonForward', 'MenuRaceSex_Skills', 'MenuRaceSex_Specials', 'MenuRaceSex_Okbutton']) t.ok(q1(el), el);
  d.querySelector('[data-id="elf"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  click('MenuRaceSex_ChangeSexbuttonForward');
  t.ok(A.sex === 'f' && A.head === 'b_n_elf_f_head_01', 'sex changed, a head of that sex: ' + A.head);
  // The head: the head's and the hair's meshes together, level, turned by the slider, given back when the menu goes.
  {
    const log = [], elf = Object.values(M.D.heads).find(h => h.id === A.head); M.D.heads[A.head.toLowerCase()] = elf; elf.model = 'b\\elf_head.nif';
    w.eval('var App={R:null}; var loadMeshes=null;');
    w.App.R = { thumbBegin: p => { log.push('begin ' + p.length); return { batches: [] }; }, thumbDraw: (h, a, n, o) => { log.push('draw ' + a.toFixed(2) + ' ' + o.el); return null; }, thumbEnd: () => log.push('end') };
    w.loadMeshes = async l => { log.push(l.map(x => x.path).join()); return l.map(() => ({ parts: [{ pos: [-4, -8, -11, 4, 6, 7] }] })); };
    C.show('race'); await new Promise(r => setTimeout(r, 5));
    q1('MenuRaceSex_Slider').value = 50; q1('MenuRaceSex_Slider').oninput();
    t.ok(log[0].startsWith('Meshes\\b\\elf_head.nif') && /^begin [12]$/.test(log[1]) && log[2] === 'draw -0.94 0' && log[3] === 'draw -1.57 0', 'the head drawn and turned: ' + J(log));
    t.ok(C._head.h.c.join() === '0,-1,-2', 'framed on the head');
    t.ok(C._head.h.rz === 9 && C._head.h.rxy > 8, 'and the whole of it fits, however it is turned');
    const f = C.headFrame([{ pos: [-4, -8, -11, 4, 6, 7] }], [{ pos: [-4, -8, -60, 4, 6, 12] }]);
    t.ok(f.c[2] === -4 && f.rz === 16, 'a crest above it fits, hair to the waist does not make it small: ' + J(f));
    C._logHead = log;
  }
  click('MenuRaceSex_Okbutton');
  t.ok(A.race === 'Elf' && !C.menu && !C._head && C._logHead.pop() === 'end', 'the race taken, the head given back');

  await C.script('enableclassmenu');
  for (const el of ['MenuClassChoice_Questionbutton', 'MenuClassChoice_PickClassbutton', 'MenuClassChoice_CreateClassbutton']) t.ok(q1(el), el);
  await C.startQuiz();
  for (let i = 0; i < 10; i++) {
    t.ok(q1('MenuQuestionAnswer_question').textContent === 'Q' + (i + 1) + '?', 'question ' + (i + 1));
    d.querySelector('[data-answer="1"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  }
  t.ok(q1('MenuClassMessage_class').textContent === 'Mage', 'ten magic answers make a Mage');
  click('MenuClassMessage_cancel_button');
  click('MenuClassChoice_PickClassbutton');
  d.querySelector('[data-id="Warrior"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  click('MenuChooseClass_Okbutton');
  t.ok(A.cls === 'Warrior' && !C.menu, 'a class picked');

  C.show('create');
  for (const el of ['MenuCreateClass_Classname', 'MenuCreateClass_AttributeOne', 'MenuCreateClass_MajorSkillFive', 'MenuCreateClass_MinorSkillOne', 'MenuCreateClass_Special']) t.ok(q1(el), el);
  C.close();
  const base = { name: 'x', spec: 0, fav: [0, 1], major: [0, 1, 2, 3, 4], minor: [5, 6, 7, 8, 9] };
  t.ok(C.customProblem(base) === '' && C.customProblem(Object.assign({}, base, { fav: [2, 2] })) && C.customProblem(Object.assign({}, base, { minor: [0, 6, 7, 8, 9] }))
    && C.customProblem(Object.assign({}, base, { spec: -1 })) && C.customProblem(Object.assign({}, base, { name: ' ' })), 'the custom class guards');

  await C.script('enablebirthmenu');
  t.ok(C.c.sign === 'a' && q1('MenuBirthSign_BirthSignScroll'), 'the first sign is taken');
  d.querySelector('[data-id="b"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  click('MenuBirthSign_Okbutton');
  t.ok(A.sign === 'b' && J(A.attr) === '[40,50,30,65,50,40,30,40]' && A.hp === 40 && A.mp === 75 && A.spells.has('gift'), 'computed at the birthsign: ' + J([A.attr, A.hp, A.mp]));

  await C.script('enablestatreviewmenu');
  for (const el of ['MenuStatReview_race', 'MenuStatReview_class', 'MenuStatReview_birth', 'MenuStatReview_health_layout', 'MenuStatReview_magica_layout', 'MenuStatReview_fatigue_layout',
    'MenuStatReview_major_layout', 'MenuStatReview_minor_layout', 'MenuStatReview_misc_layout', 'MenuStatReview_Okbutton']) t.ok(q1(el), el);
  click('MenuStatReview_class');
  click('MenuClassChoice_PickClassbutton');
  d.querySelector('[data-id="Mage"]').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  click('MenuChooseClass_Okbutton');
  t.ok(C.menu === 'review' && A.cls === 'Mage' && A.attr[0] === 30 && A.attr[1] === 60, 'a class changed from the review: back to it, computed anew: ' + J(A.attr));
  click('MenuStatReview_Okbutton');
  t.ok(!C.menu && !M.holds(), 'done');

  // ---- the create-class window (cs-ghidra/archive/r70_open_rows.md): opens filled in, a repeated pick swaps, OK keeps the choices
  const five = ['One', 'Two', 'Three', 'Four', 'Five'];
  const val = (el) => +q1(el).value;
  const slots = () => J([five.map(n => val('MenuCreateClass_MajorSkill' + n)), five.map(n => val('MenuCreateClass_MinorSkill' + n))]);
  const choose = (el, v) => { const s = q1(el); s.value = String(v); s.dispatchEvent(new w.Event('change', { bubbles: true })); };
  C.show('create');
  t.ok(q1('MenuCreateClass_Classname').value === 'Custom Class' && val('MenuCreateClass_Special') === 0 && val('MenuCreateClass_AttributeOne') === 0 && val('MenuCreateClass_AttributeTwo') === 1
    && slots() === '[[0,1,2,3,4],[5,6,7,8,9]]', 'the create-class window opens filled in: ' + slots());
  choose('MenuCreateClass_MajorSkillOne', 7);
  t.ok(slots() === '[[7,1,2,3,4],[5,6,0,8,9]]', 'a skill already a minor one swaps the two slots: ' + slots());
  choose('MenuCreateClass_MajorSkillTwo', 3);
  t.ok(slots() === '[[7,3,2,1,4],[5,6,0,8,9]]', 'and one in the same column: ' + slots());
  choose('MenuCreateClass_MinorSkillFive', 20);
  t.ok(slots() === '[[7,3,2,1,4],[5,6,0,8,20]]', 'a skill not picked just takes the slot');
  choose('MenuCreateClass_AttributeTwo', 0);
  t.ok(val('MenuCreateClass_AttributeOne') === 1 && val('MenuCreateClass_AttributeTwo') === 0, 'a favored attribute already picked swaps the two');
  choose('MenuCreateClass_Special', 2);
  click('MenuCreateClass_Okbutton');
  t.ok(!C.menu && C.c.cls && C.c.cls.n === 'Custom Class' && C.c.cls.spec === 2 && J(C.c.cls.fav) === '[1,0]' && J([C.c.cls.major, C.c.cls.minor]) === '[[7,3,2,1,4],[5,6,0,8,20]]',
    'OK takes the class: ' + J(C.c.cls));
  C.show('create');
  t.ok(slots() === '[[7,3,2,1,4],[5,6,0,8,20]]' && val('MenuCreateClass_Special') === 2 && val('MenuCreateClass_AttributeOne') === 1 && q1('MenuCreateClass_Classname').value === 'Custom Class',
    'reopened after OK, it shows the choices made');
  C.close();

  C.script('disableplayermagic'); C.reset();
  t.ok(!C.off.size && M.allowed.stats && !C.c, 'a form start: everything on');
};
