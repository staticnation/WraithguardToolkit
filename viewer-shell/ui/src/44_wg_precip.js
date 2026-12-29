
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
   - Snow: the game's own flakes (`WeatherSnow::simulate` 0x4502a0, cs-ghidra/archive/r52_sky.md 8;
     25_sky.js `snowNow`): a pool of Max Snowflakes, as many falling as floor((w - Snow
     Threshold) x Max Snowflakes / (1 - Threshold)), coming in by chance at up to (wanted -
     active) x dt / Snow Entrance Speed a frame, and all at once after an immediate weather
     switch or a cell change. Each moves with the blended wind and falls at Snow Gravity Scale
     x Precip Gravity, wrapping round the eye in a square Snow Diameter across and between Snow
     Low Kill below and Snow High Kill above; under the water line it is not drawn. The node's
     alpha (w - T) / (1 - T) is on every flake. A flake is the game's `BM_Snow_01.nif` (the
     pool's mesh, 0x43c030, r43_sky 4), a billboard root: drawn here as its texture on a quad
     facing the eye, the mesh's size, with its material. `snow.nif`'s own systems stay off
     while the pool runs; they come back only where the install has no readable flake mesh.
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

Object.assign(Renderer.prototype,{
  /** Whether the weather's effects can show: the Particles switch on, the eye over the water,
   *  outdoors (or in a room that behaves so), and a sky to ask. */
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
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false);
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
    gl.depthMask(true);
    this._texU=null;
    this.rainDropsDrawn=n;   // for the tests
    this.dirty=true;
  },

  /* ---- snow: the game's flakes (0x4502a0, 0x452300, 0x4525d0; r52_sky 8) ---- */
  /** The flake: `BM_Snow_01.nif`'s first textured shape, read once. `{tex, half, ...}` when
   *  read, `{failed:true}` when the install has none (snow.nif's systems then stand in). */
  _snowFlakeAsk(){
    const F=this._snowFlake||(this._snowFlake={asked:false, ready:false, failed:false, tex:null, half:4,
                                                 matAlpha:1, emissive:[0,0,0], diffuse:[1,1,1], vcolMode:2, unlit:false,
                                                 blend:['SRC_ALPHA','ONE_MINUS_SRC_ALPHA']});
    if(F.asked || typeof loadMeshes!=='function') return F;
    F.asked=true;
    loadMeshes(['Meshes\\BM_Snow_01.nif']).then(([info])=>{
      const part=info && !info.err && (info.parts||[]).find(p=>p && p.pos && p.pos.length>=3);
      if(!part){ F.failed=true; this.dirty=true; return; }
      // Its size: the largest extent of the shape, as the half-size of the quad.
      const P=part.pos, lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
      for(let i=0;i+2<P.length;i+=3) for(let j=0;j<3;j++){ const v=P[i+j]; if(v<lo[j]) lo[j]=v; if(v>hi[j]) hi[j]=v; }
      const ext=Math.max(hi[0]-lo[0], hi[1]-lo[1], hi[2]-lo[2]);
      if(isFinite(ext) && ext>0) F.half=ext/2;
      if(part.matAlpha!=null && isFinite(part.matAlpha)) F.matAlpha=+part.matAlpha;
      if(part.emissive) F.emissive=part.emissive.slice(0,3);
      if(part.diffuse) F.diffuse=part.diffuse.slice(0,3);
      if(part.vcolMode!=null) F.vcolMode=part.vcolMode|0;
      F.unlit=!!part.unlit;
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
  /** The new flakes this frame: `room` short of the wanted count, `x` = room x dt / Snow
   *  Entrance Speed. GUESS (r52_sky 8 says only "by chance, up to"): x x rand, rounded down,
   *  plus one more with the chance of what was rounded off. TODO.md: read in 0x4502a0 how the
   *  chance enters. */
  _snowSpawnCount(room, x){
    if(!(room>0) || !(x>0)) return 0;
    const r=(typeof Sky==='object' && Sky.rand)? ()=>Sky.rand() : Math.random;
    const k=Math.min(room, x)*r(), n=Math.floor(k);
    return Math.min(room, n+(r()<k-n? 1 : 0));
  },
  /** Moves the flakes on by `dt`: a pool of Max Snowflakes (`S.p`: x, y, z, alive), of which
   *  `S.alive` are falling. New ones come in by `_snowSpawnCount`, or all that are wanted at
   *  once with `snap`. Each moves with the blended wind and falls at `want.fall` a second,
   *  wrapping round the eye: sideways in the square Snow Diameter across, and from Low Kill
   *  below back to High Kill above. One that falls past Low Kill with more falling than wanted
   *  is not sent back. */
  _snowStep(S, want, eye, dt, snap, waterZ){
    // Snow Ripples (Morrowind.ini, off in the retail one): a flake under the water within Snow Ripple Radius of the eye
    // rings it, Snow Ripples Per Flake times, in the ripple field the rain uses (43_wg_rain.js `rainHit`), and does so every
    // frame it is still under, not once as it goes in (cs-ghidra/archive/r69_open_rows.md, H): a flake keeps falling to Low Kill, so
    // one in the water rings it frame after frame, and more often at a higher frame rate. `rainHit` keeps at most 256 a
    // step, as before; with many flakes under the water near the eye that cap is reached and the rest of that frame's are
    // dropped. GUESS: the game's own cap on its ring sprites is not read (TODO.md "Music, region sounds and snow ripples").
    const rip=want.ripples && waterZ!=null && isFinite(waterZ) && !snap && this.rainHit? want : null;
    const n=Math.max(want.wanted|0, Math.ceil(want.max)|0, 1);
    if(!S.p || S.n<n){
      const old=S.p, on=old? S.n|0 : 0;
      S.p=new Float32Array(n*4);
      if(old) S.p.set(old.subarray(0, on*4));
      S.n=n;
    }
    const box=want.diameter, half=box/2, low=want.lowKill, high=want.highKill, span=Math.max(1, low+high);
    // GUESS: where a new flake starts (`WeatherParticleSnowflake::create` 0x452300 is not read):
    // anywhere in the square, Snow Height Min to Max above the eye (the rain's scheme), within
    // the kill heights. TODO.md: read 0x452300.
    const hMin=Math.min(want.hMin, high), hMax=Math.min(Math.max(want.hMin, want.hMax), high);
    const put=k=>{
      S.p[k]=eye[0]+(Math.random()*2-1)*half;
      S.p[k+1]=eye[1]+(Math.random()*2-1)*half;
      S.p[k+2]=eye[2]+hMin+Math.random()*(hMax-hMin);
      S.p[k+3]=1;
    };
    let live=0; for(let i=0;i<S.n;i++) if(S.p[i*4+3]) live++;
    const room=Math.max(0, want.wanted-live);
    let add=snap? room : this._snowSpawnCount(room, room*dt/want.entrance);
    for(let i=0;i<S.n && add>0;i++){ const k=i*4; if(!S.p[k+3]){ put(k); add--; live++; } }
    const w=want.wind||[0,0], mx=w[0]*dt, my=w[1]*dt, mz=-(want.fall||0)*dt;
    for(let i=0;i<S.n;i++){
      const k=i*4; if(!S.p[k+3]) continue;
      S.p[k]+=mx; S.p[k+1]+=my; S.p[k+2]+=mz;
      if(rip && S.p[k+2]<waterZ && Math.hypot(S.p[k]-eye[0], S.p[k+1]-eye[1])<=rip.rippleRadius)
        this.rainHit(S.p[k], S.p[k+1], Math.max(1, Math.round(+rip.ripplesPerFlake||1)), rip.rippleScale);
      const dx=S.p[k]-eye[0], dy=S.p[k+1]-eye[1];
      if(dx>half) S.p[k]-=box*Math.ceil((dx-half)/box); else if(dx<-half) S.p[k]+=box*Math.ceil((-half-dx)/box);
      if(dy>half) S.p[k+1]-=box*Math.ceil((dy-half)/box); else if(dy<-half) S.p[k+1]+=box*Math.ceil((-half-dy)/box);
      const dz=S.p[k+2]-eye[2];
      if(dz<-low){
        // GUESS: a flake over the wanted count leaves as it falls out (the rain's rule; r52_sky 8
        // gives only the wrap). TODO.md: read 0x4525d0.
        if(live>want.wanted){ S.p[k+3]=0; live--; }
        else S.p[k+2]+=span*Math.ceil((-low-dz)/span);
      } else if(dz>high) S.p[k+2]-=span*Math.ceil((dz-high)/span);
    }
    S.alive=live;
  },
  /** The falling flakes over the water line, packed as the particles' instances (position
   *  and half-size, colour and alpha, turn) into `S.buf`; their count. */
  _snowPack(S, F, alpha, waterZ){
    if(!S.p) return 0;
    if(!S.buf || S.buf.length<S.n*9) S.buf=new Float32Array(S.n*9);
    const B=S.buf, a=Math.max(0, Math.min(1, alpha))*F.matAlpha;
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
  /** Which cell the eye is in, for the pool's fill at a cell change: the scene and the
   *  exterior cell under the eye. */
  _snowCell(eye){
    const sc=typeof App==='object' && App._scene;
    if(!sc) return '';
    if(sc.centre && sc.centre.kind==='int') return 'int';
    const o=sc.origin||[0,0];
    return Math.floor((eye[0]+o[0])/8192)+','+Math.floor((eye[1]+o[1])/8192);
  },
  _drawSnow(VP, eye, airOn, sun, fogK, side){
    const want=this.snowNow();
    if(!want){ if(this._snow) this._snow.p=null; this.snowFlakesDrawn=0; return; }
    const F=this._snowFlakeAsk();
    const S=this._snow||(this._snow={p:null, n:0, alive:0, last:null, snapSeen:null, scene:null, cell:null});
    const now=performance.now()/1000;
    if(side<=0){
      const dt=S.last==null? 0 : Math.min(0.1, Math.max(0, now-S.last));
      S.last=now;
      const sc=(typeof App==='object' && App._scene)||null, cell=this._snowCell(eye);
      // All at once: a new pool, an immediate weather switch, a new scene or a cell crossed.
      const snap=!S.p || S.snapSeen!==Sky.precipSnap || S.scene!==sc || S.cell!==cell;
      S.snapSeen=Sky.precipSnap; S.scene=sc; S.cell=cell;
      this._snowStep(S, want, eye, dt, snap, this.water? this.water.z : null);
    }
    this.dirty=true;
    if(!F.ready || !this.gl) return;
    const n=this._snowPack(S, F, want.alpha, this.water? this.water.z : null);
    this.snowFlakesDrawn=n;   // for the tests
    if(!n) return;
    this._partInit();
    const gl=this.gl, o=this.opts, P=this._parts, pr=this.progPart;
    gl.useProgram(pr.p);
    const c=this.cam, ce=Math.cos(c.el), se=Math.sin(c.el), ca=Math.cos(c.az), sa=Math.sin(c.az);
    gl.uniformMatrix4fv(pr.u.uVP,false,VP);
    gl.uniform3fv(pr.u.uRight,[-sa, ca, 0]); gl.uniform3fv(pr.u.uUp,[-se*ca, -se*sa, ce]);
    gl.uniform3fv(pr.u.uSun,sun);
    gl.uniform1f(pr.u.uBright, o.bright==null?1.0:o.bright);
    gl.uniform1i(pr.u.uTex,0); gl.uniform1i(pr.u.uGlow,1);
    gl.uniform3fv(pr.u.uFogCol,this.backdrop());
    if(fogK!=null) gl.uniform1f(pr.u.uFogK,fogK);
    airOn(pr);
    gl.uniform1i(pr.u.uSide, side|0);
    gl.uniform1f(pr.u.uWaterZ, this.water? this.water.z : 0);
    if(pr.u.uFogBlack) gl.uniform1i(pr.u.uFogBlack, F.blend[1]==='ONE'? 1 : 0);
    /* GUESS: the flake is lit as a sheet facing the eye (a NiAutoNormalParticles' way) with
       its shape's material and vertex-colour routing; how the game lights BM_Snow_01's clones
       is not in the notes. TODO.md: read the flake's properties in 0x43c030 / 0x452300. */
    gl.uniform3fv(pr.u.uEmissive, F.emissive);
    gl.uniform3fv(pr.u.uMatDiffuse, F.diffuse);
    gl.uniform3fv(pr.u.uMatAmbient, F.diffuse);
    gl.uniform1i(pr.u.uVColMode, F.vcolMode);
    gl.uniform1i(pr.u.uPartLight, 1);
    gl.uniform1f(pr.u.uMatAlpha, F.matAlpha*Math.max(0, Math.min(1, want.alpha)));
    gl.uniform1i(pr.u.uLit, typeof partLitRoute==='function'? partLitRoute(F.unlit, F.vcolMode) : 1);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.enable(gl.BLEND); gl.blendFunc(gl[F.blend[0]]||gl.SRC_ALPHA, gl[F.blend[1]]||gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.CULL_FACE);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.white); gl.uniform1i(pr.u.uHasGlow, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, F.tex||this.white);
    gl.uniform1i(pr.u.uHasTex, F.tex?1:0);
    gl.bindVertexArray(P.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,P.inst);
    gl.bufferData(gl.ARRAY_BUFFER,S.buf.subarray(0,n*9),gl.DYNAMIC_DRAW);
    gl.drawElementsInstanced(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,0,n);
    gl.bindVertexArray(null);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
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
