/* The game's videos (src/96_wg_video.js, cs-ghidra/archive/r50_play_research.md 1): the program's batches read, the ini's names and
   the intro's condition, a video played to its end over the window with the keys held from the page, Esc only when the
   caller allows it, a second video waiting behind the first, a missing file said and passed, the game's sound paused and
   given back; Play's logos and intro (95_wg_play.js); and PlayBink in the scripts (73_wg_scripts.js), whose script waits
   for its video and then goes on from the next statement. */
'use strict';
const { page } = require('./harness');
const vm = require('vm');
const fs = require('fs');
const path = require('path');

/** A `video_frames` answer as the program packs it (`video_batch` in commands/video.rs). */
function batch(frames, first, ended, samples, w, h, fill) {
  const size = w * h * 4, out = new ArrayBuffer(20 + samples.length * 4 + frames * size), dv = new DataView(out);
  new Uint8Array(out).set([87, 71, 86, 70]);   // WGVF
  [frames, first, ended ? 1 : 0, samples.length].forEach((n, i) => dv.setUint32(4 + i * 4, n, true));
  samples.forEach((s, i) => dv.setFloat32(20 + i * 4, s, true));
  const px = new Uint8Array(out, 20 + samples.length * 4);
  for (let f = 0; f < frames; f++) for (let i = 0; i < size; i++) px[f * size + i] = fill == null ? (first + f) & 255 : fill;
  return out;
}

/** A stand-in for the program's four commands over a few named videos ({name: frames}), 4 x 2, at `fps`. */
function engine(videos, fps, ini, log) {
  const open = new Map(); let next = 1;
  return async (c, a) => {
    log.push([c, a && (a.name || a.id)]);
    if (c === 'video_list') return { videos: Object.keys(videos), ini };
    if (c === 'video_open') {
      const n = Object.keys(videos).find(k => k.toLowerCase() === String(a.name).toLowerCase());
      if (!n) throw new Error('Video/' + a.name + ' is not in the load order');
      const id = next++; open.set(id, { n: videos[n], at: 0 });
      return { id, width: 4, height: 2, fps, frames: videos[n], rate: 0, channels: 0 };
    }
    if (c === 'video_frames') {
      const v = open.get(a.id); if (!v) throw new Error('that video is not open');
      const k = Math.max(0, Math.min(a.count, v.n - v.at)), first = v.at; v.at += k;
      return batch(k, first, v.at >= v.n, [], 4, 2);
    }
    if (c === 'video_close') { open.delete(a.id); return null; }
    return {};
  };
}

