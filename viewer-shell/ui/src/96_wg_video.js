/* =====================================================================================
   Wraithguard: the game's videos (PLAY_PLAN.md, "Bink video and load screens"). The page half of the
   player: the program decodes the install's `Video/*.bik` (`cellviewer/commands/video.rs`, crate
   `wg-bink`) and hands over frames and sound a few at a time; this draws them on a canvas over the
   whole window at the file's rate and plays the sound beside them.

   As the game's player does (cs-ghidra/archive/r50_play_research.md 1):
   - the picture fills the screen, stretched, not letterboxed (1.1, M);
   - Esc closes it only when the caller allows (`esc`); no other key does anything (1.1);
   - while it plays the world stands: no scripts, no AI, no walking, the clock and the sky held,
     player input not read (1.3). The video's own sound plays; the game's sound is paused for the
     callers that pause the music (`pauseMusic`: PlayBink, the intro, the company logo, 1.4);
   - a second video asked for while one plays waits behind it and follows it (1.1, "back-to-back
     movies chain");
   - a file that is not there gives the game's "could not find the movie" message and the caller
     goes on (1.1).

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgVideo={
  /** The game's names when Morrowind.ini names none (`GetPrivateProfileString`'s defaults, r50 1.5). */
  // credits: the main menu's Credits (cs-ghidra/ui_menus_and_video.md 12.5), Morrowind.ini's [Movies] Credits when it names one.
  DEFAULTS:{companyLogo:'mwind_logo.bik', morrowindLogo:'mw_logo.bik', newGame:'mw_intro.bik', credits:'mw_credits.bik'},
  /** Frames asked for at a time, and how many may wait decoded ahead of the one on screen. */
  BATCH:8, AHEAD:45,
  /** Frames in before the first is shown (all of them, for a shorter video): half a second against a late batch. */
  START:16,
  /** Seconds between the first batch and its first frame (the sound's start is scheduled that far ahead). */
  LEAD:0.1,
  _info:null, _queue:[], _cur:null, _el:null, _keys:null,
  /** Frames drawn and videos played since the page started (the tests read them). */
  stats:{drawn:0, played:0, dropped:0},

  /* ---- what the install has ---------------------------------------------------------------- */

  /** `video_list`: {videos: [name...], ini: {companyLogo, morrowindLogo, newGame, preload} | null}. Kept until `fresh`. */
  async list(fresh){
    if(this._info && !fresh) return this._info;
    let r=await Engine.call('video_list');
    if(typeof r==='string') r=JSON.parse(r);
    const videos=Array.isArray(r && r.videos)? r.videos.map(String) : [];
    this._info={videos, ini:(r && r.ini && typeof r.ini==='object')? r.ini : null};
    return this._info;
  },
  /** The file for one of the ini's slots (`companyLogo`, `morrowindLogo`, `newGame`, `credits`): the ini's name, else the game's default. */
  nameOf(slot, info){
    const ini=info && info.ini, v=ini && ini[slot];
    return (v!=null && String(v).trim())? String(v).trim() : this.DEFAULTS[slot];
  },
  /** Whether the install holds a video of that name (the game builds `Data Files\Video\<name>`; names are case-blind). */
  has(name, info){
    const want=String(name||'').replace(/\\/g, '/').replace(/^video\//i, '').toLowerCase();
    return !!(info && info.videos.some(v=>v.toLowerCase()===want));
  },
  /** Whether a new game plays the intro: only when `[PreLoad]` names a first cell (`Cell 0`, r50 1.6). */
  introPlays(info){ return !!(info && info.ini && info.ini.preload); },

  /* ---- the program's batches ---------------------------------------------------------------- */

  /** A `video_frames` answer: `WGVF`, then u32s (frames, the first one's number, 1 at the end, samples), the samples (f32,
   *  interleaved) and each frame's RGBA. Throws on a batch that does not add up. */
  parse(buf, w, h){
    // By its tag, not instanceof: an answer can come from another realm (the tests' engine stands in from Node).
    const ab=Object.prototype.toString.call(buf)==='[object ArrayBuffer]'? buf : ArrayBuffer.isView(buf)? buf.buffer.slice(buf.byteOffset, buf.byteOffset+buf.byteLength) : null;
    if(!ab || ab.byteLength<20) throw new Error('a video batch too short to read');
    const b=new Uint8Array(ab);
    if(String.fromCharCode(b[0], b[1], b[2], b[3])!=='WGVF') throw new Error('not a video batch');
    const dv=new DataView(ab), u=i=>dv.getUint32(4+i*4, true);
    const frames=u(0), first=u(1), ended=u(2)===1, samples=u(3), size=(w|0)*(h|0)*4;
    const at=20+samples*4;
    if(ab.byteLength!==at+frames*size) throw new Error('a video batch of '+ab.byteLength+' bytes, '+(at+frames*size)+' expected');
    const audio=new Float32Array(ab.slice(20, at));
    const pictures=[];
    for(let i=0;i<frames;i++) pictures.push(new Uint8ClampedArray(ab, at+i*size, size));
    return {frames, first, ended, audio, pictures};
  },

  /* ---- playing ------------------------------------------------------------------------------ */

  /** Whether a video holds the screen (the world stands while it does: 06_gl.js `holdReason`, 73_wg_scripts.js `loopRun`). */
  covers(){ return !!this._cur; },
  /** Plays `name` (under `Video`). `opt`: `esc` (Esc closes it), `pauseMusic` (the game's sound paused while it plays),
   *  `titleMusic` (the main menu's logo: the title track starts under it, r50 1.4). Answers how it ended: 'end', 'esc',
   *  'missing' (no such file: the game's message, and the caller goes on), 'error' or 'stopped'. A video asked for while
   *  one plays waits for it, as the game queues it. */
  play(name, opt){
    return new Promise(done=>{
      this._queue.push({name:String(name||''), opt:Object.assign({esc:true, pauseMusic:true, titleMusic:false}, opt||{}), done});
      if(!this._cur && !this._busy) this._next();
    });
  },
  /** Stops the video playing and drops the ones waiting (leaving Play, a reset). */
  stopAll(){
    this._stops=(this._stops||0)+1;
    const q=this._queue.splice(0);
    for(const it of q) it.done('stopped');
    if(this._cur) this._end(this._cur, 'stopped');
  },
  async _next(){
    const it=this._queue.shift();
    if(!it){ this._thaw(); return; }
    this._busy=true;
    const stops=this._stops;
    let facts=null;
    try{
      facts=await Engine.call('video_open', {name:it.name});
      if(typeof facts==='string') facts=JSON.parse(facts);
      if(!facts || !(facts.width>0) || !(facts.height>0) || !(facts.frames>0)) throw new Error('no frames');
    }catch(err){
      this._busy=false;
      // The game's error box (openBink 0x424cd0): it names the movie, and the caller goes on.
      if(typeof toast==='function') toast('Could not find the movie '+it.name+' ('+String(err && err.message || err)+')', 'warn', 5000);
      it.done('missing');
      this._next();
      return;
    }
    this._busy=false;
    // Stopped while it was opening: it is not shown.
    if(stops!==this._stops){
      Promise.resolve(Engine.call('video_close', {id:facts.id})).catch(()=>{});
      it.done('stopped');
      this._next();
      return;
    }
    const cur={it, facts, id:facts.id, fps:+facts.fps>0? +facts.fps : 30, frames:[], ended:false, shown:-1, stopped:false,
      ac:null, aStart:0, aNext:0, t0:0, off:0, started:false, raf:0, fetching:false, held:[], dropped:0, dry:0, slow:0, gap:0, at:0};
    this._cur=cur;
    this._freeze(it.opt);
    this._show(cur);
    if(facts.rate>0 && facts.channels>0) cur.ac=this._audio();
    this._pump(cur);
    this._tick(cur);
  },
  /** Asks for the next batches while fewer than AHEAD frames wait. */
  async _pump(cur){
    if(cur.fetching) return;
    cur.fetching=true;
    try{
      while(!cur.stopped && !cur.ended){
        if(cur.frames.length>=this.AHEAD){ await new Promise(r=>setTimeout(r, 15)); continue; }
        const asked=performance.now();
        const raw=await Engine.bytes('video_frames', {id:cur.id, count:this.BATCH});
        if(cur.stopped) return;
        cur.slow=Math.max(cur.slow, performance.now()-asked);
        const b=this.parse(raw, cur.facts.width, cur.facts.height);
        b.pictures.forEach((p, i)=>cur.frames.push({n:b.first+i, p}));
        if(b.ended || !b.frames) cur.ended=true;
        if(!cur.started){
          // Not from the first batch: the second would have to come before that one was played.
          if(b.audio.length) cur.held.push(b.audio);
          if(!cur.ended && cur.frames.length<Math.min(this.START, this.AHEAD)) continue;
          cur.started=true;
          cur.t0=performance.now()+this.LEAD*1000;
          if(cur.ac){ cur.aStart=cur.ac.currentTime+this.LEAD; cur.aNext=cur.aStart; }
          for(const a of cur.held.splice(0)) this._sound(cur, a);
        }
        else if(b.audio.length) this._sound(cur, b.audio);
      }
    }catch(err){
      if(!cur.stopped){
        if(typeof toast==='function') toast('The movie '+cur.it.name+' stopped: '+String(err && err.message || err), 'warn', 5000);
        this._end(cur, 'error');
      }
    }finally{ cur.fetching=false; }
  },
  /** Seconds since the first frame: the page's clock, held to the sound's while it runs. The sound's own is no clock to
   *  draw by - it goes forward a block at a time, ten milliseconds and more, so a frame stood for one refresh and the
   *  next for three - so the page's runs between and is eased onto it, or set to it when they are far apart. */
  _clock(cur){
    if(!cur.started) return -1;
    const p=(performance.now()-cur.t0)/1000;
    if(cur.ac && cur.ac.state==='running'){
      const err=cur.ac.currentTime-cur.aStart-(p+cur.off);
      cur.off+=Math.abs(err)>0.08? err : err*0.05;
    }
    return p+cur.off;
  },
  /** One look a screen refresh: the frame that is due drawn (frames behind it dropped, so the picture keeps up with the sound),
   *  and the video closed once its last frame has had its time, as the game closes at the last frame. */
  _tick(cur){
    if(cur.stopped) return;
    const t=this._clock(cur);
    if(t>=0){
      const due=Math.floor(t*cur.fps+1e-6);
      let f=null, n=0;
      while(cur.frames.length && cur.frames[0].n<=due){ f=cur.frames.shift(); n++; }
      if(n>1) cur.dropped+=n-1;
      if(!f && !cur.ended && due>cur.shown) cur.dry++;
      const now=performance.now(); if(cur.at) cur.gap=Math.max(cur.gap, now-cur.at); cur.at=now;
      if(f){ this._draw(cur, f); cur.shown=f.n; }
      const total=cur.facts.frames;
      if(cur.ended && !cur.frames.length && t>=Math.max(cur.shown+1, total)/cur.fps){ this._end(cur, 'end'); return; }
    }
    cur.raf=requestAnimationFrame(()=>this._tick(cur));
  },
  _end(cur, how){
    if(cur.stopped) return;
    cur.stopped=true;
    cancelAnimationFrame(cur.raf);
    if(cur.ac){ try{ cur.ac.close(); }catch(_){ } }
    cur.frames.length=0;
    Promise.resolve(Engine.call('video_close', {id:cur.id})).catch(()=>{});
    if(this._cur===cur) this._cur=null;
    this.stats.played++; this.stats.dropped+=cur.dropped;
    // How it went, for the next look at a stutter: frames not shown, refreshes with none in, the slowest batch, the longest stop of the page.
    if(typeof WgLog==='object' && WgLog.add) WgLog.add('Video '+cur.it.name+': '+(cur.shown+1)+' of '+cur.facts.frames+' frames, '+cur.dropped+' dropped, '+cur.dry+
      ' refreshes waiting for one, slowest batch '+Math.round(cur.slow)+' ms, longest gap between refreshes '+Math.round(cur.gap)+' ms', 'dim');
    cur.it.done(how);
    // The next queued video follows at once (the player's close starts it, r50 1.1); the world thaws only after the last.
    if(this._queue.length) this._next();
    else { this._hide(); this._thaw(); }
  },

  /* ---- the picture -------------------------------------------------------------------------- */

  _show(cur){
    let el=this._el;
    if(!el){
      el=document.createElement('canvas'); el.id='wgVideo';
      el.style.cssText='position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:2147483000;background:#000;cursor:none;image-rendering:auto';
      document.body.appendChild(el); this._el=el;
    }
    el.width=cur.facts.width; el.height=cur.facts.height;
    el.hidden=false; el.style.display='block';
    let g=null; try{ g=el.getContext('2d'); }catch(_){ }
    cur.g=g;
    if(g){ g.fillStyle='#000'; g.fillRect(0, 0, el.width, el.height); }
  },
  _hide(){ if(this._el){ this._el.hidden=true; this._el.style.display='none'; } },
  _draw(cur, f){
    this.stats.drawn++;
    if(!cur.g || typeof ImageData!=='function') return;
    try{ cur.g.putImageData(new ImageData(f.p, cur.facts.width, cur.facts.height), 0, 0); }catch(_){ }
  },

  /* ---- the sound ---------------------------------------------------------------------------- */

  /** A context of the video's own, beside the game's sound (63_wg_sound.js), so pausing that does not pause this. It plays
   *  at the video's own loudness: the game has no volume for its videos (cs-ghidra/archive/r75_play_plan_and_open_rows.md 5.2). Options'
   *  "Videos follow the Master volume" (95_wg_play_options.js `videoMaster`, off at first) puts them under the Preview's master volume. */
  _audio(){
    try{
      const A=window.AudioContext||window.webkitAudioContext; if(!A) return null;
      const ac=new A();
      const g=ac.createGain();
      const under=typeof WgPlayOptions==='object' && WgPlayOptions.videoMaster && WgPlayOptions.videoMaster();
      g.gain.value=(under && typeof WgSound==='object' && WgSound.place && WgSound.place.vol!=null)? WgSound.place.vol : 1;
      g.connect(ac.destination); ac._wgOut=g;
      if(ac.state==='suspended' && ac.resume) ac.resume();
      return ac;
    }catch(_){ return null; }
  },
  /** A batch's samples, scheduled straight after the last (Bink's sound is one run from the first frame). */
  _sound(cur, samples){
    const ac=cur.ac, ch=cur.facts.channels|0, rate=cur.facts.rate|0; if(!ac || !(ch>0) || !(rate>0)) return;
    const n=Math.floor(samples.length/ch); if(!n) return;
    try{
      const buf=ac.createBuffer(ch, n, rate);
      for(let c=0;c<ch;c++){ const d=buf.getChannelData(c); for(let i=0;i<n;i++) d[i]=samples[i*ch+c]; }
      const src=ac.createBufferSource(); src.buffer=buf; src.connect(ac._wgOut||ac.destination);
      // Late: the sound stops until now, and the picture's clock with it, so they go on together.
      const late=ac.currentTime-cur.aNext;
      if(late>0){ cur.aStart+=late; cur.aNext+=late; }
      const at=cur.aNext;
      src.start(at); cur.aNext=at+n/rate;
    }catch(_){ }
  },

  /* ---- the world stands --------------------------------------------------------------------- */

  /** While a video plays: keys go to the video alone (Esc, when allowed); the walking body's held keys let go; the game's
   *  sound paused when the caller pauses the music; the title track started under the menu logo. The viewport and the
   *  scripts read `covers()` and stand on their own. */
  _freeze(opt){
    if(!this._keys){
      this._keys=e=>{
        if(!this._cur) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if(e.code==='Escape' && !e.repeat && this._cur.it.opt.esc) this._end(this._cur, 'esc');
      };
      window.addEventListener('keydown', this._keys, true);
    }
    const R=typeof App==='object' && App.R;
    if(R && R.fly){ if(R.fly.keys) for(const k of Object.keys(R.fly.keys)) R.fly.keys[k]=false; R.fly.last=0; }
    if(typeof WgPlay==='object' && WgPlay._held) WgPlay._held.run=false;
    const S=typeof WgSound==='object'? WgSound : null;
    if(opt.pauseMusic && S && !this._soundHeld){
      this._soundHeld=true; S.held=true;
      if(S.ctx && S.ctx.suspend) try{ S.ctx.suspend(); }catch(_){ }
    }
    if(opt.titleMusic && typeof WgScripts==='object' && WgScripts.music && S && S.place && !S.place.music){
      // The menu logo's rule (r50 1.4): with the music not playing and its volume up, the title track starts.
      if((S.place.musVol==null || S.place.musVol>0.001)) WgScripts.music('Special/morrowind title.mp3');
    }
  },
  _thaw(){
    if(this._keys){ window.removeEventListener('keydown', this._keys, true); this._keys=null; }
    if(this._soundHeld){
      this._soundHeld=false;
      const S=typeof WgSound==='object'? WgSound : null;
      if(S){ S.held=false; if(S.ctx && S.ctx.resume) try{ S.ctx.resume(); }catch(_){ } }
    }
    const R=typeof App==='object' && App.R; if(R) R.dirty=true;
  },
};
