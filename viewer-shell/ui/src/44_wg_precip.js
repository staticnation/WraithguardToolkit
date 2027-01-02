
/* =====================================================================================
   Weather effects - Wraithguard. What falls and blows in the weather the Preview picks,
   drawn around the camera as OpenMW's sky draws it (weather.cpp / sky.cpp):

   - Rain and Thunderstorm: rain, by the game's own rule (UpdateRainWeather 0x44ab50,
     cs-ghidra/archive/r43_sky.md 4; 25_sky.js `rainNow`) from the weather record: drops in a box
     around the eye `Rain Diameter` across and from `Rain Height Min` to `Max` above it,
     falling at `Precip Gravity`, as many as floor((w - Rain Threshold) x Max Raindrops /
     (1 - Threshold)) for the weather's weight w, coming in at (wanted - active) x dt / Rain
     Entrance Speed a second, and leaning with the blended wind (25_sky.js `windNow`: Wind
     Speed x 8, capped at 70, with the game's per-frame walk; a tilt of atan(wind x 0.02)),
     which blows toward +Y (cs-ghidra/archive/r52_sky.md 3). The game tilts the rain about X; the drops
     here fall downwind. Each a thin vertical streak with the game's raindrop texture
     (`tx_raindrop_01.dds`).
   - Snow: the game's own flakes (`WeatherSnow::simulate` 0x4502a0, cs-ghidra/archive/r52_sky.md 8,
     r73_reading_list.md 6.3; 25_sky.js `snowNow`): a pool of Max Snowflakes, as many wanted as
     floor((w - Snow Threshold) x Max Snowflakes / (1 - Threshold)). A frame adds, with a chance
     of (wanted - falling) / wanted, at least one and up to (wanted - falling) x dt / Snow
     Entrance Speed, each anywhere across the Snow Diameter and Snow Height Min to Max over the
     player's position (not the eye); after an immediate weather switch or a cell change all
     that are wanted come at once, from Snow Low Kill below the player to Snow High Kill above.
     Each moves with the blended wind and falls at Snow Gravity Scale x Precip Gravity,
     wrapping round the player in the square and from Low Kill back up (always: none leaves
     there). A flake lives 7.5 to 30 s; when that runs out it leaves only while snow is the
     current weather and a change is under way, else its time is topped up. Under the water
     line it is not drawn. A flake is a clone of `BM_Snow_01.nif`'s shape (0x43c030): unlit
     (vertex colours ignored, emissive white, so neither sun nor ambient touches it), at the
     node's alpha (w - T) / (1 - T), tilted with the wind and not turned to the eye.
     `snow.nif`'s own systems stay off while the pool runs; they come back only where the
     install has no readable flake mesh.
   - Blizzard, Ashstorm and Blight: the game's own particle meshes for them (`blizzard.nif`,
     `ashcloud.nif`, `blightcloud.nif`), run by the particle systems (28_particles.js) and
     carried along with the eye. An ash or blight storm's is turned to blow away from Red
     Mountain, as the game turns it (0x44ddb0, 0x44efb0), and shows from its Storm Threshold
     with alpha (w - T) / (1 - T) (25_sky.js `stormAlpha`). The blizzard spawns no particles of
     its own: its node likewise, from its Storm Threshold, not under the water, turned a fixed
     270 degrees about the vertical (0x451380, r52_sky 9).

   Outdoors only (and in rooms that behave as outdoors), not seen from under the water,
   and with the Particles switch: these are particles like the rest.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   (No backticks inside the shader strings: template literals.)
   ===================================================================================== */

const WX_MESH={Snow:'snow.nif', Blizzard:'blizzard.nif', Ashstorm:'ashcloud.nif', Blight:'blightcloud.nif'};
/** Where the storms blow from: Red Mountain, in world units (OpenMW's storm direction is
 *  from the mountain to the player). */
const RED_MOUNTAIN=[25000, 70000];

/* A drop: a streak standing upright, turned about the vertical to face the eye. The
   instance layout is the particles' (position and half-length, colour, a spare float). */
const VS_PRECIP_RAIN=`#version 300 es
precision highp float;
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 iPS;
layout(location=2) in vec4 iCol;
layout(location=3) in float iLean;
uniform mat4 uVP;
uniform vec3 uEye;
uniform vec2 uWind;
out vec2 vUV; out vec4 vCol; out vec3 vW;
void main(){
  vec3 toEye = uEye - iPS.xyz;
  vec3 side = normalize(vec3(-toEye.y, toEye.x, 0.0) + vec3(1e-4, 0.0, 0.0));
  vec3 along = normalize(vec3(uWind * iLean, 1.0));
  vec3 w = iPS.xyz + side * aQ.x * 0.6 + along * aQ.y * iPS.w;
  vUV = aQ * 0.5 + 0.5;
  vCol = iCol;
  vW = w;
  gl_Position = uVP * vec4(w, 1.0);
}`;

