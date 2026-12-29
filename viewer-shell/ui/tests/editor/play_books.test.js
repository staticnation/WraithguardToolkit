/* Play's books and scrolls (src/95_wg_play_books.js, duet plan 07): the game's book HTML read into the few tags it has and
   built with wgEl (nested, broken, a script that must not run), a skill book counted once, and a book opened from the pack
   and from the world (Take: Play's take path, a theft when owned). */
'use strict';
const { page } = require('./harness');

const TEXT = {
  bk_lore: '<DIV ALIGN="CENTER"><FONT COLOR="9F0000" SIZE="3" FACE="Magic Cards"><B>The Title</B></FONT><BR><DIV ALIGN="LEFT">First &amp; second<P>Next <IMG SRC="bookart\\seal.dds" WIDTH="64" HEIGHT="999999">',
  bk_skill: '<P>Practice.',
  sc_note: 'A note.<BR>Signed.',
};
const DATA = () => ({
  items: {
    bk_lore: { t: 'BOOK', id: 'BK_Lore', n: 'Lore', w: 1, v: 30, scroll: false, skill: -1 },
    bk_skill: { t: 'BOOK', id: 'bk_skill', n: 'Practice', w: 1, v: 50, scroll: false, skill: 4 },
    sc_note: { t: 'BOOK', id: 'sc_note', n: 'Note', w: 0.2, v: 1, scroll: true, skill: -1 },
    sc_fly: { t: 'BOOK', id: 'sc_fly', n: 'Scroll of Flight', w: 0.2, v: 80, scroll: true, skill: -1, ench: 'fly_en' },
  },
  ench: { fly_en: { type: 0, fx: [] } }, spells: {}, effects: {}, races: {}, classes: {}, signs: {}, factions: {}, skills: {}, heads: {}, player: {},
  gmst: { sclose: 'Close', stake: 'Take' }, effectNames: [],
});

