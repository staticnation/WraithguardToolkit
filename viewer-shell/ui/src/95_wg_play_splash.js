/* =====================================================================================
   Wraithguard: Play's load screens (PLAY_PLAN.md, "Bink video and load screens"). A new game and a
   start from a save show a picture from the install's `Data Files\Splash` behind the loading bar, as
   the game does (cs-ghidra/archive/r50_play_research.md 2):
   - only for a new game, loading a save and starting up: a door or travel keeps the fade and the bar
     alone (2.4);
   - a random loose `.tga` of `Splash` (the program lists them, `splash_list`; archives are not searched),
     not the one shown last unless it is the only one, stretched over the whole screen (2.1, 2.2);
   - every 5 seconds of loading the next one; no minimum time; an empty folder shows none (2.1, 2.2);
   - the bar over it at 0.87 x 0.91 of the screen (2.3), the new game's literal "Loading..." (2.3);
   - showing it stops any video (`displaySplashScreen`), and a video after it plays over it, never under.
   The pictures are read from the install when shown, never shipped.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgPlaySplash={
  /** Seconds of loading before the next picture (`ui_loadingScreenUpdate` 0x4c7d90). */
  CYCLE:5,
  /** The side a picture is read at, at most. */
  SIZE:1024,
  _names:null, _last:'', _t:0, _el:null, _raf:0, _seq:0, _urls:new Map(),
  /** Whether a load screen is up, and the picture on it (a name under `Splash`, or null). */
  shown:false, current:null,

  /** `splash_list`: the install's pictures, kept until `fresh`. None when it cannot be asked. */
  async list(fresh){
    if(this._names && !fresh) return this._names;
    let names=[];
    try{
      let r=await Engine.call('splash_list');
      if(typeof r==='string') r=JSON.parse(r);
      if(r && Array.isArray(r.splash)) names=r.splash.map(String);
    }catch(_){}
    this._names=names;
    return names;
  },
  /** One at random, not the last one shown (`getRandomSplashScreen` 0x459830: up to twice the list's size of draws, else the
   *  one after the last). `rnd` stands in for the game's RNG. Null for an empty list. */
  pick(names, rnd){
    names=names||this._names||[]; rnd=rnd||Math.random;
    if(!names.length) return null;
    const n=names.length, last=this._last, at=names.findIndex(x=>x.toLowerCase()===last);
    let i=-1;
    for(let k=0;k<2*n && i<0;k++){ const j=Math.min(n-1, Math.floor(rnd()*n)); if(names[j].toLowerCase()!==last) i=j; }
    if(i<0) i=at<0? 0 : (at+1)%n;
    this._last=names[i].toLowerCase();
    return names[i];
  },

  /** A picture as an image URL (decoded as the HUD's art is, 95_wg_play.js `art`), or null. */
  url(name){
    const k=String(name).toLowerCase();
    if(this._urls.has(k)) return this._urls.get(k);
    const p=(async()=>{
      try{
        const t=readTextureBytes(await Engine.bytes('texture_data', {path:'splash/'+k, bc:false, maxSize:this.SIZE, bcx:[]}));
        const l=t.levels[0];
        if(t.kind==='file'){
          const mime=l.data[0]===0xFF? 'image/jpeg' : l.data[0]===0x42? 'image/bmp' : 'image/png';
          return URL.createObjectURL(new Blob([l.data], {type:mime}));
        }
        return rgbaToDataURL({w:l.w, h:l.h, data:l.data}, this.SIZE);
      }catch(_){ return null; }
    })();
    this._urls.set(k, p);
    return p;
  },

  /* ---- the screen ----------------------------------------------------------------------- */

  el(){
    if(this._el) return this._el;
    this.styles();
    const el=wgEl('div', {id:'wgSplash', hidden:true}, wgEl('img', {alt:''}), wgEl('div', {class:'load'}, wgEl('span', null, 'Loading...'), wgEl('div', null, wgEl('i'))));
    document.body.appendChild(el);
    this._el=el;
    return el;
  },
  styles(){
    if(document.getElementById('wgSplashCss')) return;
    const st=document.createElement('style'); st.id='wgSplashCss';
    // Under the video player's canvas (96_wg_video.js), over everything else.
    st.textContent=`
#wgSplash{position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:2147482000;cursor:none;pointer-events:none}
#wgSplash[hidden]{display:none}
#wgSplash.pic{background:#000}
#wgSplash img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:fill}
#wgSplash img[hidden]{display:none}
#wgSplash .load{position:absolute;left:87%;top:91%;transform:translate(-50%,-50%);padding:4px 8px;border:1px solid rgba(223,201,159,.55);background:rgba(0,0,0,.75);text-align:center;font-size:12px}
#wgSplash .load div{width:130px;height:8px;margin-top:3px;background:#000}
#wgSplash .load i{display:block;height:100%;width:0;background:currentColor}
`;
    document.head.appendChild(st);
  },
  /** Puts `name` on the screen once it is read (a later swap or a hide wins over a slow read). */
  async put(name){
    const seq=++this._seq, el=this.el(), img=el.querySelector('img');
    this.current=name;
    const u=name? await this.url(name) : null;
    if(seq!==this._seq || !this.shown) return false;
    if(u) img.src=u;
    img.hidden=!u; el.classList.toggle('pic', !!u);
    return !!u;
  },
  /** The bar's fill, 0 to 1. */
  progress(frac){
    const i=this._el && this._el.querySelector('.load i');
    if(i) i.style.width=Math.round(Math.max(0, Math.min(1, +frac||0))*100)+'%';
  },

  /** A load screen up: any video stopped, a picture picked, the bar at its start. Answers the picture's name (null: none). */
  async show(){
    if(typeof WgVideo==='object' && WgVideo.stopAll) WgVideo.stopAll();
    const el=this.el();
    const P=typeof WgPlay==='object'? WgPlay : null;
    if(P && P.colors) el.style.color=P.css(P.colors().normal);
    this.shown=true; this._t=0;
    el.querySelector('img').hidden=true; el.classList.remove('pic');
    this.progress(0.1);
    el.hidden=false;
    const names=await this.list();
    if(!this.shown) return null;
    const name=this.pick(names);
    await this.put(name);
    this.loop();
    return name;
  },
  /** The loading's time: past CYCLE seconds the next picture (a short load shows one). True when it changed. */
  step(dt){
    if(!this.shown) return false;
    this._t+=Math.max(0, +dt||0);
    if(this._t<=this.CYCLE) return false;
    this._t=0;
    const name=this.pick();
    if(!name) return false;
    this.put(name);
    return true;
  },
  loop(){
    if(this._raf || typeof requestAnimationFrame!=='function') return;
    let last=performance.now();
    const frame=()=>{
      this._raf=0;
      if(!this.shown) return;
      const now=performance.now(); this.step(Math.min(0.1, Math.max(0, (now-last)/1000))); last=now;
      this._raf=requestAnimationFrame(frame);
    };
    this._raf=requestAnimationFrame(frame);
  },
  /** The cell is drawn, the load failed or Play was left: the screen goes. */
  hide(){
    this.shown=false; this.current=null; this._t=0; this._seq++;
    if(this._raf && typeof cancelAnimationFrame==='function') cancelAnimationFrame(this._raf);
    this._raf=0;
    if(this._el) this._el.hidden=true;
  },
  /** Another load order: the list and the pictures are read again. */
  forget(){
    this._names=null;
    for(const p of this._urls.values()) Promise.resolve(p).then(u=>{ if(u && /^blob:/.test(u)) try{ URL.revokeObjectURL(u); }catch(_){} });
    this._urls.clear();
  },
};