module.exports = async (t) => {
  const J = JSON.stringify;
  const log = [];
  const ini = { companyLogo: null, morrowindLogo: 'mw_logo.bik', newGame: null, preload: true };
  const { w, d, toasts, wait } = page({ modules: ['src/95_wg_play.js', 'src/96_wg_video.js'],
    engine: engine({ 'bethesda logo.bik': 6, 'mw_logo.bik': 6, 'mw_intro.bik': 6, 'long.bik': 3000, 'mwind_logo.bik': 4 }, 60, ini, log) });
  let puts = 0;
  w.HTMLCanvasElement.prototype.getContext = () => ({ fillStyle: '', fillRect() {}, putImageData() { puts++; } });
  w.ImageData = function (data, width, height) { this.data = data; this.width = width; this.height = height; };
  const V = w.WgVideo, P = w.WgPlay;

  // In the assembled page, after Play and before 11_events.js closes the page's script.
  const order = fs.readFileSync(path.join(__dirname, '..', '..', 'ORDER'), 'utf8').split(/\r?\n/).map(l => l.trim());
  t.ok(order.indexOf('96_wg_video.js') === order.indexOf('95_wg_play.js') + 1 && order.indexOf('96_wg_video.js') < order.indexOf('11_events.js'), '96_wg_video.js follows 95_wg_play.js');

  // ---- the batches.
  const b = V.parse(batch(2, 5, true, [0.5, -0.25, 1], 4, 2), 4, 2);
  t.ok(b.frames === 2 && b.first === 5 && b.ended === true && b.audio.length === 3 && b.audio[1] === -0.25, 'a batch read: ' + J({ f: b.frames, first: b.first, a: [...b.audio] }));
  t.ok(b.pictures.length === 2 && b.pictures[0].length === 32 && b.pictures[1][0] === 6, 'each frame its own RGBA, in order');
  const bad = [];
  for (const [what, buf] of [['short', new ArrayBuffer(8)], ['magic', new Uint8Array(20).buffer], ['size', batch(2, 0, false, [], 4, 2).slice(0, 40)]]) {
    try { V.parse(buf, 4, 2); bad.push(what + ' read'); } catch (_) { /* refused, as wanted */ }
  }
  t.ok(!bad.length, 'a batch that does not add up is refused: ' + bad.join(', '));

  // ---- the ini's names and the intro's condition.
  t.ok(V.nameOf('companyLogo', { ini }) === 'mwind_logo.bik' && V.nameOf('newGame', { ini: null }) === 'mw_intro.bik' && V.nameOf('morrowindLogo', { ini: { morrowindLogo: ' x.bik ' } }) === 'x.bik', 'the ini\'s names, else the game\'s defaults');
  const info = await V.list();
  t.ok(V.has('MW_LOGO.BIK', info) && V.has('Video\\mw_intro.bik', info) && !V.has('mw_end.bik', info), 'names are case-blind, with or without Video');
  t.ok(V.introPlays(info) && !V.introPlays({ ini: { preload: false } }) && !V.introPlays({ ini: null }), 'the intro only with a [PreLoad] first cell');

  // ---- a video to its end: the window held, keys kept from the page, the game's sound paused and given back.
  const sound = { susp: 0, res: 0 };
  w.WgSound = { held: false, place: { vol: 1 }, ctx: { suspend() { sound.susp++; }, resume() { sound.res++; } } };
  let pageKeys = 0;
  w.addEventListener('keydown', () => { pageKeys++; });
  V.BATCH = 2;
  const p1 = V.play('mw_intro.bik', { esc: true, pauseMusic: true });
  await wait(20);
  t.ok(V.covers() && d.getElementById('wgVideo') && !d.getElementById('wgVideo').hidden, 'the video holds the window');
  t.ok(w.WgSound.held === true && sound.susp === 1, 'the game\'s sound paused');
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'KeyW', bubbles: true, cancelable: true }));
  t.ok(pageKeys === 0, 'a key goes to the video, not the page');
  t.ok(await p1 === 'end', 'played to its end');
  t.ok(!V.covers() && d.getElementById('wgVideo').hidden && puts > 0, 'the window given back; frames drawn: ' + puts);
  t.ok(w.WgSound.held === false && sound.res === 1, 'the game\'s sound given back');
  t.ok(log.filter(l => l[0] === 'video_frames').length >= 3 && log.some(l => l[0] === 'video_close'), 'its frames asked for a batch at a time, then let go');
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
  t.ok(pageKeys === 1, 'the page has its keys again');

  // ---- Esc: only when the caller allows it.
  const p2 = V.play('long.bik', { esc: false, pauseMusic: false });
  await wait(30);
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'Escape', bubbles: true, cancelable: true }));
  await wait(30);
  t.ok(V.covers(), 'Esc does not close a video that cannot be skipped');
  V.stopAll();
  t.ok(await p2 === 'stopped' && !V.covers(), 'stopped from the page');
  const p3 = V.play('long.bik', { esc: true });
  await wait(30);
  w.dispatchEvent(new w.KeyboardEvent('keydown', { code: 'Escape', bubbles: true, cancelable: true }));
  t.ok(await p3 === 'esc' && !V.covers(), 'Esc closes one that can');

  // ---- one behind another; a missing file.
  log.length = 0;
  const seen = [];
  const pa = V.play('bethesda logo.bik').then(r => seen.push('a:' + r)), pb = V.play('mw_end.bik').then(r => seen.push('b:' + r)), pc = V.play('mw_logo.bik').then(r => seen.push('c:' + r));
  await Promise.all([pa, pb, pc]);
  t.ok(J(seen) === '["a:end","b:missing","c:end"]', 'in the order asked, the missing one passed: ' + J(seen));
  t.ok(J(log.filter(l => l[0] === 'video_open').map(l => l[1])) === '["bethesda logo.bik","mw_end.bik","mw_logo.bik"]', 'opened one after another');
  t.ok(toasts.some(m => m.startsWith('Could not find the movie mw_end.bik')), 'the game\'s message for a missing movie');

  // ---- the title track under the menu logo.
  const music = [];
  w.WgScripts = { music: f => music.push(f) };
  w.WgSound.place.music = null; w.WgSound.place.musVol = 0.5;
  const susp0 = sound.susp;
  await V.play('mw_logo.bik', { esc: true, pauseMusic: false, titleMusic: true });
  t.ok(J(music) === '["Special/morrowind title.mp3"]' && sound.susp === susp0, 'the title track starts and the sound is not paused');
  delete w.WgScripts;

  // ---- its loudness: the video's own, or under the Master volume when Options says so (r75 5.2).
  { const was = w.AudioContext, vol = w.WgSound.place.vol; w.WgSound.place.vol = 0.3;
    w.AudioContext = function () { this.state = 'running'; this.destination = {}; this.createGain = () => ({ gain: { value: 9 }, connect() {} }); };
    const g = () => V._audio()._wgOut.gain.value, o = w.WgPlayOptions;
    w.WgPlayOptions = undefined; const plain = g();
    w.WgPlayOptions = { videoMaster: () => false }; const off = g();
    w.WgPlayOptions = { videoMaster: () => true }; const on = g();
    t.ok(plain === 1 && off === 1 && on === 0.3, 'the video\'s own loudness unless switched: ' + J([plain, off, on]));
    w.AudioContext = was; w.WgSound.place.vol = vol; w.WgPlayOptions = o; }

  // ---- Play: the logos once a run, the intro on a new game.
  const played = [];
  const real = V.play.bind(V);
  V.play = (n, o) => { played.push([n, !!o.pauseMusic, !!o.titleMusic]); return Promise.resolve('end'); };
  P.on = true;
  await P.logos();
  t.ok(J(played) === J([['mwind_logo.bik', true, false], ['mw_logo.bik', false, true]]), 'the company logo, then the menu logo with the title track: ' + J(played));
  played.length = 0;
  await P.logos();
  t.ok(!played.length, 'once a run');
  await P.intro();
  t.ok(J(played) === J([['mw_intro.bik', true, false]]), 'a new game\'s intro (the default name): ' + J(played));
  played.length = 0;
  V._info.ini.preload = false;
  await P.intro();
  t.ok(!played.length, 'no first cell in [PreLoad], no intro');
  V._info.ini.preload = true;
  P.setVideos(false);
  await P.intro();
  t.ok(!played.length && !P.videosOn(), 'the start form\'s switch off: no videos');
  P.setVideos(true);
  V.play = real;
  P.on = false;

  // ---- the start form's list.
  const card = d.createElement('div');
  card.appendChild(w.wgEl('details', { id: 'plVideos' }, w.wgEl('summary', null, 'Videos'), w.wgEl('div', { class: 'vl' })));
  await P.videoCard(card);
  t.ok(card.querySelector('summary').textContent === 'Videos (5)' && card.querySelectorAll('.vr button').length === 5, 'every video with its button');
  t.ok(/the new game's intro/.test(card.textContent) && /A new game plays the intro/.test(card.textContent), 'which the game plays on its own: ' + card.textContent.slice(0, 160));

  // ---- PlayBink in the scripts: the script waits for its video and goes on from the next statement.
  const UI = path.join(__dirname, '..', '..');
  const src = fs.readFileSync(path.join(UI, 'src', '73_wg_scripts.js'), 'utf8').replace(/^const (\w+)=/mg, 'var $1=');
  const asked = []; let finish = null, covering = false;
  const ctx = {
    console, Math, JSON, Map, Set, Promise, Object, Array, String, Number, Error,
    performance: { now: () => Date.now() }, requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    document: { activeElement: null }, $: () => null, escHtml: s => String(s), schedulePreview() {},
    App: { _scene: null, R: null },
    WgVideo: { covers: () => covering, play(f, o) { asked.push([f, o.esc, o.pauseMusic]); covering = true; return new Promise(r => { finish = r; }); } },
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const S = ctx.WgScripts;
  S.parsed.set('ending', S.parse(`Begin ending
short a
short b
short c
short d
if ( a == 0 )
  set a to 1
  while ( b < 2 )
    set b to ( b + 1 )
    if ( b == 2 )
      PlayBink "mw_end.bik" 1
      set c to 5
    endif
  endwhile
  set d to 7
endif
End`));
  S.parsed.set('quiet', S.parse('Begin quiet\nshort x\nPlayBink "a.bik" 0\nset x to 1\nPlayBink ""\nEnd'));
  S.on = true;
  const run = { script: 'ending' }, L = () => J(['a', 'b', 'c', 'd'].map(k => run.locals.get(k).v));
  S.runOne(run, null);
  t.ok(J(asked) === '[["mw_end.bik",true,true]]' && L() === '[1,2,0,0]', 'PlayBink stops the script where it stands: ' + L() + ' ' + J(asked));
  S.runOne(run, null);
  t.ok(L() === '[1,2,0,0]' && asked.length === 1, 'the next frame it still waits');
  covering = false; finish('end');
  await new Promise(r => setTimeout(r, 0));
  t.ok(L() === '[1,2,5,7]', 'after the video it goes on from the next statement, out through the loop: ' + L());
  S.runOne(run, null);
  t.ok(L() === '[1,2,5,7]' && asked.length === 1, 'and then runs from the top as usual');
  asked.length = 0;
  const q = { script: 'quiet' };
  S.runOne(q, null);
  t.ok(J(asked) === '[["a.bik",false,true]]' && q.locals.get('x').v === 0, 'PlayBink "a.bik" 0 cannot be skipped');
  covering = false; finish('end');
  await new Promise(r => setTimeout(r, 0));
  t.ok(q.locals.get('x').v === 1 && asked.length === 1 && S.log.some(l => /the file name is required/.test(l.text)), 'it goes on; a PlayBink with no file is refused');
  t.ok(!S.dead.has('quiet') && !S.dead.has('ending'), 'no script killed on the way');
};
