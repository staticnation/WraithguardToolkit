/* Gardenfell, 25_sky.js. Copyright (c) 2026 Robin Hjelte. MIT License; see page-source/LICENSE. */
/* =====================================================================================
   The game's sky — round 13.

   Robin sent four in-game shots of one spot (6:00, noon, 18:00, midnight) beside
   Gardenfell's, and G7's branch of MGE XE. What MGE draws turned out not to be a
   physical sky at all: it is Morrowind's own weather colour ramp — sky, fog, ambient
   and sun colours at sunrise, day, sunset and night, per weather, from Morrowind.ini's
   `[Weather X]` blocks — interpolated by the game hour exactly as the game does, bent
   by a small empirical formula (`fogColourScatter` in XE Common.fx) with three
   scattering constants, and fogged exponentially by distances out of `mge3\MGE.ini`.
   Weather Adjuster, an MWSE mod, swaps the ramp and the constants per *region*.

   This module holds the ramp and answers "what colour is everything at this hour" —
   `Sky.at(hour)`. The engine reads the three files (`gardenfell_install::weather`); the shaders
   in 06_gl.js are a port of MGE's formulas fed from here. Nothing in it touches where
   grass goes.

   The interpolation is the game's own (Morrowind.exe, cs-ghidra/archive/r20.md): night → sunrise
   colour → day → sunset colour → night, with each of the four colour kinds (sky, fog,
   ambient, sun) having its own pre/post times. The sunrise window runs from Sunrise Time
   minus pre to Sunrise Time plus Sunrise Duration plus post; the first half of it fades
   night into the sunrise colour, the second half the sunrise colour into day, so the
   sunrise colour peaks at the window's midpoint, not at Sunrise Time. The sunset window
   is the same around Sunset Time.
   ===================================================================================== */