/* A snowflake: the flake mesh's own shape (0x43c030 clones BM_Snow_01's), placed at the
   flake and turned by the wind's tilt alone, not toward the eye. The instance layout is the
   particles' (position and a spare, colour and alpha, a spare float); the fragment is
   FS_PART's unlit route (uLit 2: the texture times the emissive, the material alpha). */
const VS_SNOW_FLAKE=`#version 300 es
precision highp float;
layout(location=0) in vec3 aP;
layout(location=4) in vec2 aUV;
layout(location=1) in vec4 iPS;
layout(location=2) in vec4 iCol;
uniform mat4 uVP;
uniform mat3 uTilt;
out vec2 vUV; out vec4 vCol; out vec3 vW;
void main(){
  vec3 w = iPS.xyz + uTilt * aP;
  vUV = aUV; vCol = iCol; vW = w;
  gl_Position = uVP * vec4(w, 1.0);
}`;

Object.assign(Renderer.prototype,{
  /** Whether the weather's effects can show: the Particles switch on, the eye over the water,
   *  outdoors (or in a room that behaves so), and a sky to ask. */
  /** The depth state rain and snow are drawn with. The game gives both nodes a depth property with test and write off
   *  (0x43c030; 0x6b833b makes it "always pass"), and their meshes wait for the blended far-to-near pass, so a drop or flake
   *  is drawn over walls, roofs and ground nearer than it (cs-ghidra/archive/r77_open_rows.md 7). Play's Options switch "Rain and
   *  snow behind walls" (95_wg_play_options.js `precipDepth`) tests depth as before. Never written. TODO(r77 guess): the
   *  outcome was not watched in the game. */
  depthAsGame(gl){
    const own=typeof WgPlayOptions==='object' && WgPlayOptions && typeof WgPlayOptions.precipDepth==='function' && WgPlayOptions.precipDepth();
    if(own) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
  },
  _wxShown(){
    if(this.opts.particles===false || this.underNow) return false;
    const room=this.opts.room||null;
    if(room && !room.quasi) return false;
    return typeof Sky==='object' && !!Sky.mix;
  },
  /** The weather's precipitation, or null: `{kind:'rain', drops}` or `{kind:'mesh', mesh}`.
   *  The snow's own flakes are `snowNow`, beside it. */
  precipNow(){
    if(!this._wxShown()) return null;
    const rain=Sky.rainNow();
    if(rain) return Object.assign({kind:'rain', storm:rain.name==='Thunderstorm'}, rain);
    // The heaviest-weighted mesh weather in the blend, shown while its alpha is above 0;
    // snow.nif only where the flake pool cannot run (no flake mesh).
    let best=null;
    const snowMesh=!!(this._snowFlake && this._snowFlake.failed);
    for(const [w, k] of Sky.mix()) if(WX_MESH[w] && (w!=='Snow' || snowMesh) && k>0 && (!best || k>best.k)) best={w, k};
    if(best){
      const alpha=Sky.stormAlpha(best.w);
      if(alpha>0) return {kind:'mesh', mesh:WX_MESH[best.w], storm:best.w==='Ashstorm'||best.w==='Blight', blizzard:best.w==='Blizzard', alpha};
    }
    return null;
  },
  /** The snow's flakes now (25_sky.js `snowNow`), or null: none while snow.nif stands in. */
  snowNow(){
    if(!this._wxShown() || !Sky.snowNow) return null;
    if(this._snowFlake && this._snowFlake.failed) return null;
    return Sky.snowNow();
  },
  /** Whether the particle pass should run for the weather alone. */
  wantsPrecip(){ return !!(this.precipNow() || this.snowNow()); },

  /* ---- rain ---- */
  _rainInit(){
    if(this._rain) return this._rain;
    const gl=this.gl;
    this._partInit();
    const R={prog:this._prog(VS_PRECIP_RAIN,FS_PART), n:0, p:null, buf:null, tex:null, texAsked:false, last:null};
    R.vao=gl.createVertexArray(); gl.bindVertexArray(R.vao);
    this._buf(new Float32Array([-1,-1, 1,-1, 1,1, -1,1]));
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    const ib=gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array([0,1,2, 0,2,3]),gl.STATIC_DRAW);
    R.inst=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,R.inst);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,4,gl.FLOAT,false,36,0);  gl.vertexAttribDivisor(1,1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2,4,gl.FLOAT,false,36,16); gl.vertexAttribDivisor(2,1);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3,1,gl.FLOAT,false,36,32); gl.vertexAttribDivisor(3,1);
    gl.bindVertexArray(null);
    this._rain=R;
    return R;
  },
  /** Moves the drops on by `dt`: a pool of the record's Max Raindrops, of which `R.alive` are
   *  falling. New ones come in at (wanted - active) x dt / Rain Entrance Speed a second, at
   *  the top of the box; one that falls out of the bottom with more falling than wanted is
   *  not sent back. A drop the eye has left behind comes in again on the far side. */
  _rainStep(R, want, eye, dt){
    const n=Math.max(want.wanted|0, Math.ceil(want.max)|0, 1);
    const box=want.diameter, half=box/2, hMin=want.hMin, hMax=Math.max(want.hMin, want.hMax);
    if(!R.p || R.n<n){
      const old=R.p, on=old? R.n|0 : 0;
      R.p=new Float32Array(n*6); R.buf=new Float32Array(n*9);
      if(old) R.p.set(old.subarray(0, on*6));
      for(let i=on;i<n;i++) R.p[i*6+5]=0;
      R.n=n;
    }
    if(R.alive==null) R.alive=0;
    const top=k=>{
      R.p[k]=eye[0]+(Math.random()*2-1)*half;
      R.p[k+1]=eye[1]+(Math.random()*2-1)*half;
      R.p[k+2]=eye[2]+hMin+Math.random()*(hMax-hMin);
      R.p[k+3]=8+Math.random()*8;     // half-length
      R.p[k+4]=0.7+Math.random()*0.3; // how far it leans with the wind
      R.p[k+5]=1;
    };
    let live=0; for(let i=0;i<R.n;i++) if(R.p[i*6+5]) live++;
    R.spawn=(R.spawn||0)+Math.max(0, want.wanted-live)*dt/want.entrance;
    for(let i=0;i<R.n && R.spawn>=1;i++){ const k=i*6; if(!R.p[k+5]){ top(k); R.spawn-=1; live++; } }
    if(R.spawn>=1) R.spawn=0;
    const fall=want.gravity*dt, wind=R.wind||[0,0];
    for(let i=0;i<R.n;i++){
      const k=i*6; if(!R.p[k+5]) continue;
      const lean=R.p[k+4];
      R.p[k]+=wind[0]*lean*fall; R.p[k+1]+=wind[1]*lean*fall;
      R.p[k+2]-=fall;
      const dx=R.p[k]-eye[0], dy=R.p[k+1]-eye[1];
      if(dx>half) R.p[k]-=box; else if(dx<-half) R.p[k]+=box;
      if(dy>half) R.p[k+1]-=box; else if(dy<-half) R.p[k+1]+=box;
      if(R.p[k+2]<eye[2]-hMin || R.p[k+2]>eye[2]+hMax+50){
        if(live>want.wanted){ R.p[k+5]=0; live--; }
        else R.p[k+2]=eye[2]+hMin+Math.random()*(hMax-hMin);
      }
    }
    R.alive=live;
  },
  _drawRain(VP, eye, airOn, sun, fogK, side, pr0){
    const want=this.precipNow();
    if(!want || want.kind!=='rain'){ if(this._rain) this._rain.p=null; return; }
    const gl=this.gl, o=this.opts, R=this._rainInit();
    if(!R.texAsked && typeof loadTexture==='function'){
      R.texAsked=true;
      loadTexture('textures\\tx_raindrop_01.dds').then(t=>{ R.tex=(t&&t.gl)||null; this.dirty=true; }).catch(()=>{});
    }
    const now=performance.now()/1000;
    if(side<=0){
      const dt=R.last==null? 0 : Math.min(0.1, Math.max(0, now-R.last));
      R.last=now;
      // The blended wind, as a slope along its way: tan(atan(wind x 0.02)).
      const sl=Math.tan(want.tilt||0), wd=want.windDir||[0, 1];
      R.wind=[wd[0]*sl, wd[1]*sl];
      this._rainStep(R, want, eye, dt);
    }
    if(!R.p) return;
    const B=R.buf; let n=0;
    for(let i=0;i<R.n;i++){
      const k=i*6; if(!R.p[k+5]) continue;
      const b=n*9; n++;
      B[b]=R.p[k]; B[b+1]=R.p[k+1]; B[b+2]=R.p[k+2]; B[b+3]=R.p[k+3];
      B[b+4]=0.75; B[b+5]=0.8; B[b+6]=0.85; B[b+7]=R.tex? 0.9 : 0.35;
      B[b+8]=R.p[k+4];
    }
    if(!n){ this.rainDropsDrawn=0; this.dirty=true; return; }
    const pr=R.prog; gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uVP,false,VP);
    gl.uniform3fv(pr.u.uEye,eye);
    gl.uniform2fv(pr.u.uWind,R.wind||[0,0]);
    gl.uniform3fv(pr.u.uSun,sun);
    gl.uniform1f(pr.u.uBright, o.bright==null?1.0:o.bright);
    gl.uniform1i(pr.u.uTex,0);
    gl.uniform3fv(pr.u.uFogCol,this.backdrop());
    if(fogK!=null) gl.uniform1f(pr.u.uFogK,fogK);
    airOn(pr);
    gl.uniform1i(pr.u.uSide, side|0);
    gl.uniform1f(pr.u.uWaterZ, this.water? this.water.z : 0);
    if(pr.u.uFogBlack) gl.uniform1i(pr.u.uFogBlack,0);
    gl.uniform3fv(pr.u.uEmissive,[0.25,0.25,0.25]);
    gl.uniform1f(pr.u.uMatAlpha,1.0);
    gl.uniform1i(pr.u.uLit,1);
    this.depthAsGame(gl);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, R.tex||this.white);
    gl.uniform1i(pr.u.uHasTex, R.tex?1:0);
    gl.bindVertexArray(R.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,R.inst);
    gl.bufferData(gl.ARRAY_BUFFER,B.subarray(0,n*9),gl.DYNAMIC_DRAW);
    gl.drawElementsInstanced(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,0,n);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    this._texU=null;
    this.rainDropsDrawn=n;   // for the tests
    this.dirty=true;
  },

  /* ---- snow: the game's flakes (0x4502a0, 0x452300, 0x4525d0, 0x43c030; r52_sky 8, r73_reading_list 6.3) ---- */
  /** The flake: `BM_Snow_01.nif`'s first shape, read once. `{ready, geo, tex, blend}` when
   *  read, `{failed:true}` when the install has none (snow.nif's systems then stand in). */
  _snowFlakeAsk(){
    const F=this._snowFlake||(this._snowFlake={asked:false, ready:false, failed:false, tex:null, half:4, geo:null, gl:null,
                                                 blend:['SRC_ALPHA','ONE_MINUS_SRC_ALPHA']});
    if(F.asked || typeof loadMeshes!=='function') return F;
    F.asked=true;
    loadMeshes(['Meshes\\BM_Snow_01.nif']).then(([info])=>{
      const part=info && !info.err && (info.parts||[]).find(p=>p && p.pos && p.pos.length>=3);
      if(!part){ F.failed=true; this.dirty=true; return; }
      F.geo=this._snowFlakeGeo(part); F.billboard=!!part.billboard;
      F.half=F.geo.half;
      // The NiAlphaProperty's blend (bit 0 on, then the four-bit source and destination codes).
      const af=part.alphaFlags|0;
      if((af&1) && typeof PART_BLEND!=='undefined') F.blend=[PART_BLEND[(af>>1)&15]||'SRC_ALPHA', PART_BLEND[(af>>5)&15]||'ONE_MINUS_SRC_ALPHA'];
      F.ready=true;
      const done=t=>{ F.tex=(t&&t.gl)||null; this.dirty=true; };
      if(part.glTex) done(part.glTex);
      else if(part.tex && typeof loadTexture==='function') loadTexture(part.tex).then(done).catch(()=>{});
      this.dirty=true;
    }).catch(()=>{ F.failed=true; this.dirty=true; });
    return F;
  },
  /** The flake's shape as drawn at a flake: its vertices about the flake (a shape under a
   *  NiBillboardNode in its node's frame, put back at the node's origin and scale, but not
   *  turned to the eye), its UVs and triangles, and its half-size (the largest extent's half).
   *  A shape with no triangles or UVs is drawn as an upright square of its size. */
  _snowFlakeGeo(part){
    const P=part.pos, nv=(P.length/3)|0, pos=new Float32Array(nv*3);
    const bb=part.billboard||null, o=(bb && bb.origin)||[0,0,0], sc=(bb && bb.scale)||1;
    const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<nv;i++) for(let j=0;j<3;j++){
      const v=bb? o[j]+sc*P[i*3+j] : P[i*3+j]; pos[i*3+j]=v;
      if(v<lo[j]) lo[j]=v; if(v>hi[j]) hi[j]=v;
    }
    const ext=Math.max(hi[0]-lo[0], hi[1]-lo[1], hi[2]-lo[2]);
    const half=(isFinite(ext) && ext>0)? ext/2 : 4;
    if(part.idx && part.idx.length>=3 && part.uv && part.uv.length>=nv*2)
      return {pos, uv:part.uv, idx:part.idx, half};
    const h=half;
    return {pos:new Float32Array([-h,0,-h, h,0,-h, h,0,h, -h,0,h]), uv:new Float32Array([0,1, 1,1, 1,0, 0,0]),
            idx:new Uint16Array([0,1,2, 0,2,3]), half};
  },
  /** The wind's tilt on every flake: about X by atan(wind speed x 0.02), positive for snow
   *  (r52_sky 3), as a column-major 3 x 3 for the shader. The engine turns the other way from the
   *  usual right hand, so a positive angle leans the top toward +Y, downwind
   *  (cs-ghidra/archive/r120_sky_and_weather.md 4, H). A flake whose root is a NiBillboardNode
   *  (`billboard`, as the retail `BM_Snow_01.nif`'s is) has its rotation set to the camera's at
   *  every draw, so the tilt does nothing on it: no tilt. */
  _snowTilt(want, billboard){
    if(billboard) return new Float32Array([1,0,0, 0,1,0, 0,0,1]);
    const v=(want && want.wind)||[0,0], a=Math.atan(Math.hypot(v[0]||0, v[1]||0)*0.02), c=Math.cos(a), s=Math.sin(a);
    return new Float32Array([1,0,0, 0,c,-s, 0,s,c]);
  },
  /** The flakes added this frame (0x4502a0; cs-ghidra/archive/r115_todo_guesses_2.md 1, r120_sky_and_weather.md 4, H): with
   *  the roll at or under `room` / `wanted` (the falling flakes short of the wanted count, over it), `room` x dt / Snow
   *  Entrance Speed rounded up. While more fall than are wanted (`room` under 0: the difference taken without its sign),
   *  one more comes in every frame until the pool is used up (`free`, the pool's unused places). */
  _snowSpawnCount(room, wanted, dt, entrance, free){
    if(!(wanted>0)) return 0;
    if(room<0) return free>0? 1 : 0;
    if(!(room>0)) return 0;
    const r=(typeof Sky==='object' && Sky.rand)? Sky.rand() : Math.random();
    if(!(r<=room/wanted)) return 0;
    return Math.min(room, Math.ceil(room*(dt>0? dt : 0)/Math.max(1e-3, entrance||5)));
  },
  /** A new flake's life: 7.5 to 30 s (0x452300, r69_open_rows 6). GUESS: an even spread over
   *  that range (TODO.md "Snow ... a flake's life"). */
  _snowLife(){ return 7.5+Math.random()*22.5; },
  /** What a flake's life gets at its end while the snow is not leaving (r115 1, H). */
  SNOW_MORE:15,
  /** Moves the flakes on by `dt`: a pool of Max Snowflakes (`S.p`: x, y, z, alive; `S.t`: the
   *  time each has left), of which `S.alive` are falling, round `at`, the player's position
   *  (`_snowAt`; the eye where there is no player). New ones come in by `_snowSpawnCount`,
   *  Snow Height Min to Max over the player, or all that are wanted at once with `snap`, from
   *  Low Kill below to High Kill above. Each moves with the blended wind and falls at
   *  `want.fall` a second, wrapping sideways in the square Snow Diameter across and from Low
   *  Kill below back to High Kill above, always (0x4525d0). Its time runs down; at the end it
   *  leaves while `want.ending` (snow is the current weather and a change is under way), and
   *  otherwise its time is topped up. */
  _snowStep(S, want, eye, dt, snap, waterZ, at){
    at=at||eye;
    // Snow Ripples (Morrowind.ini, off in the retail one): a flake under the water within Snow Ripple Radius of the eye
    // rings it, Snow Ripples Per Flake times, in the ripple field the rain uses (43_wg_rain.js `rainHit`), and does so every
    // frame it is still under, not once as it goes in (cs-ghidra/archive/r69_open_rows.md, H): a flake keeps falling to Low Kill, so
    // one in the water rings it frame after frame, and more often at a higher frame rate. `rainHit` keeps at most 256 a
    // step, as before; with many flakes under the water near the eye that cap is reached and the rest of that frame's are
    // dropped. GUESS: the game's own cap on its ring sprites is not read (TODO.md "Music, region sounds and snow ripples").
    const rip=want.ripples && waterZ!=null && isFinite(waterZ) && !snap && this.rainHit? want : null;
    const n=Math.max(want.wanted|0, Math.ceil(want.max)|0, 1);
    if(!S.p || S.n<n){
      const old=S.p, oldT=S.t, on=old? S.n|0 : 0;
      S.p=new Float32Array(n*4); S.t=new Float32Array(n);
      if(old) S.p.set(old.subarray(0, on*4));
      if(oldT) S.t.set(oldT.subarray(0, Math.min(on, oldT.length)));
      S.n=n;
    }
    if(!S.t || S.t.length<S.n) S.t=Object.assign(new Float32Array(S.n), S.t||[]);
    const box=want.diameter, half=box/2, low=want.lowKill, high=want.highKill, span=Math.max(1, low+high);
    const hMin=want.hMin, hMax=Math.max(want.hMin, want.hMax);
    const put=(i, fill)=>{
      const k=i*4;
      S.p[k]=at[0]+(Math.random()*2-1)*half;
      S.p[k+1]=at[1]+(Math.random()*2-1)*half;
      S.p[k+2]=fill? at[2]-low+Math.random()*(low+high) : at[2]+hMin+Math.random()*(hMax-hMin);
      S.p[k+3]=1;
      S.t[i]=this._snowLife();
    };
    let live=0; for(let i=0;i<S.n;i++) if(S.p[i*4+3]) live++;
    const room=want.wanted-live;
    let add=snap? Math.max(0, room) : this._snowSpawnCount(room, want.wanted, dt, want.entrance, S.n-live);
    for(let i=0;i<S.n && add>0;i++) if(!S.p[i*4+3]){ put(i, snap); add--; live++; }
    const w=want.wind||[0,0], mx=w[0]*dt, my=w[1]*dt, mz=-(want.fall||0)*dt;
    for(let i=0;i<S.n;i++){
      const k=i*4; if(!S.p[k+3]) continue;
      // Its time: at the end it leaves only while the snow is giving way to another weather.
      S.t[i]-=dt;
      if(S.t[i]<=0){
        if(want.ending){ S.p[k+3]=0; live--; continue; }
        // 15 s more (cs-ghidra/archive/r115_todo_guesses_2.md 1, H).
        S.t[i]+=this.SNOW_MORE;
      }
      S.p[k]+=mx; S.p[k+1]+=my; S.p[k+2]+=mz;
      if(rip && S.p[k+2]<waterZ && Math.hypot(S.p[k]-eye[0], S.p[k+1]-eye[1])<=rip.rippleRadius)
        this.rainHit(S.p[k], S.p[k+1], Math.max(1, Math.round(+rip.ripplesPerFlake||1)), rip.rippleScale);
      const dx=S.p[k]-at[0], dy=S.p[k+1]-at[1];
      if(dx>half) S.p[k]-=box*Math.ceil((dx-half)/box); else if(dx<-half) S.p[k]+=box*Math.ceil((-half-dx)/box);
      if(dy>half) S.p[k+1]-=box*Math.ceil((dy-half)/box); else if(dy<-half) S.p[k+1]+=box*Math.ceil((-half-dy)/box);
      const dz=S.p[k+2]-at[2];
      if(dz<-low) S.p[k+2]+=span*Math.ceil((-low-dz)/span);
      else if(dz>high) S.p[k+2]-=span*Math.ceil((dz-high)/span);
    }
    S.alive=live;
  },
  /** The falling flakes over the water line, packed as the particles' instances (position
   *  and half-size, colour and alpha, turn) into `S.buf`; their count. The alpha is the
   *  snow node's, (w - T) / (1 - T). */
  _snowPack(S, F, alpha, waterZ){
    if(!S.p) return 0;
    if(!S.buf || S.buf.length<S.n*9) S.buf=new Float32Array(S.n*9);
    const B=S.buf, a=Math.max(0, Math.min(1, alpha));
    let n=0;
    for(let i=0;i<S.n;i++){
      const k=i*4; if(!S.p[k+3]) continue;
      if(waterZ!=null && S.p[k+2]<waterZ) continue;   // under the water: hidden
      const b=n*9; n++;
      B[b]=S.p[k]; B[b+1]=S.p[k+1]; B[b+2]=S.p[k+2]; B[b+3]=F.half;
      B[b+4]=1; B[b+5]=1; B[b+6]=1; B[b+7]=a;
      B[b+8]=0;
    }
    return n;
  },
  /** Where the snow is centred: the player's position in Play (73_wg_scripts.js `posOf`, the
   *  feet, in the scene's frame), else the eye: the Preview has no player, so its eye stands
   *  in for one. */
  _snowAt(eye){
    const play=typeof WgPlay==='object' && WgPlay && WgPlay.on;
    if(!play || typeof WgScripts!=='object' || !WgScripts || typeof WgScripts.posOf!=='function') return eye;
    const p=WgScripts.posOf({player:true}), sc=typeof App==='object' && App._scene, o=(sc && sc.origin)||[0,0];
    if(!p || !isFinite(p[0]) || !isFinite(p[1]) || !isFinite(p[2])) return eye;
    return [p[0]-o[0], p[1]-o[1], p[2]];
  },
  /** Which cell the player is in, for the pool's fill at a cell change: the scene and the
   *  exterior cell under `at`. */
  _snowCell(at){
    const sc=typeof App==='object' && App._scene;
    if(!sc) return '';
    if(sc.centre && sc.centre.kind==='int') return 'int';
    const o=sc.origin||[0,0];
    return Math.floor((at[0]+o[0])/8192)+','+Math.floor((at[1]+o[1])/8192);
  },
  /** The flake's GL side: its shape's buffers and the instance stream, made once. */
  _snowFlakeGL(F){
    if(F.gl) return F.gl;
    const gl=this.gl, g=F.geo;
    const G={prog:this._prog(VS_SNOW_FLAKE,FS_PART), count:g.idx.length,
             type:(g.idx instanceof Uint32Array)? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT};
    G.vao=gl.createVertexArray(); gl.bindVertexArray(G.vao);
    this._buf(g.pos); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    this._buf(g.uv);  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4,2,gl.FLOAT,false,0,0);
    const ib=gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,g.idx,gl.STATIC_DRAW);
    G.inst=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,G.inst);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,4,gl.FLOAT,false,36,0);  gl.vertexAttribDivisor(1,1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2,4,gl.FLOAT,false,36,16); gl.vertexAttribDivisor(2,1);
    gl.bindVertexArray(null);
    return (F.gl=G);
  },
  _drawSnow(VP, eye, airOn, sun, fogK, side){
    const want=this.snowNow();
    if(!want){ if(this._snow) this._snow.p=null; this.snowFlakesDrawn=0; return; }
    const F=this._snowFlakeAsk();
    const S=this._snow||(this._snow={p:null, t:null, n:0, alive:0, last:null, snapSeen:null, scene:null, cell:null});
    const now=performance.now()/1000;
    if(side<=0){
      const dt=S.last==null? 0 : Math.min(0.1, Math.max(0, now-S.last));
      S.last=now;
      const at=this._snowAt(eye);
      const sc=(typeof App==='object' && App._scene)||null, cell=this._snowCell(at);
      // All at once: a new pool, an immediate weather switch, a new scene or a cell crossed.
      const snap=!S.p || S.snapSeen!==Sky.precipSnap || S.scene!==sc || S.cell!==cell;
      S.snapSeen=Sky.precipSnap; S.scene=sc; S.cell=cell;
      this._snowStep(S, want, eye, dt, snap, this.water? this.water.z : null, at);
    }
    this.dirty=true;
    if(!F.ready || !F.geo || !this.gl) return;
    const n=this._snowPack(S, F, want.alpha, this.water? this.water.z : null);
    this.snowFlakesDrawn=n;   // for the tests
    if(!n) return;
    const gl=this.gl, o=this.opts, G=this._snowFlakeGL(F), pr=G.prog;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uVP,false,VP);
    gl.uniformMatrix3fv(pr.u.uTilt,false,this._snowTilt(want, !!F.billboard));
    if(pr.u.uEye) gl.uniform3fv(pr.u.uEye,eye);
    if(pr.u.uSun) gl.uniform3fv(pr.u.uSun,sun);
    gl.uniform1f(pr.u.uBright, o.bright==null?1.0:o.bright);
    gl.uniform1i(pr.u.uTex,0); gl.uniform1i(pr.u.uGlow,1);
    gl.uniform3fv(pr.u.uFogCol,this.backdrop());
    if(fogK!=null) gl.uniform1f(pr.u.uFogK,fogK);
    airOn(pr);
    gl.uniform1i(pr.u.uSide, side|0);
    gl.uniform1f(pr.u.uWaterZ, this.water? this.water.z : 0);
    if(pr.u.uFogBlack) gl.uniform1i(pr.u.uFogBlack, F.blend[1]==='ONE'? 1 : 0);
    /* Unlit (0x43c030, r73_reading_list 6.3): the flake's vertex colours ignored and its
       emissive white, so neither the sun nor the ambient touches it: the texture times white,
       at the snow node's alpha (w - T) / (1 - T). FS_PART's uLit 2 is that route. GUESS: the
       shape's own material alpha is taken as not multiplying in (TODO.md "Snow ... the flake's
       material alpha"). */
    gl.uniform3fv(pr.u.uEmissive,[1,1,1]);
    gl.uniform1f(pr.u.uMatAlpha, Math.max(0, Math.min(1, want.alpha)));
    gl.uniform1i(pr.u.uLit, 2);
    this.depthAsGame(gl);
    gl.enable(gl.BLEND); gl.blendFunc(gl[F.blend[0]]||gl.SRC_ALPHA, gl[F.blend[1]]||gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.white); gl.uniform1i(pr.u.uHasGlow, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, F.tex||this.white);
    gl.uniform1i(pr.u.uHasTex, F.tex?1:0);
    gl.bindVertexArray(G.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,G.inst);
    gl.bufferData(gl.ARRAY_BUFFER,S.buf.subarray(0,n*9),gl.DYNAMIC_DRAW);
    gl.drawElementsInstanced(gl.TRIANGLES,G.count,G.type,0,n);
    gl.bindVertexArray(null);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    this._texU=null;
  },

  /* ---- blizzard, ash and blight (and snow.nif where there is no flake): the game's meshes, carried with the eye ---- */
  _wxKey(mesh){ return '__wx:'+mesh; },
  _wxUpdate(eye){
    const want=this.precipNow();
    const mesh=(want && want.kind==='mesh')? want.mesh : null;
    const W=this._wx||(this._wx={mesh:null, at:null, loading:null, failed:new Set()});
    const P=this._parts;
    // The particle runs were cleared with the objects: load again.
    if(W.mesh && P && ![...P.groups.keys()].some(k=>k.startsWith(this._wxKey(W.mesh)))) W.mesh=null;
    if(W.mesh!==mesh){
      if(P && W.mesh) for(const k of [...P.groups.keys()]) if(k.startsWith('__wx:')) P.groups.delete(k);
      W.mesh=null; W.at=null;
      if(mesh && W.loading!==mesh && !W.failed.has(mesh) && typeof loadMeshes==='function'){
        W.loading=mesh;
        loadMeshes(['Meshes\\'+mesh]).then(([info])=>{
          W.loading=null;
          const again=this.precipNow();
          // A setup without the mesh (or one with no systems in it) is asked once.
          if(!info || info.err || !info.particles || !info.particles.length){ W.failed.add(mesh); return; }
          if(!again || again.mesh!==mesh) return;
          // Turned so its +Y runs from Red Mountain to here, for the storms.
          let c=1, s=0;
          if(again.storm){
            const e=this._wxEye||[0,0,0];
            const dx=e[0]-RED_MOUNTAIN[0], dy=e[1]-RED_MOUNTAIN[1], L=Math.hypot(dx,dy)||1;
            const th=Math.atan2(-dx/L, dy/L); c=Math.cos(th); s=Math.sin(th);
          } else if(again.blizzard){ c=0; s=-1; }   // 270 degrees about Z
          const e=this._wxEye||[0,0,0];
          this.addParticleSystems(info.particles, [c,-s,0,e[0], s,c,0,e[1], 0,0,1,e[2]], null, this._wxKey(mesh));
          W.mesh=mesh; W.at=e.slice();
        }).catch(()=>{ W.loading=null; W.failed.add(mesh); });
      }
    }
    this._wxEye=eye.slice();
    // The storm's alpha ramp (25_sky.js `stormAlpha`) on its systems.
    if(W.mesh && P) for(const [k,g] of P.groups) if(k.startsWith('__wx:')) g.alphaK=(want && want.alpha!=null)? want.alpha : 1;
    // Carry the systems with the eye: their emitters move, what they shot stays.
    if(W.mesh && W.at && P){
      const d=[eye[0]-W.at[0], eye[1]-W.at[1], eye[2]-W.at[2]];
      if(d[0]||d[1]||d[2]){
        for(const [k,g] of P.groups){
          if(!k.startsWith('__wx:')) continue;
          for(const r of g.runs){
            for(let i=0;i<3;i++){ r.pos[i]+=d[i]; if(r.npos) r.npos[i]+=d[i]; }
            r.gpos=[];
          }
        }
        W.at=eye.slice();
      }
    }
  },
});

/* The particle pass, with the weather's effects: the meshes kept up to date before it,
   the rain and the snow's flakes drawn after it. */
{
  const base=Renderer.prototype.drawParticles;
  Renderer.prototype.drawParticles=function(VP, eye, airOn, sun, fogK, side){
    this._wxUpdate(eye);
    if(this._parts && this._parts.groups.size) base.call(this, VP, eye, airOn, sun, fogK, side);
    this._drawRain(VP, eye, airOn, sun, fogK, side|0);
    this._drawSnow(VP, eye, airOn, sun, fogK, side|0);
  };
}
