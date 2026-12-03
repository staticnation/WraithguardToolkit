/* The record dialog's sound player (src/63_wg_sound.js `player`): the reading line, the facts (container, codec,
   rate, channels, bits, length, peak and RMS), where the file comes from, the clip and silent warnings, the
   waveform and controls, and the error line, kept as golden files made on the string-built code (DOM API slice 30:
   tests only, DOM-API-PLAN.md "Phase 3: cover first"); and every path, codec and folder the engine sends shown as
   text whatever it holds. The numbers are the engine's own and stay numbers. */
'use strict';
const { page, EDITOR } = require('./harness');
const G = require('../golden/golden');
const H = require('../golden/hostile');
const L = { layout: true };
const HS = H.HOSTILE.map((h) => h.text);

module.exports = async (t) => {
  const golden = (name, shape) => { const bad = G.check(name, shape); t.ok(bad === null, bad); };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const settle = async () => { for (let i = 0; i < 6; i++) await tick(); };

  const h = {};
  const p = page({ modules: [...EDITOR, 'src/63_wg_sound.js'], engine: (c, a) => { if (h[c]) return h[c](a); return {}; } });
  const { w, d } = p;
  w.HTMLCanvasElement.prototype.getContext = function () { return { clearRect() { }, fillRect() { }, set fillStyle(v) { } }; };
  const S = w.WgSound, calls = [];
  S.play = async (st, at) => { calls.push(['play', st.path, at]); };
  S.stop = () => { calls.push(['stop']); };
  const info = (o) => Object.assign({
    container: 'wav', codec: 'pcm', rate: 22050, channels: 1, bits: 16, seconds: 1.5, peak: 0.8, rms: 0.2, path: 'Sound/Fx/a.wav',
    from: ['/g/base/Data Files/Sound/Fx/a.wav', '/g/mods/A/Sound/Fx/a.wav', '/g/mods/B/Sound/Fx/a.wav'], peaks: [[-0.5, 0.5], [-0.2, 0.8], [-0.1, 0.1]],
  }, o || {});
  const box = () => { const b = d.createElement('details'); b.className = 'edSound'; b.open = true; d.body.appendChild(b); return b; };
  const play = async (path, gain, i) => { const b = box(); h.sound_info = () => i; S.cache.clear(); await S.player(b, path, gain); return b; };

  // ordinary
  let b = await play('Sound/Fx/a.wav', 0.5, info());
  golden('snd_player', G.sigOf(b, L));
  t.ok(b.querySelector('.edWave') && b.querySelector('.edSndVol').value === '0.5', 'the waveform and the volume at the record\'s');
  t.ok(b.querySelectorAll('.hint').length === 2, 'the path and the facts');
  b.querySelector('.edSndPlay').click(); b.querySelector('.edSndStop').click();
  t.ok(JSON.stringify(calls) === JSON.stringify([['play', 'Sound/Fx/a.wav', 0], ['stop']]), 'Play and Stop: ' + JSON.stringify(calls));
  // variations
  golden('snd_clip', G.sigOf(await play('a.wav', 1, info({ peak: 1, rms: 0.7, channels: 2 })), L));
  golden('snd_silent', G.sigOf(await play('a.wav', 3, info({ peak: 0, rms: 0, codec: '', bits: 0, channels: 6, from: [] })), L));
  golden('snd_from_one', G.sigOf(await play('a.wav', -1, info({ from: ['/g/base/a.wav'], container: 'mp3', codec: 'mpeg' })), L));
  golden('snd_no_from', G.sigOf(await play('a.wav', 0, info({ from: undefined })), L));
  // the reading line and the error
  b = box(); h.sound_info = () => new Promise(() => { }); S.cache.clear(); S.player(b, 'Sound/Fx/Reading.wav', 1); await tick();
  golden('snd_reading', G.sigOf(b, L));
  b = box(); h.sound_info = () => { throw new Error('no such sound'); }; S.cache.clear(); await S.player(b, 'Sound/x.wav', 1);
  golden('snd_error', G.sigOf(b, L));

  // hostile
  b = await play(HS[0], 1, info({ container: HS[1], codec: HS[2], path: HS[3], from: HS.slice(4, 9) }));
  golden('snd_player_hostile', G.sigOf(b, L));
  H.inert(t, 'snd player', b, HS.filter((_, i) => i >= 2 && i < 9)); // the path asked for is not shown once read, and the container is shown in capitals
  b = box(); h.sound_info = () => new Promise(() => { }); S.cache.clear(); S.player(b, HS[4], 1); await tick();
  golden('snd_reading_hostile', G.sigOf(b, L)); H.inert(t, 'snd reading', b, [HS[4]]);
  b = box(); h.sound_info = () => { throw new Error(HS[5]); }; S.cache.clear(); await S.player(b, 'x', 1);
  golden('snd_error_hostile', G.sigOf(b, L)); H.inert(t, 'snd error', b, [HS[5]]);
};