const Sky={
  data:null,          // the engine's `atmosphere` reply, once an install is connected
  /* Clear, and only Clear (round 17h). The picker and the other nine ramps went with
     the weather effects; the name stays because the ini, Weather Adjuster and MGE all
     key their settings by it. */
  weather:'Clear',
  /** The ten weathers, as the ini and MGE name them (weather.rs WEATHERS). */
  WEATHERS:['Clear','Cloudy','Foggy','Overcast','Rain','Thunderstorm','Ashstorm','Blight','Snow','Blizzard'],
  /** Wonders of Water's per-weather multipliers (NullCascade, MIT; its config.lua), on
      MGE's caustics and wave height: calm and faint in fair weather, rough and bright in
      storms. Keyed by the game's weather names. */
  WOW_WEATHER:{Clear:{caustics:0.2,waveHeight:0.2}, Cloudy:{caustics:0.4,waveHeight:0.4}, Foggy:{caustics:0.1,waveHeight:0.1},
               Overcast:{caustics:0.4,waveHeight:0.4}, Rain:{caustics:1.2,waveHeight:1.2}, Thunderstorm:{caustics:2.0,waveHeight:2.0},
               Ashstorm:{caustics:1.5,waveHeight:1.5}, Blight:{caustics:1.8,waveHeight:1.8}, Snow:{caustics:0.2,waveHeight:0.2},
               Blizzard:{caustics:0.5,waveHeight:0.5}},
  /** The multipliers for the current weather: Wonders of Water's in an exterior (or a room
      that behaves as one), and in a true interior caustics as they are and no waves. */
  wowNow(room){
    if(room && !room.quasi) return {caustics:1.0, waveHeight:0.0};
    return this.WOW_WEATHER[this.weather] || {caustics:1.0, waveHeight:1.0};
  },
  hour:15,
  region:'',          // the loaded cell's region — picks the Weather Adjuster preset
  /* MGE's own scattering constants (distantinit.cpp), used when no preset says. */
  DEFAULT_SCATTER:{outscatter:[0.07,0.36,0.76], inscatter:[0.25,0.38,0.48],
                   skylight:[0.4456,0.6194,1.0], skylightMix:0.44},

  /** Asks the engine. Quiet when nothing is connected: the sky then keeps its defaults. */
  async load(){
    this.data=null;
    // Another install: its regions' weathers are rolled afresh, and set at once.
    this.regions=new Map(); this._snap=true; this.next=null; this.blend=0; this._moonMemo=null; this._moonHeld=null; this._askedRegions=false;
    if(typeof Engine==='undefined' || !Engine.has()) return null;
    try{ this.data=await Engine.call('atmosphere'); }catch(e){ this.data=null; }
    if(App.R) App.R.dirty=true;
    this.showSources();
    this.applyInstallPost();
    return this.data;
  },
  /* Round 18i: what the install's post chain says about the two post switches the preview
     has: `{ssao, sunshafts}` booleans, or null when no chain was read. */
  installPost(){
    const p=this.data && this.data.renderer && this.data.renderer.post;
    if(!p || !p.found) return null;
    return {ssao:!!p.ssao, sunshafts:!!p.sunshafts, fxaa:!!p.fxaa, dof:!!p.dof, bloom:!!p.bloom};   // Wraithguard: and the bloom   // 18do: and FXAA. 18dy: and the depth of field
  },
  /* The switches a profile left unset take the chain's answer, once (19_settings.js). */
  /* Round 18ee: what the install says about the sun's shadows - MGE's own two settings
     (`[distant_land.shadows] enabled`, `map_resolution`, or Sun Shadows / Sun Shadow Map
     Resolution in the GUI, or OpenMW's `[Shadows]`), read by the engine into
     `renderer.shadows`. Null when no install was read, so the switch keeps its default
     and the map its own. */
  installShadows(){
    const s=this.data && this.data.renderer && this.data.renderer.shadows;
    if(!s || !s.found) return null;
    return {enabled:!!s.enabled, resolution:(s.resolution!=null && isFinite(s.resolution) && s.resolution>0)? +s.resolution : null};
  },
  /* Wraithguard: not taken - the install's post chain still decides sunshafts, FXAA, DOF and
     bloom here (the viewer previews what the install will look like). Gardenfell's note:
     Round 18ew: **the post chain no longer decides anything but the occlusion.** Robin:
     "Depth of field, FXAA and Sunshafts I want to have always on, no matter what the
     install says. MGE water should also be always on. Sun shadows and fog distance can be
     kept as is now, read from the install."
     So those four start on in the markup and nothing here reaches for them. The occlusion
     keeps its handshake because it is the one 18i was written for and the one 18v then
     pinned *off* in a new profile's own file - a profile written before either round still
     has no `ssao` key, and this is what answers it. The sun's shadows keep theirs at his
     word. `installPost` still reads all four, because the Settings note reports what the
     install has whether or not the preview follows it. */
  applyInstallPost(){
    // Wraithguard: the normal and specular maps in cells, as the setup has them.
    if(typeof WgViewport==='object' && WgViewport.installMaps) WgViewport.installMaps();
    const u=App._postUnset; const p=this.installPost();
    if(!u) return;
    const set=(sel,v)=>{ const el=document.getElementById(sel); if(!el || el.checked===v) return; el.checked=v; el.dispatchEvent(new Event('change')); };
    // Wraithguard keeps the handshake for all of these: the install decides when it says
    // anything (`p` null when it says nothing). Sunshafts, FXAA and DOF start on in the
    // markup, as Gardenfell 18ew has them, so "else on" (Static, 2026-10-12). The `&& p`
    // guard is 18ew's.
    if(u.ssao && p){ set('p_ssao', p.ssao); u.ssao=false; }
    if(u.sunshafts && p){ set('p_shafts', p.sunshafts); u.sunshafts=false; }
    if(u.fxaa && p){ set('p_fxaa', p.fxaa); u.fxaa=false; }
    if(u.dof && p){ set('p_dof', p.dof); u.dof=false; }
    if(u.bloom && p){ set('p_bloom', p.bloom); u.bloom=false; }
    /* The sun's shadows are not one of the post chain's shaders - they are Distant
       Land's own pass - so they have their own reply and their own first-run handshake. */
    const sh=this.installShadows();
    if(u.shadows && sh){ set('p_shadows', sh.enabled); u.shadows=false; }
  },
  has(){ return !!(this.data && this.data.ini && this.data.ini.weathers); },
  /** The Weather Adjuster preset for the current region, or null. */
  preset(){
    const a=this.data && this.data.adjuster;
    if(!a || !a.presets) return null;
    const name=(a.regions||{})[this.region] || (a.regions||{})[String(this.region).trim()];
    return a.presets[name] || a.presets['default'] || null;
  },
  presetName(){
    const a=this.data && this.data.adjuster;
    if(!a || !a.presets) return '';
    const name=(a.regions||{})[this.region];
    return (name && a.presets[name])? name : (a.presets['default']? 'default' : '');
  },

  /* The ramp for one weather: the ini's four-stop colours, with the preset's colours
     laid over where it has them, and the scattering constants. Colours are 0..1. */
  ramp(weather){
    if(weather==null) weather=this.weather;
    const ini=this.has()? (this.data.ini.weathers[weather] || this.data.ini.weathers.Clear) : null;
    const dflt=(c)=>[[c,c,c],[c,c,c],[c,c,c],[c,c,c]];
    const r={
      sky:     ini? ini.sky.map(c=>c.slice()) : [[0.46,0.55,0.64],[0.37,0.53,0.80],[0.22,0.35,0.51],[0.035,0.039,0.043]],
      fog:     ini? ini.fog.map(c=>c.slice()) : [[1,0.74,0.62],[0.81,0.89,1],[1,0.74,0.62],[0.035,0.039,0.043]],
      ambient: ini? ini.ambient.map(c=>c.slice()) : [[0.18,0.26,0.38],[0.54,0.55,0.63],[0.27,0.29,0.38],[0.13,0.14,0.16]],
      sun:     ini? ini.sun.map(c=>c.slice()) : [[0.95,0.62,0.47],[1,0.99,0.93],[1,0.45,0.31],[0.23,0.38,0.69]],
      sunDisc: ini? ini.sunDisc.slice() : [1,0.74,0.62],
      cloud:   ini? ini.cloud : '',
      scatter: Object.assign({}, this.DEFAULT_SCATTER),
      // How fast the cloud sheet drifts (the ini's `Cloud Speed`).
      cloudSpeed: (ini && ini.cloudSpeed!=null)? +ini.cloudSpeed : 1,
      // How far into a change its clouds are fully in (the ini's `Clouds Maximum Percent`; cs-ghidra/archive/r52_sky.md 7).
      cloudsMaxPercent: (ini && ini.cloudsMaxPercent!=null && isFinite(ini.cloudsMaxPercent))? +ini.cloudsMaxPercent : 1,
    };
    void dflt;
    const p=this.preset();
    if(p){
      const w=p[weather];
      const stops=['Sunrise','Day','Sunset','Night'];
      if(w){
        for(const [key,pre] of [['sky','sky'],['fog','fog'],['ambient','ambient'],['sun','sun']]){
          stops.forEach((s,i)=>{ const c=w[pre+s+'Color']; if(c && c.length>=3) r[key][i]=[+c[0],+c[1],+c[2]]; });
        }
        if(w.sundiscSunsetColor) r.sunDisc=w.sundiscSunsetColor.slice(0,3).map(Number);
      }
      if(p.outscatter) r.scatter.outscatter=p.outscatter.slice(0,3).map(Number);
      if(p.inscatter) r.scatter.inscatter=p.inscatter.slice(0,3).map(Number);
      if(p.skylightScatter) r.scatter.skylight=p.skylightScatter.slice(0,3).map(Number);
      if(p.skylightScatterMix!=null) r.scatter.skylightMix=+p.skylightScatterMix;
    }
    return r;
  },

  /** The game's timings, with the vanilla numbers behind them. */
  timing(){
    const t=(this.has() && this.data.ini.timing) || {};
    const g=(k,d)=> (t[k]!=null && isFinite(t[k]))? +t[k] : d;
    return {
      sunrise:g('sunrise',6), sunset:g('sunset',18),
      sunriseDuration:g('sunriseDuration',2), sunsetDuration:g('sunsetDuration',2),
      sky:     [g('skyPreSunrise',0.5), g('skyPostSunrise',1), g('skyPreSunset',1.5), g('skyPostSunset',0.5)],
      ambient: [g('ambientPreSunrise',0.5), g('ambientPostSunrise',2), g('ambientPreSunset',1), g('ambientPostSunset',1.25)],
      fog:     [g('fogPreSunrise',0.5), g('fogPostSunrise',1), g('fogPreSunset',2), g('fogPostSunset',1)],
      sun:     [g('sunPreSunrise',0), g('sunPostSunrise',0), g('sunPreSunset',1), g('sunPostSunset',1.25)],
      /* r20 section 5/3: keys the game reads that the engine's `timing` block may not carry
         yet (the Rust reader lives in the vendored gardenfell crate); the game's own code
         defaults stand in then. */
      fogDepthChangeSpeed: g('fogDepthChangeSpeed',1), sunGlareFaderMax: g('sunGlareFaderMax',0.8),
      sunGlareFaderAngleMax: g('sunGlareFaderAngleMax',15),   // degrees (r27 item 3; ini default 15)
      sunGlareFaderColor: this._glareColor(t.sunGlareFaderColor),
      precipGravity: g('precipGravity',300),   // the rain's fall, units a second: the code default (cs-ghidra/archive/r52_sky.md 6)
      timescaleClouds: t.timescaleClouds===true || t.timescaleClouds===1,   // the clouds scroll by game hours (cs-ghidra/archive/r52_sky.md 7)
    };
  },

  /* One colour kind at one hour, by the game's rule (r20 section 4, high confidence). `stops`
     is [sunrise, day, sunset, night]; `pp` the kind's four pre/post times. Each window
     is split at its midpoint: the first half fades into the sunrise (sunset) colour, the
     second half out of it. */
  _lerp(a,b,t){ t=Math.max(0,Math.min(1,t)); return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]; },
  interp(stops,pp,hour,T){
    const [preSunrise,postSunrise,preSunset,postSunset]=pp;
    const [sunrise,day,sunset,night]=stops;
    const riseA=T.sunrise-preSunrise, riseB=T.sunrise+T.sunriseDuration+postSunrise;
    const setA=T.sunset-preSunset,   setB=T.sunset+T.sunsetDuration+postSunset;
    const riseM=(riseA+riseB)/2, setM=(setA+setB)/2;
    const f=(h,a,b)=>(h-a)/Math.max(1e-4,b-a);
    if(hour < riseA || hour > setB) return night.slice();
    if(hour <= riseB){
      return hour<=riseM? this._lerp(night,sunrise,f(hour,riseA,riseM)) : this._lerp(sunrise,day,f(hour,riseM,riseB));
    }
    if(hour < setA) return day.slice();
    return hour<=setM? this._lerp(day,sunset,f(hour,setA,setM)) : this._lerp(sunset,night,f(hour,setM,setB));
  },

  /* Where the sun is, by the game's own constants (r20 section 2). The game (Morrowind.exe
     FUN_0043ff80) sets -400, 75 and -100 in its constructor and moves along a straight
     line, not a circle: over the day x = (1 - 2f) * -400 with f the fraction from
     Sunrise Time to Sunset Time + Sunset Duration, and the light sits at (-x, -75,
     400 - |x|), a tent peaking at x = 0. High confidence for the constants and the light.
     At night the same formula runs with x = (2g - 1) * -400, g being the fraction of the
     night, so the light goes back over the top. The tilt of -0.268 is OpenMW's, not the
     game's.
     The disc's own frame (where node (x, 75, -100) lands on screen) is not resolved in
     r20 (medium), so it is left as before: the day's tent above the horizon, and the
     night's mirror image below it so the disc continues smoothly and sets on the horizon
     (round 17, Robin: "it feels like the sun teleports"). The light is not the disc: see
     `sunLightDir`. */
  sunDir(hour,T){
    const {lx, up}=this.sunX(hour,T);
    const d=[lx,-75,up*(400-Math.abs(lx))];
    const l=Math.hypot(d[0],d[1],d[2]);
    return [d[0]/l,d[1]/l,d[2]/l];
  },
  /** -x of the game's sun formulas at this hour (400 at sunrise to -400 at the end of sunset, and back over
      the night), with `up` 1 by day and -1 at night. `sunDir` and `sunLightDir` share it. */
  sunX(hour,T){
    const dayEnd=T.sunset+T.sunsetDuration;
    if(hour>=T.sunrise && hour<=dayEnd){
      const f=(hour-T.sunrise)/Math.max(1e-4,dayEnd-T.sunrise);
      return {lx:400*(1-2*f), up:1};
    }
    const h = hour < T.sunrise ? hour+24 : hour;
    const g=(h-dayEnd)/Math.max(1e-4,24-dayEnd+T.sunrise);
    return {lx:400*(2*g-1), up:-1};    // x = (2g - 1) * -400, so -x = 400 * (2g - 1)
  },
  /* The direction towards the game's light (r52_misc 13, H): sgSkyLight travels along (x, 75, -100), so it comes
     from (-x, -75, 100), always 75 to the south and 100 up (about 53 degrees high at noon), by night as by day.
     The disc's tent is separate. */
  sunLightDir(hour,T){
    const lx=this.sunX(hour,T).lx, l=Math.hypot(lx,75,100);
    return [lx/l,-75/l,100/l];
  },
  /* The sun disc's alpha, by the game's own rule (r23 section 2, end of ComputeSunColor 0043f5f0,
     high confidence): zero before Sunrise Time, a ramp up over Sunrise Duration, one until
     Sunset Time, a ramp down over Sunset Duration, zero after. Not a half-hour fade and
     not a product with anything: the weather's Glare View is applied by `at()` as a min().
     MGE flips its sun below the horizon when this is zero, so the sky at night is lit from
     below rather than by a sun that never set. */
  sunVis(hour,T){
    const up=Math.max(1e-4,T.sunriseDuration), down=Math.max(1e-4,T.sunsetDuration);
    if(hour < T.sunrise) return 0;
    if(hour < T.sunrise+up) return (hour-T.sunrise)/up;
    if(hour <= T.sunset) return 1;
    if(hour < T.sunset+down) return 1-(hour-T.sunset)/down;
    return 0;
  },
  /* The disc's color (r23 section 2, high confidence): white until Sunset Time minus Sun
     Pre-Sunset Time, then a linear blend to the weather's Sun Disc Sunset Color reached at
     Sunset Time and kept after. Sunrise has no tint. */
  sunDiscColor(hour,T,sunset){
    const pre=Math.max(0,T.sun[2]);
    const t=pre>0? (hour-(T.sunset-pre))/pre : (hour>=T.sunset? 1 : 0);
    return this._lerp([1,1,1],sunset,Math.max(0,Math.min(1,t)));
  },
  /* The game's sun glare strength (r20 section 3, FUN_00442570; the lens-glare overlay,
     not the disc): zero before Sunrise Time and after Sunset Time, a triangle peaking at
     1 at the midpoint, times Sun Glare Fader Max (clamped 0-1, default 0.8), times the
     weather's Glare View. Nothing in the renderer reads it yet. */
  sunGlare(hour,T,glareView){
    const a=T.sunrise, b=T.sunset;
    if(!(hour>a && hour<b)) return 0;
    const m=(a+b)/2;
    const tri=hour<=m? (hour-a)/Math.max(1e-4,m-a) : (b-hour)/Math.max(1e-4,b-m);
    const fader=Math.max(0,Math.min(1,T.sunGlareFaderMax!=null? T.sunGlareFaderMax : 0.8));
    return tri*fader*(glareView==null? 1 : glareView);
  },

  /* r27 item 3: "Sun Glare Fader Color", sent by the Rust reader as [r,g,b] 0-255 only when the
     ini has it. Without it the game uses "255,255,255", white (the default string it passes to
     the ini read in its weather manager, read in Ghidra); "15.0" degrees likewise for the angle. */
  _glareColor(c){
    const ok=Array.isArray(c) && c.length===3 && c.every(v=>isFinite(v));
    return (ok? c.map(v=>Math.max(0,Math.min(255,+v))) : [255,255,255]).map(v=>v/255);
  },
  /* The full-screen glare fader's alpha (r27 item 3, UpdateSunPosition): `sunGlare` (Glare
     View x the sunrise-to-sunset triangle x Sun Glare Fader Max, from `at()`) times
     max(0, 1 - angle / Sun Glare Fader Angle Max). `angleDeg` is the angle between the
     camera's view direction and the sun, in degrees. No occlusion test, as in the game. */
  glareFaderAlpha(sunGlare,angleDeg,angleMaxDeg){
    const m=(angleMaxDeg>0 && isFinite(angleMaxDeg))? +angleMaxDeg : 15;
    if(!(sunGlare>0) || !isFinite(angleDeg)) return 0;
    return sunGlare*Math.max(0,1-Math.max(0,angleDeg)/m);
  },
  /* Degrees between two direction vectors (any length). */
  angleDeg(a,b){
    const la=Math.hypot(a[0],a[1],a[2]), lb=Math.hypot(b[0],b[1],b[2]);
    if(!(la>0 && lb>0)) return 180;
    const d=(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/(la*lb);
    return Math.acos(Math.max(-1,Math.min(1,d)))*180/Math.PI;
  },

  /* How visible the stars are, 0..1, by the game's rule (r20 section 1, FUN_00440940, high
     confidence). Stars Post-Sunset Start puts the fade-in at Sunset Time + post, and
     Stars Pre-Sunrise Finish puts the fade-out's START at Sunrise Time - pre (not its
     end); each fade lasts Stars Fading Duration. Vanilla: in 19-21, full 21-04, out
     04-06. No midnight wrap; `glare` (the weather's Glare View) multiplies the result,
     which is hidden below 0.001. */
  stars(hour,T,glare){
    const t=(this.has() && this.data.ini.timing) || {};
    const g=(k,d)=> (t[k]!=null && isFinite(t[k]))? +t[k] : d;
    const post=g('starsPostSunsetStart',1), fade=g('starsFadingDuration',2), pre=g('starsPreSunriseFinish',2);
    const on0=T.sunset+post, on1=on0+fade;             // fading in
    const off0=T.sunrise-pre, off1=off0+fade;          // fading out
    const q=Math.max(1e-4,fade);
    let v;
    if(hour>=on0 && hour<on1) v=(hour-on0)/q;
    else if(hour>=off0 && hour<off1) v=1-(hour-off0)/q;
    else v=(hour>=on1 || hour<off0)? 1 : 0;
    v*=(glare==null? 1 : glare);
    return v<0.001? 0 : v;
  },

  /* =====================================================================================
     The weather simulation (cs-ghidra/archive/r43_sky.md 1). Off by default: the Weather picker's
     choice stands, as before. With "Weather changes" on (`simulate`) the game's rules run:
     - every region has a current weather, rolled from its REGN chances (the ten signed bytes,
       `rand() % 100` against their running sum; past a total under 100 it keeps its
       weather), once when first seen and again for every region each time the clock passes
       the next change, which moves on by [Weather] Hours Between Weather Changes (12);
     - the weather follows the player's region (here the camera's exterior cell): with no
       current weather it is set at once, otherwise a transition starts (only when none is
       under way), blend 0.01 growing by dt x the incoming weather's Transition Delta, and at
       1 the incoming one becomes current;
     - ChangeWeather sets one region's weather, ModRegion its chances and rolls again; what
       is seen changes only when the player is in that region, and then by a transition.
     The region list is 70_wg_regions.js's (`regions_list`, with each region's chances).
     ===================================================================================== */
  simulate:false,
  next:null, blend:0,             // the weather fading in, and how far (manager +0x40, +0x170)
  /* Days passed, counted on by the clock crossing midnight. It starts from the scripts'
     DaysPassed global when they have it (a save or a script setting it), else at 1, as a new
     game writes it (cs-ghidra/archive/r52_sky.md 2). */
  days:1,
  _daysTaken:null,                // the DaysPassed value last taken
  _hourSeen:null, _nextChange:null,
  regions:new Map(),              // lower region id -> {idx, chances|null (null: the REGN's)}
  playerRegion:null,              // the region `step` last found the player in (null: not yet)
  _snap:true,                     // no current weather yet (game start, an interior): set at once
  rand(){ return Math.random(); },
  /** Transition Delta's code defaults, used when the ini gives none (cs-ghidra/archive/r52_sky.md 6). */
  TRANSITION_DELTA:{Clear:0.03, Cloudy:0.03, Foggy:0.03, Overcast:0.03, Rain:0.03, Thunderstorm:0.04, Ashstorm:0.035,
                    Blight:0.04, Snow:0.03, Blizzard:0.03},
  /** The weather's index in the game's order (Clear 0 .. Blizzard 9), -1 for none. */
  index(name){ return this.WEATHERS.indexOf(String(name||'')); },
  /** A weather record's number (records_json: the ini or openmw.cfg), else `def`. */
  rec(weather, key, def){
    const r=this.data && this.data.records && this.data.records.weathers && this.data.records.weathers[weather];
    return (r && r[key]!=null && isFinite(r[key]))? +r[key] : def;
  },
  hoursBetween(){
    const t=(this.has() && this.data.ini.timing) || {};
    const v=+t.hoursBetweenWeatherChanges;
    return (isFinite(v) && v>0)? v : 12;   // the [Weather] key's code default (r43 1)
  },
  /** The weights now: [[current, 1 - blend], [next, blend]] (one entry with no transition). */
  mix(){
    const out=[[this.weather, 1]];
    if(this.next && this.blend>0 && this.next!==this.weather){ out[0][1]=1-this.blend; out.push([this.next, this.blend]); }
    return out;
  },
  /** One roll of a region's chances (RollRegionWeatherFromChances 0x4812a0): the first
   *  index whose running sum passes `rand() % 100`; `keep` when the roll lands past them. */
  roll(chances, keep){
    const r=Math.floor(this.rand()*32768)%100;
    let sum=0;
    for(let i=0;i<Math.min(10, chances.length);i++){ sum+=chances[i]; if(sum>r) return i; }
    return keep;
  },
  /** The REGN's chances for a region, as signed bytes (eight in a record without Snow and Blizzard). */
  regnChances(id){
    const R=typeof WgRegions==='object' && WgRegions.byId && WgRegions.byId.get(String(id||'').toLowerCase());
    return (R && Array.isArray(R.weather) && R.weather.length)? R.weather.map(v=>((+v|0)<<24)>>24) : null;
  },
  /** A region's state, rolled when first asked for (the game rolls every region at start);
   *  null for a region whose chances are not known (no REGN, or the list not read yet). */
  regionState(id){
    const k=String(id||'').toLowerCase(); if(!k) return null;
    let e=this.regions.get(k);
    if(!e){
      const c=this.regnChances(k); if(!c) return null;
      e={idx:-1, chances:null}; e.idx=Math.max(0, this.roll(c, 0)); this.regions.set(k, e);
    }
    return e;
  },
  rollAll(){
    const ids=new Set(this.regions.keys());
    if(typeof WgRegions==='object' && WgRegions.list) for(const r of WgRegions.list) ids.add(String(r.id).toLowerCase());
    for(const k of ids){
      const e=this.regions.get(k);
      if(!e){ this.regionState(k); continue; }
      const c=e.chances || this.regnChances(k);
      if(c) e.idx=this.roll(c, e.idx);
    }
  },
  /** The clock, by the shortest way round from the hour last seen, so the days passed count
   *  up across midnight (and back down when the slider goes back over it; never below 0). */
  clockTo(hour){
    hour=((+hour||0)%24+24)%24;
    const dp=this.daysPassedGlobal();
    if(dp!=null && dp!==this._daysTaken){ this._daysTaken=dp; this.days=Math.max(0, Math.floor(dp)); }
    if(this._hourSeen==null){ this._hourSeen=hour; return; }
    const dh=((hour-this._hourSeen+12)%24+24)%24-12;
    const abs=Math.max(0, this.days*24+this._hourSeen+dh);
    this.days=Math.floor(abs/24); this._hourSeen=hour;
  },
  /** The scripts' DaysPassed global (73_wg_scripts.js), or null when they do not have it. */
  daysPassedGlobal(){
    const g=typeof WgScripts==='object' && WgScripts && WgScripts.state && WgScripts.state.globals && WgScripts.state.globals.get('dayspassed');
    return (g && isFinite(+g.v))? +g.v : null;
  },
  absHour(){ return this.days*24+(this._hourSeen||0); },
  /** The weather timer (WeatherChangeTimerTick 0x441990): true once the clock has passed
   *  the next change, which then moves on by Hours Between Weather Changes. */
  timerFires(){
    const now=this.absHour(), H=this.hoursBetween();
    if(this._nextChange==null){ this._nextChange=now+H; return false; }
    if(now<=this._nextChange) return false;
    this._nextChange+=H;
    return true;
  },
  /** The region under the eye (scene coordinates), as the sounds find it; the loaded
   *  cell's when the eye is over none of the scene's exteriors; '' in an interior. */
  regionUnder(eye){
    const sc=typeof App==='object' && App._scene;
    if(!sc || !sc.centre) return this.region||'';
    if(sc.centre.kind==='int') return sc.centre.region||'';
    if(eye){
      const o=sc.origin||[0,0], gx=Math.floor((eye[0]+o[0])/8192), gy=Math.floor((eye[1]+o[1])/8192);
      const c=(sc.cells||[]).find(c=>c && c.kind!=='int' && c.gx===gx && c.gy===gy);
      if(c) return c.region||'';
    }
    return sc.centre.region||this.region||'';
  },
  setImmediate(idx){ this.weather=this.WEATHERS[idx]||'Clear'; this.next=null; this.blend=0; this.precipSnap++; this._shown(); },
  startTransition(idx){
    if(this.blend!==0) return;   // StartWeatherTransition 0x441a10: only when none is under way
    this.next=this.WEATHERS[idx]||'Clear'; this.blend=0.01;
    this._wind={};   // and the winds start again from their base (r43 1)
  },
  /** One frame of the weather: the clock, the timer, following the region, the blend, the
   *  thunder. `dt` real seconds; `outdoors` false in a true interior. True while something
   *  is changing (the frame should be drawn again). */
  step(dt, hour, eye, outdoors){
    dt=Math.max(0, Math.min(0.5, +dt||0));
    this.clockTo(hour);
    let busy=false;
    // Where the player is: '' in a true interior, which has no weather of its own.
    this.playerRegion=outdoors===false? '' : this.regionUnder(eye);
    // The eye in world units, for the storms' wind.
    { const sc=typeof App==='object' && App._scene, o=(sc && sc.origin)||[0,0];
      this._windEye=eye? [eye[0]+o[0], eye[1]+o[1]] : null; }
    if(this.simulate){
      // The regions' chances: 70_wg_regions.js's list, asked for once per install (`load` clears the flag).
      if(!this._askedRegions && typeof WgRegions==='object' && WgRegions.load && !(WgRegions.list && WgRegions.list.length)
         && !WgRegions._loading && typeof Engine==='object' && Engine.has && Engine.has()){
        this._askedRegions=true; WgRegions.load();
      }
      if(this.timerFires()) this.rollAll();
      if(outdoors===false){ this._snap=true; }
      else {
        const e=this.regionState(this.playerRegion);
        if(e && e.idx>=0 && e.idx!==this.index(this.weather)){
          if(this._snap) this.setImmediate(e.idx); else this.startTransition(e.idx);
        }
        if(e) this._snap=false;
      }
      // GUESS_UpdateWeatherFog 0x440c80: at 1 the incoming weather is current; below, it grows.
      if(this.blend>=1){ this.weather=this.next||this.weather; this.next=null; this.blend=0; this._shown(); }
      if(this.blend>0){
        const d=this.rec(this.next, 'transitionDelta', this.TRANSITION_DELTA[this.next]||0.03);
        this.blend=Math.min(1, this.blend+dt*d);
        busy=true;
      }
    }
    this.windStep();
    if(outdoors!==false){ if(this.thunder(dt)) busy=true; }
    else this.flash=0;   // a true interior has the cell's colours, not the weather's
    if(this.flash>0) busy=true;   // a lightning flash fading
    return busy;
  },
  /** The picker shows the weather the simulation settled on (no change event: that is the
   *  person's own pick), and the frame and the sources line follow. */
  _shown(){
    const el=typeof document==='object' && document.getElementById && document.getElementById('p_weather');
    const i=this.index(this.weather);
    if(el && i>=0 && el.selectedIndex!==i) el.selectedIndex=i;
    if(typeof App==='object' && App.R){ App.R.opts.weather=this.weather; App.R.dirty=true; }
    if(this.data && this.showSources) try{ this.showSources(); }catch(_){}
  },
  /** The Weather picker: a fixed weather with the simulation off; with it on, the player's
   *  region's weather (as ChangeWeather on it), which the simulation then fades to. */
  pick(name){
    if(this.index(name)<0) name='Clear';
    if(this.simulate){
      const reg=this.playerRegion!=null? this.playerRegion : this.region;
      const e=this.regionState(reg);
      if(e){ e.idx=this.index(name); return; }
    }
    this.weather=name; this.next=null; this.blend=0; this.precipSnap++;
  },
  setSimulate(on){
    this.simulate=!!on;
    if(!this.simulate){ if(this.next && this.blend>=0.5) this.weather=this.next; this.next=null; this.blend=0; this._shown(); }
    else { this._snap=false; this._nextChange=null; }
  },
  /** Script ChangeWeather (SetRegionCurrentWeatherIndex 0x4812f0): the region's weather is
   *  `idx`; `here` when the player is in that region (only then does the view change). */
  changeWeather(region, idx){
    const k=String(region||'').toLowerCase();
    let e=this.regions.get(k);
    if(!e){ e={idx, chances:null}; this.regions.set(k, e); }
    e.idx=idx;
    return {here:this.isPlayerRegion(k), idx};
  },
  /** Script ModRegion: the ten chances written (each a byte), then rolled again at once. */
  modRegion(region, chances){
    const k=String(region||'').toLowerCase();
    const c=chances.slice(0,10).map(v=>((Math.trunc(+v)||0)<<24)>>24);
    while(c.length<10) c.push(0);
    let e=this.regions.get(k);
    if(!e){ e={idx:0, chances:null}; this.regions.set(k, e); }
    e.chances=c; e.idx=this.roll(c, e.idx);
    return {here:this.isPlayerRegion(k), idx:e.idx};
  },
  isPlayerRegion(k){
    const p=String(this.playerRegion!=null? this.playerRegion : (this.region || '')).toLowerCase();
    return !!k && k===p;
  },

  /* ---- Thunder (UpdateThunderWeather 0x44c760, r43 4; cs-ghidra/archive/r52_sky.md 4) --------------
     Thunderstorm's own update: while its weight w is at least Thunder Threshold, each frame
     a strike when rand01 <= 0.2 x w x Thunder Frequency x dt. A strike picks one of the n
     thunder sounds the setup has, sound i (from 0), and adds (n - i) / n to the flash level
     (1, 3/4, 1/2, 1/4 with four; set to 1 with none); on frames without one the level falls by
     dt x Flash Decrement, to 0. Code defaults 0.10, 0.70 and 4; the ini supplies its own.
     The level is added to the sun and fog colours (all four times of day), each channel capped
     at 1, before the underwater blend; the ambient and the sky do not take it (`at`). */
  flash:0,
  thunder(dt){
    let any=false, struck=false;
    for(const [name, w] of this.mix()){
      if(name!=='Thunderstorm' || !(w>0)) continue;
      const th=this.rec(name, 'thunderThreshold', 0.7);
      if(w<th) continue;
      any=true;
      const f=this.rec(name, 'thunderFrequency', 0.1);
      if(this.rand()<=0.2*w*f*dt){ this.strike(name); struck=true; }
    }
    if(!struck && this.flash>0) this.flash=Math.max(0, this.flash-dt*this.rec('Thunderstorm', 'flashDecrement', 4));
    return any;
  },
  strikes:0,
  /** The weather's thunder sounds that are set (Weather_<name>_Thunder_Sound_ID_0..3, 63_wg_sound.js). */
  thunderSounds(name){
    if(typeof WgSound!=='object' || !WgSound.fbSound) return 0;
    let n=0;
    for(let i=0;i<4;i++) if(WgSound.fbSound('Weather_'+name+'_Thunder_Sound_ID_'+i)) n++;
    return n;
  },
  strike(name){
    this.strikes++;
    const n=this.thunderSounds(name);
    const i=n? Math.min(n-1, Math.floor(this.rand()*n)) : 0;
    this.flash=n? this.flash+(n-i)/n : 1;
    const R=typeof App==='object' && App.R;
    if(R) R.dirty=true;
    // The clap: sound i of the n, the one the flash was sized by.
    if(typeof WgSound==='object' && WgSound.thunder && WgSound.place && WgSound.place.on) WgSound.thunder(name, i);
  },

  /* ---- Wind (cs-ghidra/archive/r52_sky.md 3) ------------------------------------------------------
     Each weather's base speed is min(Wind Speed x 8, 70). Each frame its stored speed (the
     base when none) moves by (rand - 0.5) x k x base, and the step is kept only while the result
     stays strictly between base / 2 and 2 x base: k is 0.5 for rain and thunder, 1 for the
     others, so the walk goes with the frame rate, as in the game. A transition starts every
     weather from its base again. The wind blows toward +Y (ash and blight: away from Red
     Mountain, r43 4), and the blend is current x (1 - t) + next x t. */
  _wind:{}, _windEye:null,
  windBase(name){ return Math.min(70, Math.max(0, this.rec(name, 'windSpeed', 0))*8); },
  windStep(){
    for(const [name] of this.mix()){
      const base=this.windBase(name);
      const k=this.RAIN_KINDS.includes(name)? 0.5 : 1;
      const cur=this._wind[name] || base;
      const nx=cur+(this.rand()-0.5)*k*base;
      this._wind[name]=(nx>base/2 && nx<2*base)? nx : cur;
    }
  },
  /** The blended wind now, [x, y] in units a second. `eye` (world x, y) turns an ash or blight
   *  storm's away from Red Mountain; without it, or anywhere else, it blows toward +Y. */
  windNow(eye){
    const v=[0, 0];
    for(const [name, w] of this.mix()){
      const s=(this._wind[name] || this.windBase(name))*w;
      let d=[0, 1];
      if(eye && (name==='Ashstorm' || name==='Blight')){
        const dx=eye[0]-25000, dy=eye[1]-70000, L=Math.hypot(dx, dy);
        if(L>0) d=[dx/L, dy/L];
      }
      v[0]+=d[0]*s; v[1]+=d[1]*s;
    }
    return v;
  },

  /* ---- Weather loop sounds (cs-ghidra/archive/r52_sky.md 5), for 63_wg_sound.js -------------------
     Each weather in the blend: its ambient loop at volume x w, playing from w >= 0.05 and
     stopped below; a rain weather's rain loop at volume x (w - Rain Threshold) /
     (1 - Threshold), clamped to 0..1, or x w while both sides of a change are rain or thunder.
     Thunder claps play at the full effects volume. */
  loopGains(){
    const mix=this.mix();
    const bothRain=mix.length>1 && mix.every(([n])=>this.RAIN_KINDS.includes(n));
    return mix.map(([name, w])=>{
      let rain=0;
      if(this.RAIN_KINDS.includes(name)){
        const T=this.rainParams(name).threshold;
        rain=bothRain? w : Math.max(0, Math.min(1, (w-T)/(1-T)));
      }
      return {weather:name, ambient:w>=0.05? w : 0, rain};
    });
  },

  /* ---- Rain (UpdateRainWeather 0x44ab50, r43 4) -----------------------------------------
     From the weather record, not OpenMW's constants: the drops wanted are
     floor((w - Rain Threshold) x Max Raindrops / (1 - Threshold)) for the weather's weight w
     (none at or under the threshold), spawned at (wanted - active) x dt / Rain Entrance
     Speed a second. The rain leans with the blended wind (`windNow`, its walk included) by
     atan(speed x 0.02) (r52 3). Code defaults: diameter 300, height 150-200, threshold 0.6,
     entrance 5, Max Raindrops 200; Precip Gravity 300. */
  RAIN_KINDS:['Rain','Thunderstorm'],
  rainParams(name){
    const g=(k,d)=>this.rec(name,k,d);
    const t=(this.has() && this.data.ini.timing) || {};
    const wind=Math.min(70, Math.max(0, g('windSpeed', 0))*8);
    return {threshold:Math.min(0.999, g('rainThreshold', 0.6)), max:Math.max(0, g('maxRaindrops', 200)),
            diameter:Math.max(1, g('rainDiameter', 300)), hMin:g('rainHeightMin', 150), hMax:g('rainHeightMax', 200),
            entrance:Math.max(1e-3, g('rainEntranceSpeed', 5)), wind, tilt:Math.atan(wind*0.02),
            gravity:(t.precipGravity!=null && isFinite(t.precipGravity) && +t.precipGravity>0)? +t.precipGravity : 300};
  },
  rainWanted(w, p){
    if(!(w>p.threshold)) return 0;
    return Math.floor((w-p.threshold)*p.max/(1-p.threshold));
  },
  /** The rain now: null, or the heavier rain weather's numbers with the drops every rain
   *  weather in the blend wants, summed. */
  rainNow(){
    let best=null, wanted=0;
    for(const [name, w] of this.mix()){
      if(!this.RAIN_KINDS.includes(name) || !(w>0)) continue;
      const p=this.rainParams(name);
      wanted+=this.rainWanted(w, p);
      if(!best || w>best.w) best={name, w, p};
    }
    if(!best) return null;
    const out=Object.assign({name:best.name, weight:best.w, wanted}, best.p);
    // The blended wind leans it: tilt atan(speed x 0.02), along the wind's way (r52 3).
    const v=this.windNow(this._windEye), sp=Math.hypot(v[0], v[1]);
    out.wind=sp; out.tilt=Math.atan(sp*0.02); out.windDir=sp>0? [v[0]/sp, v[1]/sp] : [0, 1];
    return out;
  },

  /* ---- Ash, blight and blizzard storms (0x44ddb0, 0x44efb0, r43 4; 0x451380, r52_sky 9) -------
     Shown when the weather's weight reaches its Storm Threshold, with alpha (w - T) / (1 - T).
     The threshold's code defaults: 0.7 for ash and blight, 0.5 for the blizzard (r52 6). The
     blight's disease roll lands on the player's own spells: Play's (95_wg_play_fight.js `blightStep`,
     with Blight's `diseaseChance` record key). */
  STORM_KINDS:['Ashstorm','Blight','Blizzard'],
  STORM_THRESHOLD:{Ashstorm:0.7, Blight:0.7, Blizzard:0.5},
  stormAlpha(name){
    const w=(this.mix().find(x=>x[0]===name)||[0,0])[1];
    if(!this.STORM_KINDS.includes(name)) return w>0? 1 : 0;
    const T=Math.min(0.999, this.rec(name, 'stormThreshold', this.STORM_THRESHOLD[name]));
    return w>=T? (w-T)/(1-T) : 0;
  },

  /* ---- Snow (`WeatherSnow::simulate` 0x4502a0, flakes 0x452300 / 0x4525d0; cs-ghidra/archive/r52_sky.md 8) ----
     The game spawns its own flakes: as many as floor((w - Snow Threshold) x Max Snowflakes /
     (1 - Threshold)) for the snow's weight w, a frame adding, with a chance of (wanted -
     active) / wanted, at least one and up to (wanted - active) x dt / Snow Entrance Speed, all
     at once after an immediate weather switch or a cell change (`precipSnap` counts the
     switches; 44_wg_precip.js `_snowStep`, cs-ghidra/archive/r73_reading_list.md 6.3). The snow node's
     alpha is (w - T) / (1 - T), and it is hidden below the threshold and under the water. A
     flake moves with the blended wind (`windNow`) plus Snow Gravity Scale x Precip Gravity
     downward (0.25 x 300 = 75 a second at the code defaults), wrapping round the player in a
     square Snow Diameter across and between Snow Low Kill below and Snow High Kill above.
     The keys come with the Snow record (viewcore weather.rs SNOW_KEYS: `[Weather Snow]`'s and
     `[Weather]`'s Snow Gravity Scale, Snow High Kill, Snow Low Kill and Snow Ripple keys).
     Code defaults (cs-ghidra/archive/r52_sky.md 6 style: the code's, not the retail ini's): Snow Gravity
     Scale 0.25 and both kills 700 (r43_sky 4, r47_mwse_ida 6); Snow Ripples off, Ripple Radius
     1000, scale and speed 1 (r43_sky 4). The retail Morrowind.ini sets 0.1, 700 and 150. With Snow Ripples on, a flake
     that falls through the water rings it (44_wg_precip.js `_snowStep`, 43_wg_rain.js `rainHit`). */
  /* Read in `WeatherSnow::ctor` (0x44f710) and `WeatherController::ctor` (0x439f60): what each key is when the ini has no line for it. */
  SNOW_DEFAULTS:{snowDiameter:300, snowHeightMin:150, snowHeightMax:200, snowEntranceSpeed:5, maxSnowflakes:200,
                 snowThreshold:0.6, snowGravityScale:0.25, snowHighKill:700, snowLowKill:700,
                 snowRipples:0, snowRippleRadius:1000, snowRipplesPerFlake:3, snowRippleScale:1, snowRippleSpeed:1},
  /** Immediate weather switches so far (`setImmediate`, the picker's fixed weather): the snow
   *  pool fills at once when this moves. */
  precipSnap:0,
  /** The Snow record's flake numbers, the code defaults for what the ini leaves out. */
  snowParams(){
    const d=this.SNOW_DEFAULTS, g=k=>this.rec('Snow', k, d[k]);
    const t=(this.has() && this.data.ini.timing) || {};
    return {threshold:Math.min(0.999, Math.max(0, g('snowThreshold'))), max:Math.max(0, g('maxSnowflakes')),
            diameter:Math.max(1, g('snowDiameter')), hMin:g('snowHeightMin'), hMax:g('snowHeightMax'),
            entrance:Math.max(1e-3, g('snowEntranceSpeed')),
            gravityScale:g('snowGravityScale'), highKill:Math.max(0, g('snowHighKill')), lowKill:Math.max(0, g('snowLowKill')),
            gravity:(t.precipGravity!=null && isFinite(t.precipGravity) && +t.precipGravity>0)? +t.precipGravity : 300,
            ripples:g('snowRipples')!==0, rippleRadius:g('snowRippleRadius'), ripplesPerFlake:g('snowRipplesPerFlake'),
            rippleScale:g('snowRippleScale'), rippleSpeed:g('snowRippleSpeed')};
  },
  /** The snow now: null while the Snow weight is at or under its threshold, else the flakes
   *  wanted, the node's alpha, the blended wind ([x, y] a second), the fall a second and
   *  `ending`, whether the snow is the current weather with a change under way. */
  snowNow(){
    const w=(this.mix().find(x=>x[0]==='Snow')||[0,0])[1];
    const p=this.snowParams(), T=p.threshold;
    if(!(w>T)) return null;
    const out=Object.assign({weight:w, wanted:Math.floor((w-T)*p.max/(1-T)), alpha:(w-T)/(1-T)}, p);
    out.wind=this.windNow(this._windEye);
    out.fall=p.gravityScale*p.gravity;
    // A flake whose time runs out leaves only while snow is the current weather and a change is
    // under way (0x4525d0, r73_reading_list 6.3); otherwise its time is topped up.
    out.ending=this.weather==='Snow' && !!this.next && this.next!=='Snow' && this.blend>0;
    return out;
  },

  /* ---- The moons (r43 3: [Moons], LoadMoonsFromIni 0x43ce50; cs-ghidra/archive/r52_sky.md 1, Moon::update 0x444e20) --------
     One clock for both: phase day = (floor(DaysPassed) + 16) % 24, three days a phase. The
     textures by phase day, from 0: one_wan, new, one_wax, half_wax, three_wax, full,
     three_wan, half_wan (r52 1). After the first frame a moon takes a new phase day (its rise
     time and texture) only once the day has changed and it is hidden.
     The arc (r52 1): rise = fmod(phase day x Daily Increment, 24), span = (Sunset - Sunrise) /
     Speed, at most 23, set = fmod(rise + span, 24); progress (hour - rise) / span, or
     (24 - rise + hour) / span after midnight, 0 outside rise..set; the moon turns progress x
     180 degrees. The game turns it about X and then by Axis Offset about Z; the node it starts
     from is not in the notes, so the Preview keeps its own frame: the arc from the east,
     tilted from the zenith by Axis Offset.
     The disc's alpha is the minimum of the hour fade, the angle fade (0 below Fade End Angle,
     up to 1 at Fade Start Angle, down again toward the far horizon) and the weather's Glare
     View; the shadow disc that hides the stars behind it ramps from Fade End Angle - Early
     Fade Angle up to Fade End Angle. The game's third, daylight, term changes nothing seen
     (r52 1) and is left out. */
  MOON_DEFAULTS:{
    masser:{size:150, fadeInStart:17, fadeInFinish:18, fadeOutStart:6, fadeOutFinish:8, axisOffset:35, speed:1.02, dailyIncrement:1, fadeStartAngle:10, fadeEndAngle:5, earlyFadeAngle:0.5},
    // The notes give Secunda's angles as Masser's (not read apart).
    secunda:{size:50, fadeInStart:14, fadeInFinish:16, fadeOutStart:6, fadeOutFinish:9, axisOffset:50, speed:1.3, dailyIncrement:1.2, fadeStartAngle:10, fadeEndAngle:5, earlyFadeAngle:0.5},
  },
  MOON_PHASES:['one_wan','new','one_wax','half_wax','three_wax','full','three_wan','half_wan'],
  moonParams(name){
    const d=this.MOON_DEFAULTS[name], r=(this.data && this.data.records && this.data.records.moons && this.data.records.moons[name]) || {};
    const o={};
    for(const k of Object.keys(d)) o[k]=(r[k]!=null && isFinite(r[k]))? +r[k] : d[k];
    return o;
  },
  /** The 24-day clock: {stage (the phase day) 0-23, phase 0-7 (the texture's place in MOON_PHASES)}. */
  moonPhase(days){
    const d=Math.max(0, Math.floor(days==null? this.days : days));
    const stage=(d+16)%24;
    return {stage, phase:Math.floor(stage/3)};
  },
  _ramp(x,a,b){ return b===a? (x>=b? 1 : 0) : Math.max(0, Math.min(1, (x-a)/(b-a))); },
  /** How far into the night's window the hour is, 0-1 (fade in, full across midnight, fade out). */
  moonHourFade(h, P){
    if(h>=P.fadeInStart && h<=P.fadeInFinish) return this._ramp(h, P.fadeInStart, P.fadeInFinish);
    if(h>=P.fadeOutStart && h<=P.fadeOutFinish) return 1-this._ramp(h, P.fadeOutStart, P.fadeOutFinish);
    const wraps=P.fadeInFinish>P.fadeOutStart;
    return (wraps? (h>P.fadeInFinish || h<P.fadeOutStart) : (h>P.fadeInFinish && h<P.fadeOutStart))? 1 : 0;
  },
  /** One moon at one hour: its direction, alpha, shadow alpha, phase, texture and size. `stage`,
   *  when given, is the phase day the moon holds (`moons` keeps it until the moon is hidden). */
  moon(name, hour, glare, days, stage){
    const P=this.moonParams(name), T=this.timing();
    if(stage==null) stage=this.moonPhase(days).stage;
    const phase=Math.floor(stage/3);
    const rise=(stage*P.dailyIncrement)%24;
    const span=Math.max(1e-3, Math.min(23, (T.sunset-T.sunrise)/Math.max(1e-3, P.speed)));
    const set=(rise+span)%24;
    const inside=rise<=set? (hour>=rise && hour<=set) : (hour>=rise || hour<=set);
    const prog=!inside? 0 : hour>=rise? (hour-rise)/span : (24-rise+hour)/span;
    const th=Math.max(0, Math.min(1, prog))*Math.PI;
    const ang=th*180/Math.PI;
    const ax=P.axisOffset*Math.PI/180;
    const dir=[Math.cos(th), -Math.sin(th)*Math.sin(ax), Math.sin(th)*Math.cos(ax)];
    const hf=this.moonHourFade(hour, P);
    const g=glare==null? 1 : glare;
    // The angle fade: up from E to S above the rising horizon, down from 180 - S to 180 - E.
    const fade=(a, lo, hi)=>Math.min(this._ramp(a, lo, hi), this._ramp(180-a, lo, hi));
    const E=P.fadeEndAngle, S=P.fadeStartAngle;
    const alpha=Math.min(hf, fade(ang, E, S), g);
    const shadow=Math.min(hf, fade(ang, E-P.earlyFadeAngle, E), g);
    return {name, phase, stage, dir, progress:prog, alpha:alpha<0.001? 0 : alpha, shadow:shadow<0.001? 0 : shadow,
            texture:'tx_'+name+'_'+this.MOON_PHASES[phase]+'.dds',
            // The quad's half-width over its distance: corners at plus and minus Size, 512 units out (`Moon::ctor` 0x4443b0,
            // cs-ghidra/archive/r79_open_rows.md 1).
            radius:P.size/512};
  },
  _moonHeld:null,   // moon name -> {day, stage}: the phase day each moon holds
  moons(hour, glare){
    // Kept for the hour, day and glare asked last: `at` is asked for every lamp's window light too.
    const day=Math.max(0, Math.floor(this.days));
    const key=hour+'|'+day+'|'+glare+'|'+(this.data? 1 : 0), c=this._moonMemo;
    if(c && c.key===key) return c.v;
    const H=this._moonHeld||(this._moonHeld={});
    const v=['masser','secunda'].map(name=>{
      let h=H[name];
      if(!h) h=H[name]={day, stage:this.moonPhase(day).stage};
      let m=this.moon(name, hour, glare, null, h.stage);
      // A new day's phase only once this moon is hidden (r52 1).
      if(h.day!==day && !(m.alpha>0)){
        h=H[name]={day, stage:this.moonPhase(day).stage};
        m=this.moon(name, hour, glare, null, h.stage);
      }
      return m;
    });
    this._moonMemo={key, v};
    return v;
  },
  /** The star dome's turn about the vertical (0x440c80): hour / 24 x pi/2 plus
   *  fmod(days passed, 4) x 0.25 x 2pi, about 90 degrees a day over a four-day cycle. */
  starRot(hour){
    const h=((+hour||0)%24+24)%24;
    return (h/24)*Math.PI/2 + (Math.max(0,this.days)%4)*0.25*2*Math.PI;
  },

  /* ---- The sun's glare occlusion (0x440250, r43 3) ---------------------------------------
     Every third frame a ray from the player toward the sun, 8000 units; the fader moves to 0
     (hit) or 1 (clear) at about 4 a second; not under the water. `cast(from, dir, len)` is
     true when something is in the way. */
  _occl:{k:1, want:1, frame:0},
  glareOcclusion(eye, sunDir, dt, under, cast){
    const O=this._occl;
    if(under) return O.k;
    if((O.frame++)%3===0 && cast && sunDir) O.want=cast(eye, sunDir, 8000)? 0 : 1;
    const s=4*Math.max(0, +dt||0);
    O.k=O.k<O.want? Math.min(O.want, O.k+s) : Math.max(O.want, O.k-s);
    return O.k;
  },

  /** The incoming cloud layer's opacity t into a change (`updateCloudLayer` 0x43ed00, cs-ghidra/archive/r52_sky.md 7):
   *  min(t / its Clouds Maximum Percent, 1); the current layer's is 1 minus that. */
  cloudOpacity(t, maxPercent){
    t=Math.max(0, Math.min(1, +t||0));
    const m=+maxPercent;
    return (m>0 && isFinite(m))? Math.min(1, t/m) : (t>0? 1 : 0);
  },
  /** One frame of the two cloud layers' scroll (`updateClouds` 0x43ec20, cs-ghidra/archive/r52_sky.md 7). `st` holds the layers' V
   *  ({v0, v1, w0, w1, hour}: the current and incoming layers and the weather each shows); `now` is `at()`'s answer,
   *  `dt` real seconds, `hour` the game hour, `pace` the Time slider's (1 at the game's own pace). Each second a layer's
   *  V grows by 0.005 x its weather's Cloud Speed x 0.5; with the ini's Timescale Clouds, by game hours passed x
   *  0.005 x Cloud Speed x 30 instead. When any V reaches 4, 4 is taken from all. When a change ends the incoming
   *  layer is the current one, and so is its V (0x440c80 copies it); the incoming layer keeps its own V for the next
   *  change, moving only during one. Wraithguard: with Timescale Clouds off the Time slider still hurries
   *  the clouds (a request); with it on the game hours already do. A held clock gives dt 0 and no hours: no jump. */
  cloudStep(st, now, dt, hour, pace){
    dt=Math.max(0, Math.min(0.5, +dt||0));
    const cur=now && now.weather || null, nx=now && now.next || null;
    if(st.v0==null) st.v0=0;
    if(st.v1==null) st.v1=0;
    // The change ended (or was cut short past halfway): the incoming layer goes on as the current one.
    if(st.w1 && cur===st.w1 && st.w0!==cur) st.v0=st.v1;
    /* A change starting sets nothing: 0x441a10 swaps only the incoming layer's texture, so its V goes on from where
       the last change left it (the mesh's own, 0, at first); it scrolls only during a change (0x43ec20)
       (cs-ghidra/archive/r73_reading_list.md 6.4). */
    st.w0=cur; st.w1=nx;
    // Game hours passed since the last frame: forward only, and a jump of an hour or more (the slider) counts nothing.
    let hours=0;
    const h=((+hour||0)%24+24)%24;
    if(st.hour!=null){ const dh=((h-st.hour+12)%24+24)%24-12; if(dh>0 && dh<1) hours=dh; }
    st.hour=h;
    const k=this.timing().timescaleClouds? hours*0.005*30 : dt*0.005*0.5*(pace>0? +pace : 1);
    const s0=(now && now.cloudSpeed!=null && isFinite(now.cloudSpeed))? +now.cloudSpeed : 1;
    st.v0+=k*s0;
    if(nx){
      const s1=(now.cloudSpeedNext!=null && isFinite(now.cloudSpeedNext))? +now.cloudSpeedNext : s0;
      st.v1+=k*s1;
    }
    while(st.v0>=4 || st.v1>=4){ st.v0-=4; st.v1-=4; }
    return st;
  },

  /** Everything the frame needs at one hour: the current weather's, blended with the one
      fading in (cs-ghidra/archive/r43_sky.md 1: every colour, the fog and the Glare View a linear
      blend, current x (1 - blend) and next x blend), and the moons. */
  at(hour){
    hour = ((hour%24)+24)%24;
    const a=this._at1(hour, this.weather);
    const nx=this.next, t=this.blend;
    if(nx && t>0 && nx!==this.weather){
      const b=this._at1(hour, nx);
      const L=(x,y)=>x+(y-x)*t, LC=(x,y)=>[L(x[0],y[0]), L(x[1],y[1]), L(x[2],y[2])];
      for(const k of ['sky','fog','ambient','sun','sunDisc']) a[k]=LC(a[k],b[k]);
      for(const k of ['sunVis','sunGlare','stars','glare']) a[k]=L(a[k],b[k]);
      /* The clouds are two layers, each at its own weather's Cloud Speed; the incoming one's opacity is
         min(t / its Clouds Maximum Percent, 1) and the current one's 1 minus that (cs-ghidra/archive/r52_sky.md 7). */
      a.cloudNext=b.cloud; a.cloudSpeedNext=b.cloudSpeed; a.cloudBlend=this.cloudOpacity(t, b.cloudsMaxPercent);
    }
    a.next=(nx && t>0)? nx : null; a.blend=a.next? t : 0;
    // The thunder flash on the sun and fog colours, each channel capped at 1 (r52 4).
    if(this.flash>0) for(const k of ['sun','fog']) a[k]=a[k].map(v=>Math.min(1, v+this.flash));
    a.moons=this.moons(hour, a.glare);
    return a;
  },
  /** One weather's answer at one hour (`at` blends two of them). */
  _at1(hour, weather){
    const T=this.timing(), r=this.ramp(weather);
    const sky=this.interp(r.sky,T.sky,hour,T);
    const fog=this.interp(r.fog,T.fog,hour,T);
    const ambient=this.interp(r.ambient,T.ambient,hour,T);
    const sun=this.interp(r.sun,T.sun,hour,T);
    const sunDir=this.sunDir(hour,T);
    /* The weather's own share of the sun (Wraithguard, with the weathers back): the ini's
       Glare View - 1 in clear and cloudy, a quarter in fog, none under overcast, rain or
       a storm - which is how the game scales its sun visibility, and MGE reads that back. */
    const wi=this.has()? this.data.ini.weathers[weather] : null;
    const glare=(wi && wi.glareView!=null && isFinite(wi.glareView))? Math.max(0, Math.min(1, +wi.glareView)) : 1;
    const vis=Math.min(this.sunVis(hour,T),glare);   // r23 section 2: min with Glare View, not a product
    const sunGlare=this.sunGlare(hour,T,glare);
    // The disc's colour: r23 section 2, white until Sun Pre-Sunset Time before sunset, then to the sunset colour.
    const sunDisc=this.sunDiscColor(hour,T,r.sunDisc);
    /* MGE's sunPos is the sun, or its reflection under the horizon once it has gone;
       the arc goes under the horizon by itself now, so it is the sun. The light on the
       ground and the objects is the game's own light direction (`sunLightDir`), not the disc's. */
    const sunPos=sunDir;
    const sunLight=this.sunLightDir(hour,T);
    /* MGE's niceWeather (distantland.cpp): the scattering runs in Clear and Cloudy - weather
       index 0 and 1 - and not in anything heavier. */
    const nice = /^(clear|cloudy)$/i.test(weather)? 1 : 0;
    return {hour,sky,fog,ambient,sun,sunDir,sunPos,sunLight,sunVis:vis,sunGlare,sunDisc,nice,scatter:r.scatter,cloud:r.cloud,
            cloudSpeed:r.cloudSpeed, cloudsMaxPercent:r.cloudsMaxPercent, weather, glare, cloudNext:null, cloudSpeedNext:null, cloudBlend:0,
            stars:this.stars(hour,T,glare),
            night: hour<T.sunrise || hour>T.sunset+T.sunsetDuration};
  },

  /* MGE's fog distances for the weather, in units: `adjustFog` in distantland.cpp with
     Use Exponential Fog. Start and end in cells from MGE.ini scaled by the weather's
     ratio, the exp curve rescaled by 4.4 so every start reaches the same fog at the end. */
  /* Round 18ey: OpenMW's per-weather distant-fog pair, `dlFactor` and `dlOffset`.
     Hardcoded in the game rather than configurable - OpenMW's `weather.cpp` passes them
     to each Weather's constructor - so they are a table here too. Clear is 1.0 / 0.0,
     which is why its distant fog comes out at exactly the `distant land fog start` and
     `end` in settings.cfg (16384 and 40960, or 2 and 5 cells - the same numbers MGE XE
     defaults to). The other nine went with the weather picker in round 17h and their
     factors go in beside this one when it comes back; Robin: "Prepare for it to be per
     weather, but as we only have clear for now, we use that portion only for now." */
  OMW_DL:{Clear:[1.0, 0.0]},
  /* Round 18ey: the fog an OpenMW install draws, in cells, or null for anything else.
     Robin: "Use the OpenMW view distance to set fog distances."
     Until this round an OpenMW install got MGE XE's built-in 2-5 cells, because
     `installFog` reads `mge3\MGE.ini` and OpenMW has none - plausible-looking numbers
     from the wrong engine. OpenMW's own rule is `FogManager::configure`, and it has two
     branches:
       `use distant fog = false` (the default): no fog at all when the weather's land fog
         depth is nought, and otherwise `start = viewDistance x (1 - depth)`, `end =
         viewDistance`. So the view distance *is* the fog distance, which is the thing he
         asked for, and the depth is the weather's - `Land Fog Day Depth` in the ini, or
         the `fallback=Weather_Clear_Land_Fog_Day_Depth` line in openmw.cfg, both of which
         the weather reader already carries as `fogDepthDay`.
       `use distant fog = true`: `start = factor x (dlStart - offset x dlEnd)`, `end =
         factor x (1 - offset) x dlEnd`, off `[Fog] distant land fog start`/`end` and the
         weather's own factor and offset.
     The depth itself follows the game (r20 section 5, FUN_00443fb0, high confidence):
     `landFogDepth` ramps between Land Fog Night Depth and Day Depth over Fog Depth Change
     Speed hours (default 1.0) starting at sunrise and at sunset. The depth-to-distance
     formulas above are OpenMW's; r20 did not confirm them against the game. Without an
     hour the day depth is used. */
  /** The weather's land fog depth at one hour: night depth to day depth over `speed` hours
      from sunrise, day depth until sunset, day to night over `speed` hours from sunset,
      night depth otherwise. A missing night depth falls back to the day's. */
  landFogDepth(hour,T,day,night){
    if(night==null || !isFinite(night)) night=day;
    const sp=Math.max(1e-4, T.fogDepthChangeSpeed!=null? T.fogDepthChangeSpeed : 1);
    if(hour>T.sunrise && hour<=T.sunrise+sp) return night+(day-night)*(hour-T.sunrise)/sp;
    if(hour>T.sunrise+sp && hour<=T.sunset) return day;
    if(hour>T.sunset && hour<=T.sunset+sp) return day+(night-day)*(hour-T.sunset)/sp;
    return night;
  },
  /** The distance the fog ends at without distant fog: an install's `viewing distance`, or in Play the Options' View
   *  Distance once it was moved (95_wg_play_options.js `viewDist`), as the game's slider sets its camera's far plane
   *  (0x638140). */
  farView(f){
    const own=typeof WgPlay==='object' && WgPlay && WgPlay.on && typeof WgPlayOptions==='object' && WgPlayOptions.viewDist? WgPlayOptions.viewDist() : null;
    return own!=null? own : (f && f.viewingDistance!=null && +f.viewingDistance) || 7168;
  },
  openmwFog(hour){
    const r=this.data && this.data.renderer;
    const f=r && r.fog;
    // Only when the install really is OpenMW: an MGE install's renderer block has no fog.
    if(!f || f.viewingDistance==null) return null;
    const CELL=8192;
    const w=(this.data.ini && this.data.ini.weathers && this.data.ini.weathers[this.weather]) || {};
    if(f.useDistantFog){
      let [ff,fo]=this.OMW_DL[this.weather] || this.OMW_DL.Clear;
      // Across a transition, the two weathers' factor and offset by the blend.
      if(this.next && this.blend>0){ const [f2,o2]=this.OMW_DL[this.next] || this.OMW_DL.Clear; ff+=(f2-ff)*this.blend; fo+=(o2-fo)*this.blend; }
      const dls=f.distantLandFogStart!=null? +f.distantLandFogStart : 16384;
      const dle=f.distantLandFogEnd!=null? +f.distantLandFogEnd : 40960;
      return {start:(ff*(dls-fo*dle))/CELL, end:(ff*(1-fo)*dle)/CELL,
              exp:!!f.exponential, why:'distant', depth:null};   // `why` is a tag, not prose
    }
    const vd=this.farView(f);
    /* r43 1/2: the land fog depth is blended by the weather weights across a transition. */
    const depthOf=w=>{
      const dayD=w.fogDepthDay!=null? +w.fogDepthDay : 0.7;
      return (hour!=null && isFinite(hour))? this.landFogDepth(((+hour%24)+24)%24, this.timing(), dayD, w.fogDepthNight!=null? +w.fogDepthNight : null) : dayD;
    };
    let depth=depthOf(w);
    if(this.next && this.blend>0){ const wn=(this.data.ini && this.data.ini.weathers && this.data.ini.weathers[this.next]) || {}; depth+=(depthOf(wn)-depth)*this.blend; }
    /* The game's own distances (r23 section 1, FUN_006b8a00): start = far - depth x (far - near),
       end = far, near being the camera's. Depth nought is start = end = far (fog reaches
       nothing before the far plane), not an end pushed out to infinity. */
    const near=(typeof GL_NEAR==='number')? GL_NEAR : 16;
    if(!(depth>0)) return {start:vd/CELL, end:vd/CELL, exp:!!f.exponential, why:'nofog', depth:0};
    return {start:(vd-depth*(vd-near))/CELL, end:vd/CELL, exp:!!f.exponential, why:'viewdist', depth};
  },
  fogRange(hour){
    const weather=this.weather;
    const o=this.openmwFog(hour);
    if(o){
      const CELL=8192, SCALE=4.4;
      const s=o.start*CELL, e=Math.max(o.start+0.001, o.end)*CELL;
      const expStart=s/SCALE, expDiv=(e-expStart)/SCALE;
      return {start:expStart, divisor:Math.max(1,expDiv), linearStart:s, linearEnd:e,
              /* OpenMW's own `[Fog] exponential fog`, which is off by default where MGE's
                 is on: drawing OpenMW's distances with MGE's curve would be a blend of two
                 engines that matches neither. Scattering is left as it was - it is MGE's
                 atmosphere model and nothing in settings.cfg bears on it. */
              exp:o.exp, scattering:((this.data && this.data.mge) || {}).scattering!==false};
    }
    const m=(this.data && this.data.mge) || {};
    const pair=name=>{ const w=(m.weathers||{})[name] || {}; return [w.fogRatio!=null? +w.fogRatio : 1.0, (w.fogOffset!=null? +w.fogOffset : 0)/100]; };
    let [ff,fo]=pair(weather);
    // Across a transition, the two weathers' ratio and offset by the blend.
    if(this.next && this.blend>0){ const [f2,o2]=pair(this.next); ff+=(f2-ff)*this.blend; fo+=(o2-fo)*this.blend; }
    const startC = m.fogStart!=null? +m.fogStart : 2.0;
    const endC   = m.fogEnd!=null? +m.fogEnd : 5.0;
    const fogEnd=Math.max(0.875, ff*endC);
    let fogStart=ff*startC - fo*fogEnd;
    if(m.expFog!==false){
      const lg=Math.log(1-0.25*fo);
      const corr=lg/(1+lg);
      fogStart=ff*startC + corr*fogEnd;
    }
    const CELL=8192, SCALE=4.4;
    const s=fogStart*CELL, e=fogEnd*CELL;
    const expStart=s/SCALE, expDiv=(e-expStart)/SCALE;
    return {start:expStart, divisor:Math.max(1,expDiv), linearStart:s, linearEnd:e,
            exp:m.expFog!==false, scattering:m.scattering!==false};
  },

  /* The weather's cloud texture, as a GL texture once it has loaded - the game's own
     `Cloud Texture` (Tx_Sky_Clear and friends, grey with alpha). Asked for on first use
     and remembered; the sky draws without clouds until it arrives. */
  _clouds:new Map(),
  /** Forgotten with the textures (round 18dh): the sheets are `loadTexture`'s and go
   *  when the cache is dropped, so the map must not keep pointing at them. */
  dropClouds(){ this._clouds.clear(); },
  cloudTex(name){
    if(!name || typeof loadTexture!=='function') return null;
    const key=String(name).toLowerCase();
    if(this._clouds.has(key)){ const t=this._clouds.get(key); return t&&t.gl? t.gl : null; }
    const pending={gl:null};
    this._clouds.set(key,pending);
    const keep=t=>{
      // A reset, or another request after it, owns the slot now.
      if(this._clouds.get(key)!==pending) return;
      this._clouds.set(key,t||{gl:null});
      if(App.R) App.R.dirty=true;
    };
    loadTexture(name).then(keep).catch(()=>keep(null));
    return null;
  },

  /** "06:30" for the slider's label. */
  clock(h){ h=((h%24)+24)%24; const hh=Math.floor(h), mm=Math.round((h-hh)*60)%60;
            return String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0'); },

  /* Round 14: the sources line under the weather picker. Every install permutation
     says what the sky was read from — a plain install its Morrowind.ini and MGE's
     defaults, OpenMW its openmw.cfg, a modded one the Adjuster preset and MGE.ini. */
  sources(){
    if(!this.data) return T('preview.sky_src_none');
    const parts=[];
    const ini=this.data.ini||{};
    parts.push(ini.found? (ini.openmw? 'openmw.cfg' : 'Morrowind.ini') : T('preview.sky_src_builtin'));
    const a=this.data.adjuster;
    if(a && a.presets){
      const name=this.presetName();
      parts.push('Weather Adjuster'+(name? ' ('+name+')' : ''));
    }
    /* Round 17m: name the file. It used to say "MGE.ini fog" whatever had happened,
       which is how three months went by with the fog read from a file Robin's game does
       not use — he runs G7's fork of MGE XE, which keeps its settings in mgeXE.toml. */
    const m=this.data.mge||{};
    /* `found` means a config file was read; `name` says which. Unnamed but found is not
       "MGE's defaults" — that would assert the opposite of the truth — so it degrades to
       the bare word instead. */
    parts.push(m.found? T('preview.sky_src_mge2',{file:m.name||'MGE'})
                      : T('preview.sky_src_mge_default'));
    // Round 18i: and the renderer whose lighting the preview follows, by its own name.
    const r=this.data.renderer;
    if(r && r.label) parts.push(T('preview.sky_src_renderer',{label:r.label}));
    // Round 18fc: and Wonders of Water, when the install runs it.
    if(this.wondersActive()) parts.push(T('preview.sky_src_wow'));
    return T('preview.sky_src')+' '+parts.join(' · ');
  },
  /* Round 18i: the hover on the sources line - which renderer, which files, which
     entries, and the lamp rule. A detector whose reasoning is invisible is a bug with a
     three-month fuse (round 17m); this is the reasoning, in the reader's own numbers. */
  rendererNote(){
    const r=this.data && this.data.renderer;
    if(!r) return '';
    const L=r.lighting||{}, a=r.attenuation||{}, post=r.post||{};
    const lines=[];
    lines.push(r.label+(r.file? ' — '+r.file : '')+(r.how? ' ('+r.how+')' : ''));
    if(L.model==='mge-ppl') lines.push(T('preview.renderer_model_mge'));
    else if(L.model==='openmw-shaders') lines.push(T('preview.renderer_model_openmw',{bounds:String(L.lightBoundsMultiplier==null? 1.65 : +L.lightBoundsMultiplier)}));
    else lines.push(T('preview.renderer_model_ffp'));
    if(L.model==='mge-ppl' && (L.sunMult!=null || L.ambientMult!=null))
      lines.push('sun ×'+(+L.sunMult||1)+', ambient ×'+(+L.ambientMult||1)+' (Clear)');
    const num=v=>{ v=+v; return Number.isFinite(v)? (Math.abs(v)<0.001 && v!==0? v.toExponential(3) : String(+v.toFixed(6))) : '?'; };
    const ex=a.at256||[0,0,0];
    const file=r.attenuationFile||'Morrowind.ini';
    lines.push(a.found
      ? T('preview.renderer_att',{file, c:a.useConstant? num(a.constantValue) : 'off', l:a.useLinear? num(a.linearValue)+'/r^'+(a.linearMethod||0) : 'off',
                                  q:a.useQuadratic? num(a.quadraticValue)+'/r^'+(a.quadraticMethod||0) : 'off', c256:num(ex[0]), l256:num(ex[1]), q256:num(ex[2])})
      : T('preview.renderer_att_default',{file}));
    const known=['ssao','sunshafts','bloom','dof','underwater','fxaa'].filter(k=>post[k]);
    lines.push(T('preview.renderer_post',{list: post.found? (known.length? known.join(', ') : 'none') : 'no chain read'}));
    /* Round 18fc: Wonders of Water's rule, and where its settings came from - the
       person's own config in the manager's overwrite folder, or the mod's defaults. */
    const wow=this.data.wondersOfWater;
    if(wow && wow.found){
      const on=this.wondersActive();
      lines.push(T(on? 'preview.renderer_wow' : 'preview.renderer_wow_off',
                   {units:String(wow.depthUnits||1500), min:String(wow.minVision==null? 0.1 : wow.minVision),
                    file: wow.configFile || T('preview.renderer_wow_defaults')}));
      if(wow.trouble) lines.push(wow.trouble);
    }
    return lines.join('\n');
  },
  /* Round 17h: what the *install* says the fog is, for the "Reset to install" button
     beside the density slider. The slider is a multiplier on top of the distances read
     from the install, so the install's own answer is 100 by definition — what this adds
     is where those distances came from, in the same words the sources line uses:
     `mge3\MGE.ini`'s `Above Water Fog Start`/`End` and the weather's `Fog Ratio` and
     `Fog Offset`, or MGE XE's built-in numbers when there is no MGE.ini (which is what
     an OpenMW install has, the same as it has no MGE). */
  installFog(){
    const m=(this.data && this.data.mge) || {};
    const w=(m.weathers||{}).Clear || {};
    const r=this.fogRange();
    /* Round 18ey: an OpenMW install answers out of its own settings.cfg, so the button's
       hover says which entry the distances came from rather than naming an MGE.ini that
       is not there. `ratio` and `offset` are MGE's two words for the same shape - the
       weather's factor and offset - so the line reads the same either way. */
    const o=this.openmwFog();
    if(o){
      const f=(this.data.renderer && this.data.renderer.fog) || {};
      let [ff,fo]=this.OMW_DL[this.weather] || this.OMW_DL.Clear;
      // Across a transition, the two weathers' factor and offset by the blend.
      if(this.next && this.blend>0){ const [f2,o2]=this.OMW_DL[this.next] || this.OMW_DL.Clear; ff+=(f2-ff)*this.blend; fo+=(o2-fo)*this.blend; }
      /* `how` is the engine's own line about which renderer it found and how - the same
         string the MGE path shows. Naming the individual settings.cfg entries here would
         be new prose in the page, and the wording round has not opened yet (Robin: "I
         will let you know when I am ready for that, and we shouldn't act on that before I
         am"), so the numbers speak and the entry names wait their turn. */
      return {density:100, found:true,
              start:+o.start.toFixed(3), end:+o.end.toFixed(3),
              ratio:o.why==='distant'? ff : 1, offset:o.why==='distant'? fo : 0,
              exp:o.exp, cells:[r.linearStart/8192, r.linearEnd/8192],
              from:o.why, view:this.farView(f), depth:o.depth,
              source:'settings.cfg',
              path:(this.data.renderer && this.data.renderer.file) || '',
              how:(this.data.renderer && this.data.renderer.how) || '',
              dll:''};
    }
    return {density:100, found:!!m.found,
            start:m.fogStart!=null? +m.fogStart : 2, end:m.fogEnd!=null? +m.fogEnd : 5,
            ratio:w.fogRatio!=null? +w.fogRatio : 1, offset:w.fogOffset!=null? +w.fogOffset : 0,
            exp:m.expFog!==false, cells:[r.linearStart/8192, r.linearEnd/8192],
            /* Round 17m: the file the engine actually read, its full path, and the
               reasoning — the resolver picks between mgeXE.toml and mge3\MGE.ini by
               asking the d3d8.dll which one it reads, and under Root Builder that dll is
               not even in the game folder. `gardenfell_install::mge` has the whole story. */
            source: m.found? (m.name||'') : (this.data? T('preview.sky_src_mge_default') : ''),
            path: m.file||'', how: m.how||'', dll: m.dll||''};
  },
  /* Round 18dx: the game's underwater blend, `UnderwaterColor x weight + colour x
     (1 - weight)`, applied to *one* colour. Measured, not inferred: an MWSE probe read
     Robin's own engine above and below the surface at Vos, and both colours it could
     reach move by exactly this rule, to four decimal places -

       below water   wc.currentFogColor  0.1639 0.2241 0.2587
                     uw x 0.85 + fogDay x 0.15 = 0.1639 0.2241 0.2587
                     wc.currentSkyColor  0.1117 0.1776 0.2161
                     uw x 0.85 + skyDay x 0.15 = 0.1117 0.1775 0.2161

     - with `wc.underwaterColor` 0.0471 0.1176 0.1451 and `wc.underwaterColorWeight` 0.85,
     the ini's own numbers. It is the *current* weather colour that is blended, so the
     hour's interpolation happens first and this is laid over the result.

     The probe's MWSE build exposes no `ambientColor` or `sunLightColor` to read, but the
     same rule accounts for the light as well: with the ambient and the sun blended too,
     Apel's Sand_02 (albedo 69.6,63.6,49.6, decoded from the DDS) under his Cloudy ramp
     renders at about (26,34,34) after 20% fog, which is the bright end of the sea floor
     his screenshot actually shows - (14,19,21) up to (25,31,37), the spread below it
     being slope shading and the caustics pass, which takes up to 30% off. Unblended it
     renders at (140,137,123), five times too bright, which was the whole of the gap
     Robin spotted: "Maybe the lighting change when going into water?" */
  /** The blend's two halves on their own, for a shader that has to do it per fragment. */
  underwaterMix(scale){
    const W=((this.data||{}).ini||{}).water||{};
    const k=(scale==null || !isFinite(scale))? 1 : Math.max(0,Math.min(1,+scale));
    const uw=((W.underwaterColor && W.underwaterColor.length>=3)? W.underwaterColor.map(Number) : [12/255,30/255,37/255]).map(v=>v*k);
    const wgt=Math.max(0,Math.min(1,(W.colorWeight!=null && isFinite(W.colorWeight))? +W.colorWeight : 0.85));
    return {col:uw, weight:wgt};
  },
  /* `scale` (18fc): what Wonders of Water does to the water's colour with depth - the
     game's `[Water]` colour times (1 - depth/1500) - so the same blend the eye takes at
     the surface darkens as it goes down. One where nothing scales it. */
  underwaterTint(col, scale){
    if(!col || col.length<3) return col;
    const W=((this.data||{}).ini||{}).water||{};
    const k=(scale==null || !isFinite(scale))? 1 : Math.max(0,Math.min(1,+scale));
    const uw=((W.underwaterColor && W.underwaterColor.length>=3)? W.underwaterColor.map(Number) : [12/255,30/255,37/255]).map(v=>v*k);
    const wgt=Math.max(0,Math.min(1,(W.colorWeight!=null && isFinite(W.colorWeight))? +W.colorWeight : 0.85));
    return [uw[0]*wgt+col[0]*(1-wgt), uw[1]*wgt+col[1]*(1-wgt), uw[2]*wgt+col[2]*(1-wgt)];
  },
  /* Round 18fc: Wonders of Water (NullCascade, MWSE-Lua), when the install runs it.
     Robin: "For MGE XE installs that support MWSE mods, if I have Wonders of Waters
     installed, I want its rules for fog depending on depth under water to be reflected in
     Gardenfell." The engine finds the mod through the overlay and reads its config from
     the manager's overwrite folder, or reports the mod's defaults (weather.rs
     `wonders_json`, which quotes the rule). What the mod does, per frame, with the head
     `depth` units under the surface:
       depthFactor = clamp(depth / 1500, 0, 1)
       vision      = max(1 - depthFactor, 0.1)         (Night Eye would add to the 1)
       MGE's below-water fog start and end  x vision
       the game's [Water] underwater colour x (1 - depthFactor)
     Its per-weather "clarity" is read and then not used by the mod's own fog, so it is
     not modelled either. It only runs where MWSE runs, on MGE XE - the mod is an MWSE
     script that sets MGE's own render config - so an OpenMW install with the same files
     in its data folders is left alone. `null` where it does not act. */
  wondersOfWater(depth){
    const d=this.data||{}, w=d.wondersOfWater, r=d.renderer||{};
    if(!w || !w.found || w.enabled===false || w.waterClarity===false) return null;
    if(r.engine!=='mgexe' || w.mwse===false) return null;
    const units=(w.depthUnits>0)? +w.depthUnits : 1500;
    const minV=(w.minVision!=null && isFinite(w.minVision))? +w.minVision : 0.1;
    const f=Math.max(0, Math.min(1, Math.max(0, +depth||0)/units));
    return {depthFactor:f, vision:Math.max(1-f, minV), scale:1-f, units, minVision:minV,
            configFile:w.configFile||null, source:T('preview.sky_src_wow')};
  },
  /** Whether the mod acts on this install at all - for the sources line. */
  wondersActive(){ return !!this.wondersOfWater(0); },
  /* The game's underwater fog amount (r20 section 6, FUN_00444250): a lerp by hour on fixed
     anchors, not the Fog timings - 0 to Sunrise Time night to sunrise, Sunrise Time to the
     midpoint of sunrise and sunset sunrise to day, midpoint to Sunset Time day to sunset,
     Sunset Time to 24 sunset to night. `v` = {sunrise, day, sunset, night}. */
  underwaterAmount(hour,T,v){
    const sr=T.sunrise, ss=T.sunset, mid=(sr+ss)/2;
    const f=(h,a,b)=>Math.max(0,Math.min(1,(h-a)/Math.max(1e-4,b-a)));
    const L=(a,b,t)=>a+(b-a)*t;
    let r;
    if(hour<sr) r=L(v.night,v.sunrise,f(hour,0,sr));
    else if(hour<mid) r=L(v.sunrise,v.day,f(hour,sr,mid));
    else if(hour<ss) r=L(v.day,v.sunset,f(hour,mid,ss));
    else r=L(v.sunset,v.night,f(hour,ss,24));
    return Math.max(0,r);
  },
  /* Round 18dt: the game's fog with the eye under the water, for this install at this
     hour. Robin: "Fog range and color should be dependant on install."

     **The colour**, every install: `[Water] UnderwaterColor` weighted against the
     weather's fog colour by `UnderwaterColorWeight` (OpenMW `FogManager::getFogColor`;
     MGE reads the game's own colour back and skips its scattering, `adjustFog`, and its
     `fogColFar` is the colour the game *clears* to, which under the water is the same).
     In a room, against the room's own fog colour.

     **The range** is the game's own underwater fog, for every install:
       start = min(view, 7168) x (1 - f),  end = min(view, 7168)
     where f is `UnderwaterSunriseFog / DayFog / SunsetFog / NightFog` interpolated by the
     hour on fixed anchors (`underwaterAmount`; r20 section 6 - not the Fog timings), or
     `UnderwaterIndoorFog` in a room. Vanilla's day is 2.5 - sixty per cent of the colour
     is already the water at the eye, which is what makes the game's underwater read as
     one tinted wash rather than a clear view with haze behind it.

     Round 18dv read Robin's two screenshot pairs and put an MGE install on the game's own
     rule as well, on the grounds that his below-water pair could not make the picture.
     Round 18dw took that back, because the pair had been read as linear when his install
     is exponential and, more to the point, because a matched pair from one spot (the coast
     of Vos, Sand_02, both shots the same view) says something different. Measured across
     twenty bands of the frame: the game's far field - the one place it is fully fogged,
     the horizon under the surface - is 44.6,60.6,69.6, and the colour rule above gives
     41,60,70 for Clear by day. The colour is right. What is wrong is the shape. The game
     runs clear in the near field (the sand keeps its ripple detail, which fog flattens)
     and washes out hard behind it; the preview was a flat 60% milk everywhere, which is
     what the game's rule gives on the eye. So an MGE install takes MGE's own pair after
     all, and the vanilla rule is left to the installs that actually use it.

     **MGE's range**, from the fork's own adjustFog: under the water it takes the first
     branch, before interiors and before weather, and sets fogStart/fogEnd from
     BelowWaterFogStart/End; both are then multiplied by the cell size, 8192. His
     -0.2 / 0.8 is therefore -1638.4 to 6553.6 units - 20% on the eye, 32% at a thousand,
     56% at three thousand, and full at 6553.6. Exponential fog does not enter: underwater
     the fork sets fogNearStart/fogNearEnd to the same pair with the note that the shaders
     use all linear fogging in this case, and XE Common's fogMWScalar, which is what fogs
     everything Morrowind draws, is the linear one in both builds. (The exponential form is
     for the water plane and for distant land, and the fork draws no distant land at all
     under the water - see the underwater plan.)

     What is left over after this is not the fog. His seabed reads far darker than the
     preview's at the same hour, and the weather colours his game was running are not the
     ini's: his load order has an MWSE seasonal-weather mod, and the ambient and sun it
     sets are the half of the picture the preview cannot read. The underwater colour hides
     that almost entirely - 85% of it is the fixed UnderwaterColor - which is why the fog
     colour matches while the ground does not.

     The engine reads the block (`weather.rs` `water_json`), MGE's pair (`mge_json`) and
     OpenMW's (`renderer.rs`); vanilla's numbers stand behind anything missing. `source`
     names the file the range came from, for the hover. Units, not cells. */
  underwaterFog(hour, room, fogNow, wow){
    hour = ((+hour||0)%24+24)%24;
    const d=this.data||{};
    const W=(d.ini && d.ini.water)||{};
    const g=(k,dv)=> (W[k]!=null && isFinite(W[k]))? +W[k] : dv;
    const base=fogNow || (room && room.fog) || [0.5,0.5,0.5];
    // 18fc: `wow` is Wonders of Water's state for this depth (`wondersOfWater`), or null.
    const col=this.underwaterTint(base, wow? wow.scale : 1);
    const r=d.renderer||{};
    const eng=r.engine||'vanilla';
    const T3=this.timing();
    const amount = room? g('indoorFog',3)
           : this.underwaterAmount(hour, T3, {sunrise:g('sunriseFog',3), day:g('dayFog',2.5), sunset:g('sunsetFog',3), night:g('nightFog',4)});
    const fog=r.fog||{};
    let start, end, source;
    if(eng==='openmw' && fog.useDistantFog){
      start=(fog.distantUnderwaterFogStart!=null && isFinite(fog.distantUnderwaterFogStart))? +fog.distantUnderwaterFogStart : -4096;
      end=(fog.distantUnderwaterFogEnd!=null && isFinite(fog.distantUnderwaterFogEnd))? +fog.distantUnderwaterFogEnd : 2457.6;
      end=Math.max(start+1,end);
      source='settings.cfg';
    } else if(eng==='mgexe'){
      const M=d.mge||{}, CELL=8192;
      const s0=(M.fogBelowStart!=null && isFinite(M.fogBelowStart))? +M.fogBelowStart : -0.5;
      const e0=(M.fogBelowEnd!=null && isFinite(M.fogBelowEnd))? +M.fogBelowEnd : 0.3;
      start=s0*CELL; end=e0*CELL;
      if(!(end>start)) end=start+1;
      source=M.name||'mgeXE.toml';
    } else {
      const vd=this.farView(eng==='openmw' && isFinite(fog.viewingDistance)? fog : null);
      const view=Math.max(1,Math.min(vd,7168));
      start=view*(1-amount); end=view;
      source=(d.ini && d.ini.openmw)? 'openmw.cfg' : 'Morrowind.ini';
    }
    /* 18fc: Wonders of Water closes the fog in with depth - MGE's own below-water pair
       times its vision factor (`wondersOfWater`). It sets MGE's render config, so it
       only ever reaches the MGE branch above; the source line says so. */
    if(wow && eng==='mgexe'){
      start*=wow.vision; end*=wow.vision;
      if(!(end>start)) end=start+1;
      source=source+' · '+wow.source;
    }
    return {col, start, end, source, amount, engine:eng, found:!!W.found, wow:(eng==='mgexe'? wow : null)||null};
  },
  showSources(){
    const el=document.getElementById('p_skySrc');
    if(el){ el.textContent=this.sources(); el.title=this.rendererNote(); }
  },
};