module.exports = async (t) => {
  const J = JSON.stringify, asked = [];
  const { w, d } = page({ modules: ['src/04_dom.js', 'src/95_wg_play_look.js', 'src/95_wg_play_menus.js', 'src/95_wg_play_books.js'], html: '<div id="vpwrap"></div>',
    engine: (c, a) => {
      if (c === 'play_data') return JSON.stringify(DATA());
      if (c === 'play_book_text') { asked.push(a.id); return JSON.stringify({ id: a.id, text: TEXT[a.id] == null ? null : TEXT[a.id] }); }
      return {};
    } });
  w.eval(`var VFS={read:async()=>null}; var WgWalk={st:{encumbrance:0}}; var WgPlay={on:true, say(){}, syncLook(){}};
    var WgScripts={actors:new Map(), disabled:new Set(), deleted:new Set(), inst:new Map(), crimes:[], commitCrime(k, o){ this.crimes.push([k, o.value]); },
      actorOf(){ let A=this.actors.get('player'); if(!A){ A={attr:[40,50,50,50,50,50,50,50], items:new Map(), equipped:new Set(), pcSkills:new Array(27).fill(30)}; this.actors.set('player', A); } return A; },
      posOf(){ return [0,0,0]; }, cellOf(){ return ''; }};
    var WgPlayFight={ups:[], everyone(){}, player(){ return WgScripts.actorOf(); }, requirement(){ return 3.5; },
      gmst(k, d){ return {iLevelupMajorMult:3, iLevelupMinorMult:2, iLevelupMiscMultAttriubte:5}[k] || d; },
      kind:'misc', skillType(){ return {type:this.kind, attr:2, spec:0}; }, baseSkill(A, i){ return A.pcSkills[i]; }, skillName(i){ return 'Skill'+i; },
      levelDue(A){ return (A.levelProgress|0)>=10; }, skillUse(i, n){ this.ups.push([i, n]); return true; }};`);
  w.HTMLCanvasElement.prototype.getContext = () => null;
  const B = w.WgPlayBooks, M = w.WgMenus;
  await M.load();
  const A = M.player();
  const tick = () => new Promise(r => setTimeout(r, 30));

  // ---- the parser: nested, broken, a script that must not run
  const tags = (nodes) => nodes.map(n => typeof n === 'string' ? n : [n.tag, n.attrs, tags(n.kids)]);
  const lore = B.parse(TEXT.bk_lore);
  t.ok(J(tags(lore)) === J([['div', { align: 'CENTER' }, [['font', { color: '9F0000', size: '3', face: 'Magic Cards' }, [['b', {}, ['The Title']]]], ['br', {}, []]]],
    ['div', { align: 'LEFT' }, ['First & second', ['p', {}, []], 'Next ', ['img', { src: 'bookart\\seal.dds', width: '64', height: '999999' }, []]]]]),
  'nested: a DIV closes the one before it, BR, P and IMG hold nothing, entities read: ' + J(tags(lore)));
  const broken = B.parse('<B>bold <I>tilted</I></FONT> on <FONT COLOR="000000" never closed');
  t.ok(J(tags(broken)) === J([['b', {}, ['bold tilted on <FONT COLOR="000000" never closed']]]),
    'broken: an unknown tag dropped with its text kept, a stray close dropped, a tag never closed taken as text, B left open: ' + J(tags(broken)));
  t.ok(J(tags(B.parse('a < b and <3'))) === J(['a < b and <3']), 'a < that opens no tag is text');
  w.__ran = 0;
  const evil = B.parse('<script>window.__ran=1</script>safe<IMG SRC="x.tga" onerror="window.__ran=2"><a href="javascript:window.__ran=3">link</a><FONT COLOR="red;background:url(x)">c</FONT><style>*{}</style>');
  t.ok(J(tags(evil)) === J(['safe', ['img', { src: 'x.tga' }, []], 'link', ['font', { color: 'red;background:url(x)' }, ['c']]]), 'a script\'s and a style\'s text dropped, only kept attributes: ' + J(tags(evil)));
  const box = d.createElement('div'); d.body.appendChild(box);
  w.wgSet(box, B.build(evil));
  await tick();
  t.ok(w.__ran === 0 && !box.querySelector('script, style, a, [onerror]'), 'nothing of it runs and no such element is made: ' + box.innerHTML);
  t.ok(box.querySelector('span.bk-font').getAttribute('style') === null, 'a color that is no six hex digits is not drawn');
  t.ok(B.color('9F0000') === '#9f0000' && B.color('#00ff00') === '#00ff00' && B.color('red') === null, 'FONT COLOR as CSS');
  t.ok(B.artPath('bookart\\seal.dds') === 'bookart\\seal.dds' && B.artPath('seal.tga') === 'bookart\\seal.tga' && B.artPath('../..\\x/../y.dds') === 'bookart\\x\\y.dds', 'pictures stay under BookArt: ' + B.artPath('../..\\x/../y.dds'));
  const built = d.createElement('div'); w.wgSet(built, B.build(lore));
  const img = built.querySelector('img');
  t.ok(img && img.getAttribute('width') === '64' && !img.hasAttribute('height') && img.dataset.art === 'bookart\\seal.dds', 'IMG: a size past 2048 is left off');
  t.ok(built.querySelector('div.bk-div').style.textAlign === 'center' && built.querySelector('span.bk-font').style.color === 'rgb(159, 0, 0)', 'DIV ALIGN and FONT COLOR drawn');

  // ---- from the pack: no Take; an enchanted scroll that casts once is readied, not read
  A.items.set('bk_lore', 1); A.items.set('sc_fly', 1);
  t.ok(B.use('bk_lore'), 'a book in the pack is used');
  await tick();
  let dlg = d.querySelector('[data-dlg="MenuBook"]');
  t.ok(dlg && dlg.querySelector('[data-el="MenuBook_hypertext"] b') && dlg.querySelector('[data-el="MenuBook_hypertext"] b').textContent === 'The Title', 'the book opens with its text');
  t.ok(!dlg.querySelector('[data-el="MenuBook_button_take"]') && dlg.querySelector('[data-el="MenuBook_button_close"]'), 'from the pack: Close, no Take');
  t.ok(M.holds(), 'the world holds while it is open');
  t.ok(dlg.querySelector('[data-el="MenuBook_page_number_1"]').textContent === '1', 'page 1 shown');
  B.cur.pages = 5; B.place();
  t.ok(B.turn(1) && B.cur.page === 1 && dlg.querySelector('[data-el="MenuBook_page_number_1"]').textContent === '3', 'Next turns a spread');
  t.ok(B.turn(1) && !B.turn(1) && B.cur.page === 2 && dlg.querySelector('[data-el="MenuBook_button_next"]').hidden, 'and stops at the last');
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
  t.ok(!B.cur && !d.querySelector('[data-dlg="MenuBook"]') && !M.holds(), 'Esc closes it');
  t.ok(B.use('sc_fly') && !B.cur && A.readyMagic && A.readyMagic.id === 'sc_fly', 'a cast-once scroll is readied as magic: ' + J(A.readyMagic));

  // ---- a skill book counts once
  await B.show('bk_skill', null); B.close();
  await B.show('bk_skill', null); B.close();
  // A path of its own (cs-ghidra/archive/r72_guesses_and_rows.md 10): +1, a misc skill's attribute alone, no ordinary use.
  t.ok(J(w.WgPlayFight.ups) === '[]' && A.pcSkills[4] === 31 && !A.levelProgress && A.attrCount[2] === 5, 'a skill book raises its skill once, not as a use: ' + J([A.pcSkills[4], A.levelProgress, A.attrCount]));
  {
    const F = w.WgPlayFight, P = { pcSkills: new Array(27).fill(30), skillXp: new Array(27).fill(7), levelProgress: 0 };
    F.kind = 'minor'; B.point(P, 3); t.ok(P.levelProgress === 3 && P.attrCount[2] === 3, 'a minor skill counts by the major setting (swapped, as in the game)');
    F.kind = 'major'; B.point(P, 3); t.ok(P.levelProgress === 5 && P.attrCount[2] === 5, 'a major one by the minor');
    P.pcSkills[3] = 100; B.point(P, 3); t.ok(P.pcSkills[3] === 100 && P.levelProgress === 7, 'at 100 the skill stays and the level still counts');
    t.ok(P.skillXp[3] === 7 && !P.specCount, 'practice is kept, nothing for the specialization'); F.kind = 'misc';
  }
  t.ok(B.read.has('bk_skill') && asked.filter(x => x === 'bk_skill').length === 1, 'its text read once: ' + J(asked));

  // ---- from the world: Take is Play's take path, a theft when owned
  M.ownerOf = async () => 'hlaalu';
  t.ok(M.open_({ id: 'BK_Lore', refKey: 'ref1', key: 'ref1', name: 'Lore' }), 'activating a book in the world opens it');
  await tick();
  dlg = d.querySelector('[data-dlg="MenuBook"]');
  const take = dlg && dlg.querySelector('[data-el="MenuBook_button_take"]');
  t.ok(take, 'the world\'s book has Take');
  A.items.delete('bk_lore');
  take.click();
  await tick();
  t.ok(A.items.get('bk_lore') === 1 && w.WgScripts.disabled.has('ref1'), 'Take puts it in the pack and takes it from the world');
  t.ok(J(w.WgScripts.crimes) === '[["Theft",30]]', 'an owned book taken is a theft of its value: ' + J(w.WgScripts.crimes));
  t.ok(!B.cur && !d.querySelector('[data-dlg="MenuBook"]'), 'and the book closes');

  // ---- the game shows no words after the last BR or P, only pictures; a P is the line's end and an empty line
  t.ok(B.shown('One.<BR>Two.<P>Three <IMG SRC="a.dds"> four') === 'One.<BR>Two.<P><IMG SRC="a.dds">' && B.shown('No break') === '', 'what is shown: ' + B.shown('One.<BR>Two.<P>Three <IMG SRC="a.dds"> four'));
  t.ok(J(B.build(B.parse('One.<P>Two.<BR><P>Three.<BR>')).filter(x => x.className).map(x => x.className)) === '["bk-p","bk-p two"]', 'a P after a line, a P after none');

  // ---- the window: the game's sizes, larger with the view, never over its height
  Object.defineProperty(M.view(), 'clientWidth', { value: 1600, configurable: true }); Object.defineProperty(M.view(), 'clientHeight', { value: 1200, configurable: true });
  t.ok(B.scale(false) === 2.25 && B.scale(true) === 2.5, '0.9 and 1 of the width over 640: ' + J([B.scale(false), B.scale(true)]));
  Object.defineProperty(M.view(), 'clientHeight', { value: 408, configurable: true });
  t.ok(Math.abs(B.scale(false) - 0.96) < 1e-9, 'held to the height');

  // ---- a scroll: one sheet
  t.ok(M.open_({ id: 'sc_note', refKey: 'ref2', key: 'ref2' }), 'a scroll in the world opens');
  await tick();
  dlg = d.querySelector('[data-dlg="MenuScroll"]');
  t.ok(dlg && dlg.querySelector('[data-el="MenuScroll_Close"]') && dlg.querySelector('[data-el="MenuBook_PickupButton"]') && dlg.querySelector('br'), 'a scroll: one sheet with Close and Take');
  B.close();
  t.ok(!M.holds(), 'closed');
};
