/* Gardenfell, 10_preview.js. Copyright (c) 2026 Robin Hjelte. MIT License; see page-source/LICENSE. */










/* One mesh, parsed by the engine and sent as draw geometry.
   ==========================================================

   Not the raw NIF: everything the renderer does not use is dropped on the way, so the
   buffers that arrive are smaller than the file they came from. The page used to hold
   a complete NIF reader for this, and two readers of a format this awkward — record
   layouts that have to be *scanned* for when a version is unexpected — is not a thing
   to keep in step.

   `colTris` is deliberately absent. The engine is the only thing that tests a blade
   against a collision shape, so the triangles never cross; what comes over is the
   verdict (`colSource`, `colRadius`), which is all the page needs to describe an
   object. Anything here that starts reasoning from geometry it has not been sent is
   already wrong — that mistake shipped once, as a panel reporting no obstacles over a
   cell full of them. */
const COL_SOURCE=['collision','visible','bounds','none'];

/* What is already being fetched.

   The cache is a map of finished records, and the slot cards read it synchronously, so
   it cannot hold promises. But two callers asking for the same mesh at the same moment
   is the normal case — the scatter asks once per group — and the fix for that used to
   be to put the empty record in the cache *before* the fetch. The second caller then
   got a record with no geometry in it and drew nothing: connect an install and the
   first frame came up empty, until any redraw filled it in from the by-then-finished
   record. So the fetch is shared as a promise, and the cache only ever holds a record
   that is finished. */
const _meshLoading=new Map();
const _texLoading=new Map();
let _meshEpoch=0;      // resets within one install also invalidate pending mesh reads
let _textureEpoch=0;   // cache resets also invalidate reads and decodes still in flight

/** Forgets every loaded mesh, and the GPU objects keyed by them.
 *
 *  One function because they have to go together: `buildBatch` keeps a vertex array per
 *  mesh part between rescatters (which is what makes a rescatter cheap), and a part that
 *  the cache has dropped can never be asked for again — so its vertex array would sit in
 *  the driver until the window closed. Whatever tears one down owns tearing down the
 *  other, which is §30's rule about the scene cache in a smaller place. */
function dropMeshes(){
  App.meshCache.clear(); _meshEpoch++;
  /* And the reads still in the air. A fetch started under the install being left will
     answer about *that* install — "not found" for a mesh only the other one has — and
     `loadMesh` hands a pending read to whoever asks next. Forgetting them here means a
     caller after the switch starts its own read against the world it can actually see;
     the old promise still resolves for whoever already holds it, and `meshKeeper`
     keeps its answer out of the cache. */
  _meshLoading.clear(); _texLoading.clear(); _textureEpoch++;
  /* And the pictures drawn from them. A thumbnail is a picture of a mesh in *this*
     install; keeping it across a switch would show a rock from a mod that is no longer
     loaded, on a card naming a mesh that now resolves somewhere else. */
  if(typeof clearMeshThumbs==='function') clearMeshThumbs();
  if(App.R && App.R.dropBatchGpu) App.R.dropBatchGpu();
  // Round 17y: and the parts' own vertex data, which lives as long as the parts do.
  if(App.R && App.R.dropPartGpu) App.R.dropPartGpu();
  if(App.R && App.R.dropSkinTex) App.R.dropSkinTex();   // round 18ff: the bone textures go with the parts
}

/* Round 18ez: a mesh has two faces in the cache - as the file animates, and at its rest
   pose with no `.kf` bound (`|still`). Robin: "For static pointing at an x mesh with a
   .kf beside it, how does the game understand that it is animated or not?" The class,
   not the mesh - see `mesh_payload` in the shell - and a static and an activator can
   share one file, so the same path is asked for both ways when a cell has both. The
   still face is asked for only when a reference needs it; nearly every mesh has one
   face in the cache and it is the one it always had. */
function meshKey(relPath, still){
  const key=VFS.norm(relPath).toLowerCase();
  return key? (still? key+'|still' : key) : '';
}
function loadMesh(relPath, still){
  const key=meshKey(relPath, still);
  if(!key) return Promise.resolve(null);
  if(App.meshCache.has(key)) return Promise.resolve(App.meshCache.get(key));
  const inflight=_meshLoading.get(key);
  if(inflight) return inflight;
  const p=readMesh(key,relPath,!!still).finally(()=>{ if(_meshLoading.get(key)===p) _meshLoading.delete(key); });
  _meshLoading.set(key,p);
  return p;
}

async function readMesh(key,relPath,still){
  const rec=newMeshRec(relPath);
  rec.still=!!still;
  const keep=meshKeeper(key,rec);
  let ab;
  try{ ab=await Engine.bytes('mesh_data',{path:VFS.norm(relPath), still:!!still}); }
  catch(e){
    rec.err=String(e.message||e);
    App.loadLog.push({k:'e', t:T('report.mesh_missing',{path:relPath})});
    return keep();
  }
  decodeMesh(ab,rec);
  await attachMeshTextures(rec);
  return keep();
}

function newMeshRec(relPath){
  return {parts:[], collision:[], aabb:null, err:null, tris:0, thumb:null,
          path:relPath, colTris:null, colSource:'none', colRadius:0};
}
/* Which install this was read from. A mesh that arrives after the person has
   connected a different one belongs to a world nobody is looking at, and caching it
   would hand the new world the old world's geometry.

   The signature alone is not enough, which is what round 18ab is about. A connect
   stands the old install down, bumps the signature, and only then asks the engine to
   swap — so there is a window in which the page's signature already says "the new
   world" while the engine still answers out of the old one. A read that lands in that
   window fails for every mesh the outgoing install did not have, and the guard, seeing
   its own signature unchanged, filed that failure as the new world's answer: the grass
   went missing and stayed missing until the program was restarted.

   So a read is filed only if two things hold. Its token — the world's signature and the
   connect counter, which ticks at both ends of a connect — must still be current, which
   refuses anything that spanned a boundary. And no connect may be open, which refuses
   the poisonous kind: a read made wholly inside the window, of an install already on
   its way out, whose token is current precisely because nothing moved around it.

   The mesh epoch also rejects reads across a cache reset within the same world,
   such as a texture-detail change. Bundles capture it before queuing any batches. */
function worldToken(){
  return ((typeof GameData!=='undefined')? GameData.sig : '')+'/'+(App.swapEpoch|0);
}
function meshKeeper(key,rec,world,meshEpoch=_meshEpoch){
  if(world==null) world=worldToken();
  return ()=>{ if(!App.swapping && worldToken()===world && _meshEpoch===meshEpoch) App.meshCache.set(key,rec);
               return rec; };
}

/** One key curve at a time, linearly — `[t0,v0, t1,v1, ...]` flat, as decoded.
 *
 *  Round 17m. Morrowind's UV animations are linear ramps and the reader keeps only the
 *  time and the value of each key, so this is the interpolation the data asks for. Off
 *  the ends it holds the first or last value, which is what OpenMW's `interpKey` does.
 *  An empty curve answers `fallback` — 0 for the two offsets, 1 for the two tilings. */
function uvKey(a, t, fallback){
  if(!a || !a.length) return fallback;
  if(t<=a[0]) return a[1];
  const n=a.length;
  if(t>=a[n-2]) return a[n-1];
  for(let i=0;i+3<n;i+=2){
    if(t<=a[i+2]){
      const span=a[i+2]-a[i];
      const f=span>1e-9? (t-a[i])/span : 0;
      return a[i+1]+(a[i+3]-a[i+1])*f;
    }
  }
  return a[n-1];
}

/** A part's texture matrix at wall-clock time `secs`: `[scaleU, scaleV, offU, offV]`.
 *
 *  Round 17m, Robin: "Ex_Vivec_waterfall_03 [...] All have different kinds of
 *  translucency and movement in the meshes. Is that something we can get in our renderer
 *  too? All information should be in the .nif files."
 *
 *  The controller's clock first — `time = frequency·secs + phase`, then wrapped into
 *  `start..stop` — which is OpenMW's `ControllerFunction::calculate` with the Cycle
 *  extrapolation Morrowind's looping effects use. The phase is why the two sheets of
 *  Ex_Vivec_waterfall_01 (5510.32 and 7390.48) do not fall in step. */
function uvAt(an, secs){
  if(!an) return null;
  const span=an.stop-an.start;
  let t=(an.freq||1)*secs+(an.phase||0);
  if(span>1e-9){
    const c=(t-an.start)/span;
    t=an.start+(c-Math.floor(c))*span;
  } else t=an.start;
  return [uvKey(an.us,t,1), uvKey(an.vs,t,1), uvKey(an.u,t,0), uvKey(an.v,t,0)];
}

/* ---- Node and material animation (round 17y) -------------------------------------
   Robin: "The nif f\active_blight_large.NIF is a specific effect which has large flat
   surfaces with translucent smoke like effect rotating upwards. Currently it's shown as a
   still cut out thing in the world." The file is ten translucent sheets, each under a
   NiBSAnimationNode with a NiKeyframeController that turns it and moves it, and each
   with a NiAlphaController fading its material in and out — three clocks per sheet,
   every one of them looping in its own window with its own phase. The engine bakes a
   shape's geometry *under* its animated nodes and sends the chain (`rec.parts[i].anim`);
   these turn a wall-clock second into the matrix and the alpha for this instant. */

/** A NiTimeController's clock: `frequency·secs + phase`, then wrapped into
 *  `start..stop` by the controller's cycle type — bits 1-2 of its flags: 0 loop, 1
 *  reverse (back and forth), 2 clamp. OpenMW's `ControllerFunction::calculate`. */
function ctrlTime(c, secs){
  // Wraithguard: an NPC's blink morph runs on the game's blink clock (18_cellpreview.js `WgBlink`).
  if(c.blink && typeof WgBlink==='object') return WgBlink.time(c, secs);
  const start=+c.start||0, stop=+c.stop||0, span=stop-start;
  let t=(c.freq==null? 1 : +c.freq)*secs+(+c.phase||0);
  if(span<=1e-9) return start;
  const mode=((c.flags|0)>>1)&3;
  if(mode===2) return Math.min(stop, Math.max(start, t));
  const cyc=(t-start)/span;
  let f=cyc-Math.floor(cyc);
  if(mode===1 && (Math.floor(cyc)&1)) f=1-f;
  return start+f*span;
}

/** Linear key lookup in a list of `[t, v0, v1, ...]` keys: the values at `t`, held at
 *  the ends. `null` for an empty list. */
function keyAt(keys, t){
  if(!keys || !keys.length) return null;
  const first=keys[0], last=keys[keys.length-1];
  if(t<=first[0]) return first.slice(1);
  if(t>=last[0]) return last.slice(1);
  for(let i=0;i+1<keys.length;i++){
    const a=keys[i], b=keys[i+1];
    if(t<=b[0]){
      const span=b[0]-a[0], f=span>1e-9? (t-a[0])/span : 0;
      const out=new Array(a.length-1);
      for(let k=1;k<a.length;k++) out[k-1]=a[k]+(b[k]-a[k])*f;
      return out;
    }
  }
  return last.slice(1);
}

/** A quaternion key list at `t`, blended the short way round and renormalised —
 *  OpenMW's `Quat::slerp` for keys this close is a nlerp, and the sheets turn a few
 *  degrees a key. `[w,x,y,z]`. */
function quatAt(keys, t){
  if(!keys || !keys.length) return null;
  const first=keys[0], last=keys[keys.length-1];
  if(t<=first[0]) return first.slice(1);
  if(t>=last[0]) return last.slice(1);
  for(let i=0;i+1<keys.length;i++){
    const a=keys[i], b=keys[i+1];
    if(t<=b[0]){
      const span=b[0]-a[0], f=span>1e-9? (t-a[0])/span : 0;
      let dot=a[1]*b[1]+a[2]*b[2]+a[3]*b[3]+a[4]*b[4];
      const s=dot<0? -1 : 1;
      const q=[a[1]+(s*b[1]-a[1])*f, a[2]+(s*b[2]-a[2])*f, a[3]+(s*b[3]-a[3])*f, a[4]+(s*b[4]-a[4])*f];
      const L=Math.hypot(q[0],q[1],q[2],q[3])||1;
      return [q[0]/L,q[1]/L,q[2]/L,q[3]/L];
    }
  }
  return last.slice(1);
}

/** A unit quaternion `[w,x,y,z]` as a row-major 3x3. */
function quatMat3(q){
  const [w,x,y,z]=q;
  return [1-2*(y*y+z*z), 2*(x*y-w*z),   2*(x*z+w*y),
          2*(x*y+w*z),   1-2*(x*x+z*z), 2*(y*z-w*x),
          2*(x*z-w*y),   2*(y*z+w*x),   1-2*(x*x+y*y)];
}

/** Three Euler channels as a row-major 3x3, composed in the file's own axis order (18gf):
 *  channel i turns about axis order[i], the first channel applied first, so the matrix is
 *  R(ax2)·R(ax1)·R(ax0). Order 0 is XYZ, which is z·y·x as every file read before stated.
 *  The nine orders are the format's: 0 XYZ, 1 XZY, 2 YZX, 3 YXZ, 4 ZXY, 5 ZYX, 6 XYX, 7 YZY,
 *  8 ZXZ. */
const EULER_AXES=[[0,1,2],[0,2,1],[1,2,0],[1,0,2],[2,0,1],[2,1,0],[0,1,0],[1,2,1],[2,0,2]];
function rotAbout(axis,a){
  const c=Math.cos(a), s=Math.sin(a);
  return axis===0? [1,0,0, 0,c,-s, 0,s,c] : axis===1? [c,0,s, 0,1,0, -s,0,c] : [c,-s,0, s,c,0, 0,0,1];
}
function eulerMat3(rx,ry,rz,order){
  const ax=EULER_AXES[order|0]||EULER_AXES[0], e=[rx,ry,rz];
  return mul3x3(mul3x3(rotAbout(ax[2],e[2]),rotAbout(ax[1],e[1])),rotAbout(ax[0],e[0]));
}
function mul3x3(a,b){
  return [a[0]*b[0]+a[1]*b[3]+a[2]*b[6], a[0]*b[1]+a[1]*b[4]+a[2]*b[7], a[0]*b[2]+a[1]*b[5]+a[2]*b[8],
          a[3]*b[0]+a[4]*b[3]+a[5]*b[6], a[3]*b[1]+a[4]*b[4]+a[5]*b[7], a[3]*b[2]+a[4]*b[5]+a[5]*b[8],
          a[6]*b[0]+a[7]*b[3]+a[8]*b[6], a[6]*b[1]+a[7]*b[4]+a[8]*b[7], a[6]*b[2]+a[7]*b[5]+a[8]*b[8]];
}

/** Wraithguard: a row-major rotation 3x3 as a unit quaternion `[w,x,y,z]` (`quatMat3`'s inverse). */
function mat3Quat(m){
  const tr=m[0]+m[4]+m[8];
  let w,x,y,z;
  if(tr>0){ const s=Math.sqrt(tr+1)*2; w=0.25*s; x=(m[7]-m[5])/s; y=(m[2]-m[6])/s; z=(m[3]-m[1])/s; }
  else if(m[0]>m[4] && m[0]>m[8]){ const s=Math.sqrt(1+m[0]-m[4]-m[8])*2; w=(m[7]-m[5])/s; x=0.25*s; y=(m[1]+m[3])/s; z=(m[2]+m[6])/s; }
  else if(m[4]>m[8]){ const s=Math.sqrt(1+m[4]-m[0]-m[8])*2; w=(m[2]-m[6])/s; x=(m[1]+m[3])/s; y=0.25*s; z=(m[5]+m[7])/s; }
  else{ const s=Math.sqrt(1+m[8]-m[0]-m[4])*2; w=(m[3]-m[1])/s; x=(m[2]+m[6])/s; y=(m[5]+m[7])/s; z=0.25*s; }
  const L=Math.hypot(w,x,y,z)||1;
  return [w/L,x/L,y/L,z/L];
}
/** Wraithguard: a spherical step from `a` to `b` by `f` (osg::Quat::slerp: the short way). */
function slerpQ(a,b,f){
  let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3], s=1;
  if(d<0){ d=-d; s=-1; }
  let ka, kb;
  if(d>0.9995){ ka=1-f; kb=f; }
  else{ const th=Math.acos(d), sn=Math.sin(th); ka=Math.sin((1-f)*th)/sn; kb=Math.sin(f*th)/sn; }
  const q=[a[0]*ka+s*b[0]*kb, a[1]*ka+s*b[1]*kb, a[2]*ka+s*b[2]*kb, a[3]*ka+s*b[3]*kb];
  const L=Math.hypot(q[0],q[1],q[2],q[3])||1;
  return [q[0]/L,q[1]/L,q[2]/L,q[3]/L];
}
/** Wraithguard: animation blending (79_wg_animblend.js), one node: from the pose `a` it was in
 *  toward the new animation's `b` by `f` - the rotation slerped, the translation lerped, the
 *  scale the new one's at once - as OpenMW's AnimBlendController does each bone. */
function blendTS(a,b,f){
  if(!a || !(f<1)) return b;
  const r=quatMat3(slerpQ(mat3Quat(a.m), mat3Quat(b.m), f));
  return {m:[...r, a.m[9]+(b.m[9]-a.m[9])*f, a.m[10]+(b.m[10]-a.m[10])*f, a.m[11]+(b.m[11]-a.m[11])*f], s:b.s};
}
/** Wraithguard: each node of a chain at `secs`, its own transform (blended from `from` by `f`
 *  when it is blending): the pose a blend starts from when the animation changes again. */
function animLinksAt(nodes, secs, from, f){
  return (nodes||[]).map((L,j)=>blendTS(from && from[j], animNodeAt(L,secs), f));
}

/** `parent × child` for the engine's `[3x3 row-major, translation]` + scale pairs. */
function mulTS(pm,ps,cm,cs){
  const r=mul3x3(pm,cm);
  return {m:[r[0],r[1],r[2],r[3],r[4],r[5],r[6],r[7],r[8],
             pm[9]+(pm[0]*cm[9]+pm[1]*cm[10]+pm[2]*cm[11])*ps,
             pm[10]+(pm[3]*cm[9]+pm[4]*cm[10]+pm[5]*cm[11])*ps,
             pm[11]+(pm[6]*cm[9]+pm[7]*cm[10]+pm[8]*cm[11])*ps],
          s:ps*cs};
}

/** One animated node's transform at wall-clock `secs`: its resting transform with each
 *  keyed channel replaced by the keys' value at the controller's time. */
function animNodeAt(L, secs){
  const t=ctrlTime(L, secs);
  let rot=L.local.slice(0,9), tr=L.local.slice(9,12), sc=L.localS==null? 1 : +L.localS;
  if(L.rot && L.rot.length){ const q=quatAt(L.rot,t); if(q) rot=quatMat3(q); }
  else if(L.xyz){
    const e=[0,1,2].map(k=>{ const v=keyAt(L.xyz[k],t); return v? v[0] : 0; });
    rot=eulerMat3(e[0],e[1],e[2],L.xyzOrder);
  }
  if(L.trans && L.trans.length){ const v=keyAt(L.trans,t); if(v) tr=v; }
  if(L.scale && L.scale.length){ const v=keyAt(L.scale,t); if(v) sc=v[0]; }
  return {m:[...rot,...tr], s:sc};
}

const ANIM_IDENT=new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
// Round 18cr: the resting values `_meshTex` compares against, one object each rather
// than a literal a batch — the shadow keeps the last array it saw and a fresh literal
// would never be equal to itself.
const UV_IDENT=[1,1,0,0];
const BLACK3=[0,0,0];
/** A part's whole animation at `secs` as a column-major mat4 for the vertex shader:
 *  `pre₀ × node₀(t) × pre₁ × node₁(t) × …`, the geometry having been baked under the
 *  last link. The identity when nothing moves. */
/** Whether a part shows at `secs` under its NiVisControllers: each key holds until the
 *  next (a switch, never blended), and every controller over the part must say shown. */
function animVisibleAt(anim, secs){
  if(!anim || !anim.vis || !anim.vis.length) return true;
  for(const c of anim.vis){
    const k=c.keys; if(!k || !k.length) continue;
    const t=ctrlTime(c, secs);
    let v=k[0][1];
    for(let i=0;i<k.length && k[i][0]<=t;i++) v=k[i][1];
    if(!(v>0.5)) return false;
  }
  return true;
}
/** Hidden: every vertex to one point, so no pass (colour, depth, shadow) draws it. */
const ANIM_HIDDEN=new Float32Array([0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1]);

function animMatrixAt(anim, secs, from, f, turn){
  if(anim && anim.vis && anim.vis.length && !animVisibleAt(anim, secs)) return ANIM_HIDDEN;
  if(!anim || !anim.nodes || !anim.nodes.length) return ANIM_IDENT;
  let m=[1,0,0,0,1,0,0,0,1,0,0,0], s=1, j=0;
  // Not blending: through the nodes kept this frame (`animChainCached`).
  if(!(from && f<1)){
    const c=animChainCached(anim, secs, turn); m=c.m; s=c.s;
    return new Float32Array([m[0]*s,m[3]*s,m[6]*s,0, m[1]*s,m[4]*s,m[7]*s,0, m[2]*s,m[5]*s,m[8]*s,0, m[9],m[10],m[11],1]);
  }
  for(const L of anim.nodes){
    const n=blendTS(from && from[j++], animNodeAt(L,secs), f), tn=turn? isTurnNode(L, turn) : null;
    let c;
    if(tn) c=turnedNode({m, s}, L, n, tn);
    else{ const pre=mulTS(m,s,L.pre,L.preS==null? 1 : +L.preS); c=mulTS(pre.m,pre.s,n.m,n.s); }
    m=c.m; s=c.s;
  }
  // Column-major, scale folded into the rotation, translation last.
  return new Float32Array([m[0]*s,m[3]*s,m[6]*s,0, m[1]*s,m[4]*s,m[7]*s,0, m[2]*s,m[5]*s,m[8]*s,0, m[9],m[10],m[11],1]);
}

/* ---- Skinned shapes under an animated skeleton (round 18ag) --------------------------
   Robin: "Lets also tackle the Siltstrider. If possible, I want it to animate properly
   too." The strider's legs are rigid pieces under moving nodes and go through
   `animMatrixAt` above like the blight's sheets; its feelers are two *skinned* shapes, a
   vertex pulled by up to four bones each, and a bone is a node with a chain of its own.
   The engine sends the skin-space vertices, the weights and the bones' chains; these move
   the vertices every frame the way the engine baked the bind pose once:
   v(t) = Σ w_i · chain_i(t) × post_i × trafo_i · v. Done here on the CPU rather than in
   the shader: a few hundred vertices, once a frame, shared by every instance of the mesh,
   against a bone-matrix array the vertex shader would have to be given room for. */

/** A chain of animated nodes at `secs` as the engine's `[3x3, translation]` + scale. */
function animChainTS(nodes, secs, from, f){
  let m=[1,0,0,0,1,0,0,0,1,0,0,0], s=1, j=0;
  for(const L of (nodes||[])){
    const pre=mulTS(m,s,L.pre,L.preS==null? 1 : +L.preS);
    const n=blendTS(from && from[j++], animNodeAt(L,secs), f);
    const c=mulTS(pre.m,pre.s,n.m,n.s);
    m=c.m; s=c.s;
  }
  return {m,s};
}

/** Every bone's skinning matrix at `secs`: its chain, then the still tail down to the
 *  bone, then the skin-to-bone transform. */
function skinBoneMats(skin, secs, from, f, turn){
  const T=skinTree(skin);
  skinTreePose(T, secs, turn);
  // Blending (a few tenths of a second after an animation changes; 78_wg_animblend.js `begin`).
  if(from && f<1) return skinBlended(skin, T, secs, from, f, turn);
  /* Wraithguard (Static 2026-11-23: "fps drop when actors are moving"): each node once. A bone's
     chain runs from the root, so the spine was worked out again for every bone under it, and
     again for each of an actor's skinned parts, each step a few new arrays: thousands of
     objects an actor a frame, and the collector's pauses on top. The chains are one tree
     (`skinTree`); a node is worked out once a frame and kept for the other parts of the same
     actor at the same moment (`SKIN_NODES`, by the node and everything above it). */
  const out=T.out;
  return skin.bones.map((b,i)=>{
    const ni=T.boneNode[i], c=ni<0? SKIN_ROOT : out[ni];
    const p=mulTS(c.m,c.s,b.post,b.postS==null? 1 : +b.postS);
    return mulTS(p.m,p.s,b.trafo,b.trafoS==null? 1 : +b.trafoS);
  });
}
/** Each node of a skin's tree at `secs` into `T.out`: kept from another part of the same
 *  actor at the same moment where there is one (`SKIN_NODES`). */
function skinTreePose(T, secs, turn){
  const N=T.nodes, out=T.out;
  /* A head turn (`turn`, one batch's, see `setBoneTurn`): the named node and every node under it
     are this batch's own - worked out here and not kept in `SKIN_NODES`, which other actors with
     the same skeleton read. The nodes above it stay shared. */
  let hot=null;
  if(turn){
    const key=turn.key||turn.name;
    if(!T.hotFor || T.hotFor!==key){ T.hotFor=key; T.isTurn=N.map(nd=>!!isTurnNode(nd.L, turn)); }
    hot=T.hot||(T.hot=new Uint8Array(N.length));
    hot.fill(0);
  }
  for(let k=0;k<N.length;k++){
    const nd=N[k];
    const own=!!hot && (T.isTurn[k] || (nd.parent>=0 && hot[nd.parent]===1));
    if(own) hot[k]=1;
    else{
      const c=SKIN_NODES.get(nd.sig);
      if(c && c.t===secs){ out[k]=c; continue; }
    }
    const par=nd.parent<0? SKIN_ROOT : out[nd.parent], L=nd.L;
    const a=animNodeAt(L,secs);
    let r;
    if(own && T.isTurn[k]) r=turnedNode(par, L, a, isTurnNode(L, turn));
    else{
      const pre=mulTS(par.m,par.s,L.pre,L.preS==null? 1 : +L.preS);
      r=mulTS(pre.m,pre.s,a.m,a.s);
    }
    r.t=secs;
    out[k]=r;
    if(!own) SKIN_NODES.set(nd.sig, r);
  }
}
/** Wraithguard (NPC head tracking, the ranged aim): the turn of a batch's chain (`next`) that names this link ("Bip01
 *  Head", any case), or null. */
function isTurnNode(L, turn){
  if(!L || !L.name) return null;
  if(L._ln===undefined) L._ln=String(L.name).toLowerCase();
  for(let t=turn; t; t=t.next) if(L._ln===t.name) return t;
  return null;
}
/** A turn as a row-major 3x3: the yaw about the node's Z (up) axis, then the pitch about its X. */
function turnRot(yaw, pitch){
  const cy=Math.cos(yaw), sy=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
  return mul3x3([1,0,0, 0,cp,-sp, 0,sp,cp], [cy,-sy,0, sy,cy,0, 0,0,1]);
}
/** The spine's tilt as a row-major 3x3: about Z, then about Y, each in the engine's sense (a positive angle takes X
 *  toward -Y about Z, and toward +Z about Y). */
function tiltRot(y, z){
  const cy=Math.cos(y), sy=Math.sin(y), cz=Math.cos(z), sz=Math.sin(z);
  return mul3x3([cy,0,-sy, 0,1,0, sy,0,cy], [cz,sz,0, -sz,cz,0, 0,0,1]);
}
/** A node posed with a turn: its local transform (the still part before it, then its motion) with the
 *  turn left-multiplied onto the rotation, the node's own place under its parent kept. */
function turnedNode(par, L, a, turn){
  const q=mulTS(L.pre, L.preS==null? 1 : +L.preS, a.m, a.s);
  const rm=mul3x3(turn.rot, q.m);
  q.m=[rm[0],rm[1],rm[2],rm[3],rm[4],rm[5],rm[6],rm[7],rm[8],q.m[9],q.m[10],q.m[11]];
  return mulTS(par.m,par.s,q.m,q.s);
}
/** Whether a skinned part's bones or a rigid part's chain pass through a node of this (lowercase) name. */
function partHasNode(skin, anim, name){
  const has=L=>L && L.name && String(L.name).toLowerCase()===name;
  if(skin && skin.bones && skin.bones.some(b=>(b.chain||[]).some(has))) return true;
  return !!(anim && anim.nodes && anim.nodes.some(has));
}
/** Wraithguard: the bones mid-blend, node by node as well (Static 2026-11-23: "could still use
 *  optimization to be more fluid"). A bone's `from` is its chain's old pose link by link, or
 *  its whole old transform (`{full}`), or nothing. A node two bones share was in the same old
 *  pose for both, so it is blended once (from the first bone with links that has it); a bone
 *  with a whole transform is its unblended chain blended from it, as `boneFullTS` has it. */
function skinBlended(skin, T, secs, from, f, turn){
  const N=T.nodes, out=T.out, bl=T.bl||(T.bl=new Array(N.length));
  const done=T.done||(T.done=new Uint8Array(N.length));
  const pose=T.pose||(T.pose=new Array(N.length));   // the old pose each blended node was given
  done.fill(0);
  const same=(a,b)=>{
    if(a===b) return true;
    if(!a || !b || Math.abs(a.s-b.s)>1e-9) return false;
    for(let q=0;q<12;q++) if(Math.abs(a.m[q]-b.m[q])>1e-9) return false;
    return true;
  };
  // Two nodes alike in the new animation are one node here; their old poses can still differ.
  // A bone that finds its own unlike the one the node was blended from is blended on its own.
  const alone=new Set();
  for(let i=0;i<skin.bones.length;i++){
    const w=from[i]; if(!w || w.full) continue;
    const path=T.paths[i];
    for(let j=0;j<path.length;j++){
      const k=path[j];
      if(done[k]){ if(!same(pose[k], w[j])){ alone.add(i); break; } continue; }
      done[k]=1; pose[k]=w[j];
      const nd=N[k], L=nd.L, pk=nd.parent;
      const par=pk<0? SKIN_ROOT : (done[pk]? bl[pk] : out[pk]);
      const n=blendTS(w[j], animNodeAt(L,secs), f), tn=turn? isTurnNode(L, turn) : null;
      if(tn){ bl[k]=turnedNode(par, L, n, tn); continue; }
      const pre=mulTS(par.m,par.s,L.pre,L.preS==null? 1 : +L.preS);
      bl[k]=mulTS(pre.m,pre.s,n.m,n.s);
    }
  }
  return skin.bones.map((b,i)=>{
    const w=from[i], ni=T.boneNode[i];
    if(alone.has(i)){ const p=boneFullTS(b, secs, w, f); return mulTS(p.m,p.s,b.trafo,b.trafoS==null? 1 : +b.trafoS); }
    let c=ni<0? SKIN_ROOT : out[ni];
    if(w && !w.full && ni>=0) c=bl[ni];
    let p=mulTS(c.m,c.s,b.post,b.postS==null? 1 : +b.postS);
    if(w && w.full) p=blendTS(w.full, p, f);
    return mulTS(p.m,p.s,b.trafo,b.trafoS==null? 1 : +b.trafoS);
  });
}
/** Wraithguard: a rigid part's chain at `secs` through the same nodes (`SKIN_NODES`): a head
 *  or a held weapon under the skeleton's nodes takes them from the body's skin, worked out
 *  once this frame. The chain's numbers (`_sigs`) are found once a part. */
function animChainCached(anim, secs, turn){
  const nodes=anim.nodes;
  if(!anim._sigs){
    if(SKIN_SIG.size>200000){ SKIN_SIG.clear(); SKIN_NODES.clear(); }
    let psig=0;
    anim._sigs=nodes.map(L=>{
      const key=psig+'/'+skinLinkSig(L);
      let sig=SKIN_SIG.get(key);
      if(sig==null){ sig=++SKIN_SIG_N; SKIN_SIG.set(key, sig); }
      psig=sig;
      return sig;
    });
  }
  let par=SKIN_ROOT, own=false;   // own: from the turned node down, this batch's alone (not kept)
  for(let j=0;j<nodes.length;j++){
    const sig=anim._sigs[j];
    if(turn && !own && isTurnNode(nodes[j], turn)) own=true;
    if(!own){ const c=SKIN_NODES.get(sig); if(c && c.t===secs){ par=c; continue; } }
    const L=nodes[j];
    const a=animNodeAt(L,secs);
    let r;
    const tn=own? isTurnNode(L, turn) : null;
    if(tn) r=turnedNode(par, L, a, tn);
    else{
      const pre=mulTS(par.m,par.s,L.pre,L.preS==null? 1 : +L.preS);
      r=mulTS(pre.m,pre.s,a.m,a.s);
    }
    r.t=secs;
    if(!own) SKIN_NODES.set(sig, r);
    par=r;
  }
  return par;
}
const SKIN_ROOT={m:[1,0,0,0,1,0,0,0,1,0,0,0], s:1};
const SKIN_SIG=new Map();     // a node's path from the root (its links' contents) -> its number
const SKIN_NODES=new Map();   // that number -> the node's transform, at the moment `t` it is for
let SKIN_SIG_N=0;
/** A link's contents, enough to tell nodes apart: two links alike in all of this are posed alike. */
function skinLinkSig(L){
  const keys=k=>{
    if(!k || !k.length) return '-';
    const n=k.length, at=[0, n>>2, n>>1, (3*n)>>2, n-1];
    return n+':'+at.map(i=>JSON.stringify(k[i])).join(';');
  };
  return [JSON.stringify(L.pre), L.preS, JSON.stringify(L.local), L.localS, L.flags, L.freq, L.phase, L.start, L.stop,
          keys(L.rot), L.xyz? L.xyz.map(keys).join('/') : '-', L.xyzOrder, keys(L.trans), keys(L.scale)].join('|');
}
/** A skin's bones' chains as one tree, once: each node after its parent, and the node each bone hangs from. */
function skinTree(skin){
  if(skin._tree) return skin._tree;
  if(SKIN_SIG.size>200000){ SKIN_SIG.clear(); SKIN_NODES.clear(); }
  const nodes=[], index=new Map(), boneNode=[], paths=[];
  for(const b of skin.bones){
    let parent=-1, psig=0;
    const path=[];
    paths.push(path);
    for(const L of (b.chain||[])){
      const key=psig+'/'+skinLinkSig(L);
      let sig=SKIN_SIG.get(key);
      if(sig==null){ sig=++SKIN_SIG_N; SKIN_SIG.set(key, sig); }
      let ni=index.get(sig);
      if(ni==null){ ni=nodes.length; nodes.push({L, parent, sig}); index.set(sig, ni); }
      parent=ni; psig=sig;
      path.push(ni);
    }
    boneNode.push(parent);
  }
  return skin._tree={nodes, boneNode, paths, out:new Array(nodes.length)};
}
/** Wraithguard: a bone's chain and still tail at `secs` (its matrix before the skin-to-bone
 *  transform), blended from `from`: the chain's own nodes when the old animation moved the
 *  same nodes (an array, one a node), else the bone's whole transform (`{full}`). */
function boneFullTS(b, secs, from, f){
  const full=from && from.full;
  const c=animChainTS(b.chain, secs, full? null : from, f);
  const p=mulTS(c.m,c.s,b.post,b.postS==null? 1 : +b.postS);
  return full? blendTS(full, p, f) : p;
}
/** Wraithguard: whether two chains are the same nodes - each link's still transform before it
 *  (the path from the node before) alike. An animation's chain holds only the nodes it moves,
 *  so an idle's and a walk's can be as long and still be other nodes. */
function sameChain(a, b){
  a=a||[]; b=b||[];
  if(a.length!==b.length) return false;
  const near=(x,y)=>{ if(!x || !y || x.length!==y.length) return x===y; for(let i=0;i<x.length;i++) if(Math.abs(x[i]-y[i])>1e-4) return false; return true; };
  for(let i=0;i<a.length;i++){
    const p=a[i], q=b[i];
    if(!near(p.pre, q.pre)) return false;
    if(Math.abs((p.preS==null? 1 : +p.preS)-(q.preS==null? 1 : +q.preS))>1e-4) return false;
  }
  return true;
}

/** The skin's vertices under `mats`, into `outP` (and `outN` when the skin has
 *  normals). A vertex no bone claims stays where the file put it, as the engine's bind
 *  pose leaves it. */
function skinVerts(skin, mats, outP, outN){
  const P=skin.pos, N=skin.nrm, I=skin.idx, W=skin.w, nv=P.length/3;
  for(let v=0;v<nv;v++){
    const px=P[v*3], py=P[v*3+1], pz=P[v*3+2];
    let x=0,y=0,z=0, nx=0,ny=0,nz=0, ws=0;
    for(let k=0;k<4;k++){
      const b=I[v*4+k]; if(b===255) continue;
      const w=W[v*4+k]; if(!(w>0)) continue;
      const M=mats[b]; if(!M) continue;
      const m=M.m, s=M.s;
      x+=w*((m[0]*px+m[1]*py+m[2]*pz)*s+m[9]);
      y+=w*((m[3]*px+m[4]*py+m[5]*pz)*s+m[10]);
      z+=w*((m[6]*px+m[7]*py+m[8]*pz)*s+m[11]);
      if(N && outN){
        const qx=N[v*3], qy=N[v*3+1], qz=N[v*3+2];
        nx+=w*(m[0]*qx+m[1]*qy+m[2]*qz); ny+=w*(m[3]*qx+m[4]*qy+m[5]*qz); nz+=w*(m[6]*qx+m[7]*qy+m[8]*qz);
      }
      ws+=w;
    }
    if(ws>0){
      outP[v*3]=x/ws; outP[v*3+1]=y/ws; outP[v*3+2]=z/ws;
      if(N && outN){ const l=Math.hypot(nx,ny,nz)||1; outN[v*3]=nx/l; outN[v*3+1]=ny/l; outN[v*3+2]=nz/l; }
    } else {
      outP[v*3]=px; outP[v*3+1]=py; outP[v*3+2]=pz;
      if(N && outN){ outN[v*3]=N[v*3]; outN[v*3+1]=N[v*3+1]; outN[v*3+2]=N[v*3+2]; }
    }
  }
}

/** Wraithguard: a part's vertices where they stand at `secs`: its skin under its bones, or a rigid part under its moving
 *  node. The part's own array when nothing moves it. `turn`: a head's turn (`setBoneTurn`). */
function posedVerts(part, secs, turn){
  const t=secs*(part._animSpeed||1)+(part._animShift||0);
  if(part.skin){
    const out=new Float32Array(part.skin.pos.length);
    skinVerts(part.skin, skinBoneMats(part.skin, t, null, undefined, turn), out, null);
    return out;
  }
  if(!(part.anim && part.anim.nodes && part.anim.nodes.length)) return part.pos;
  const A=animMatrixAt(part.anim, t), S=part.pos, V=new Float32Array(S.length);
  for(let q=0;q<S.length;q+=3){
    const x=S[q], y=S[q+1], z=S[q+2];
    V[q]=A[0]*x+A[4]*y+A[8]*z+A[12]; V[q+1]=A[1]*x+A[5]*y+A[9]*z+A[13]; V[q+2]=A[2]*x+A[6]*y+A[10]*z+A[14];
  }
  return V;
}

/* ---- Morph-animated shapes (round 18au) ---------------------------------------------
   Robin: "The moths from Nocturnal Moths also animate in the game by flapping their
   wings. That motion is not in for the moths in the tool." A moth's wingbeat is a
   NiGeomMorpherController: the shape has a base pose and one or more targets, each a set
   of per-vertex offsets with a weight curve over the controller's clock, and the drawn
   vertex is the base plus every target's offsets times its weight now - OpenMW's
   `MorphGeometry`. The engine bakes the offsets into the part's space beside the
   positions; this is the sum, done on the CPU each frame like the skinning above, for the
   same reason: a few hundred vertices shared by every instance of the mesh. */

/** Every target's weight at wall-clock `secs`, by the controller's clock. */
function morphWeights(mo, secs){
  const t=ctrlTime(mo, secs);
  return mo.targets.map(tg=>{ const v=keyAt(tg.keys,t); return v? v[0] : 0; });
}

/** `outP` (already holding the base, or the skinned, positions) plus the weighted
 *  offsets. Normals are left as they are: a wing's turn is a few degrees and the game
 *  does not recompute them either. */
function morphVerts(mo, secs, outP){
  const ws=morphWeights(mo, secs);
  for(let i=0;i<mo.targets.length;i++){
    const w=ws[i]; if(!(Math.abs(w)>1e-6)) continue;
    const off=mo.targets[i].offsets, n=Math.min(off.length,outP.length);
    for(let k=0;k<n;k++) outP[k]+=w*off[k];
  }
}

/** The material's alpha at `secs` under its NiAlphaController, or `fallback`. */
function animAlphaAt(anim, secs, fallback){
  if(!anim || !anim.alpha || !anim.alpha.keys || !anim.alpha.keys.length) return fallback;
  const v=keyAt(anim.alpha.keys, ctrlTime(anim.alpha, secs));
  return v? Math.max(0,Math.min(1,v[0])) : fallback;
}

/** The engine's mesh payload (`GDN2`, see `preview::mesh_bytes`) into `rec`. */
/** An editor marker's mesh (EditorMarker.nif, tr_editormarker_npc.nif, marker_*.nif ...):
    drawn by the Construction Set, invisible in the game. */
function isMarkerMesh(path){
  const f=String(path||'').replace(/\\/g,'/').split('/').pop().toLowerCase();
  return /editormarker|^marker_|_marker\./.test(f);
}
function decodeMesh(ab,rec){
  const dv=new DataView(ab);
  if(dv.byteLength<33 || dv.getUint32(0,true)!==0x324e4447){   // "GDN2"
    rec.err=T('report.not_a_mesh');
    return rec;
  }
  let o=4;
  rec.colSource=COL_SOURCE[dv.getUint8(o)]||'none'; o+=1;
  rec.colRadius=dv.getFloat32(o,true); o+=4;
  const bb=[];
  for(let i=0;i<6;i++){ bb.push(dv.getFloat32(o,true)); o+=4; }
  rec.aabb = rec.colSource==='none' ? null
           : {x0:bb[0], y0:bb[1], z0:bb[2], x1:bb[3], y1:bb[4], z1:bb[5]};
  /* Round 17m: where a light hangs on this mesh. Morrowind looks for a node called
     AttachLight and puts the LIGH record's light there, falling back to the origin —
     it is what sets a street lamp's glow at the flame rather than at the foot of the
     post. 88 of the 131 light_*.nif in Morrowind.bsa carry one. */
  rec.attachLight=null;
  if(dv.getUint8(o)===1){ o+=1;
    rec.attachLight=[dv.getFloat32(o,true), dv.getFloat32(o+4,true), dv.getFloat32(o+8,true)]; o+=12; }
  else o+=1;
  const nParts=dv.getUint32(o,true); o+=4;
  const dec=new TextDecoder();
  const str=()=>{ const n=dv.getUint16(o,true); o+=2;
                  const v=dec.decode(new Uint8Array(ab,o,n)); o+=n; return v; };
  /* One UV animation as the payload carries it (round 17m): the controller's clock and
     four key curves - U offset, V offset, U tiling, V tiling. Shared (18dj) by the base
     map's and the other maps' tails. */
  const readUvAnim=()=>{
    const freq=dv.getFloat32(o,true), phase=dv.getFloat32(o+4,true),
          start=dv.getFloat32(o+8,true), stop=dv.getFloat32(o+12,true); o+=16;
    const curve=()=>{ const n=dv.getUint32(o,true); o+=4;
                      const a=new Float32Array(ab.slice(o,o+n*8)); o+=n*8; return a; };
    return {freq, phase, start, stop, u:curve(), v:curve(), us:curve(), vs:curve()};
  };
  for(let i=0;i<nParts;i++){
    const name=str(), tex=str();
    const alphaFlags=dv.getUint16(o,true); o+=2;
    const th=dv.getInt16(o,true); o+=2;
    const diffuse=[dv.getFloat32(o,true), dv.getFloat32(o+4,true), dv.getFloat32(o+8,true)]; o+=12;
    const matAlpha=dv.getFloat32(o,true); o+=4;
    const nv=dv.getUint32(o,true); o+=4;
    const nt=dv.getUint32(o,true); o+=4;
    // Copies rather than views: after the strings the offsets are only 2-byte
    // aligned, and a Float32Array view needs 4.
    const take=n=>{ const a=new Float32Array(ab.slice(o,o+n*4)); o+=n*4; return a; };
    const pos=take(nv*3), nrm=take(nv*3), uv=take(nv*2);
    const idx=new Uint16Array(ab.slice(o,o+nt*6)); o+=nt*6;
    /* Vertex colours, RGB bytes, when the shape has them — the game multiplies the
       texture by these, and a basket drawn without them is a basket without its
       shading. Null when it has none; the renderer draws that as white. Round 11. */
    let col=null;
    if(dv.getUint8(o)===1){ o+=1; col=new Uint8Array(ab.slice(o,o+nv*3)); o+=nv*3; }
    else o+=1;
    /* Round 17h: the detail map and its own UVs, when the shape's NiTexturingProperty
       names one. The base is multiplied by it and doubled, as the game's second
       texture stage does. */
    let detail=null, uv2=null;
    if(dv.getUint8(o)===1){ o+=1; detail=str(); uv2=take(nv*2); }
    else o+=1;
    /* Round 17p: the glow map, when the shape's NiTexturingProperty names one (slot 4).
       This is what makes a lamp's glass bright at midnight, and it is a texture rather
       than a lighting term: OpenMW adds it to the final colour outright, after the
       lighting and after the fog. Every glow map in Morrowind and OAAB reads UV set 0. */
    let glow=null, glowUV=0;
    if(dv.getUint8(o)===1){ o+=1; glow=str(); glowUV=dv.getUint8(o); o+=1; }
    else o+=1;
    /* Round 17m: the NiMaterialProperty's emissive colour — light the shape gives off
       rather than receives. Black on nearly everything; [1,1,1] is what makes a lit
       lantern's paper shade glow, and it is the whole difference between
       light_paper_lantern_01.nif and light_paper_lantern_off.nif. */
    const emissive=[dv.getFloat32(o,true), dv.getFloat32(o+4,true), dv.getFloat32(o+8,true)]; o+=12;
    /* And the NiUVController's animation, when the shape has one: a clock and four key
       curves — U offset, V offset, U tiling, V tiling. `uvAt` below turns a time into a
       texture matrix; the renderer applies it as uv*scale + offset, which is the order
       OpenMW's UVController builds it in. */
    let uvAnim=null;
    if(dv.getUint8(o)===1){ o+=1; uvAnim=readUvAnim(); }
    else o+=1;
    /* Round 17w: how the shape is drawn, in one byte. Bit 0: unlit — the
       NiVertexColorProperty's lighting mode 0, texture times vertex colour and no sun.
       Bits 1-2: what the vertex colours are for (0 ignored, 1 the emissive term, 2
       multiplied in — the default). Bits 3-4: the NiStencilProperty's draw mode; 3 is
       "both sides", and anything else is drawn with its back faces culled, as the game
       draws it. Robin's waterfalls had their sharp lines from being drawn from both
       sides: where a sheet folds over the lip, its back was drawn over its front. */
    const dflags=dv.getUint8(o); o+=1;
    const unlit=(dflags&1)===1, vcolMode=(dflags>>1)&3, drawMode=(dflags>>3)&3;
    /* Round 17x: Glow in the Dahrk's switch, bits 5-6 — 0 always drawn, 1 the window by
       day (OFF), 2 lit at night (ON), 3 an interior's sunlit window (INT-DAY). The
       renderer shows one branch at a time by the clock. */
    const dayNight=(dflags>>5)&3;
    /* Round 18dg: bit 7 - the shape's NiZBufferProperty says test only, no write. The
       blended foliage writes depth like the game's (sorted far to near); the kwama eggs,
       the magic targets and the mods' pools are drawn over without writing. */
    const zwrite=((dflags>>7)&1)===0;
    rec.parts.push({name, pos, nrm, uv, uv2, idx, col, tex:tex||null, detail:detail||null,
                    alphaThreshold: th<0? null : th, alphaFlags,
                    glow:glow||null, glowUV,
                    twoSided:drawMode===3, drawMode, unlit, vcolMode, dayNight, zwrite,
                    matAlpha, diffuse, ambient:null, emissive, uvAnim,
                    colA:null, decal:null, uvDecal:null, uvGlow:null, clamp:0, uvAnim2:null, flip:null, billboard:null,
                    sortMode:0, sortGroup:null, sortOrder:0,   // Gardenfell 0034
                    env:null, envClamp:0, bump:null, bumpLuma:null, bumpMat:null});
  }
  /* Round 17w: the mesh's particle systems — a waterfall's mist, a candle's flame, a
     torch's smoke — as the JSON the reader writes, after the parts. Empty on nearly
     every mesh. The page runs them (28_particles.js). */
  rec.particles=null;
  if(o+4<=dv.byteLength){
    const pn=dv.getUint32(o,true); o+=4;
    if(pn>0 && o+pn<=dv.byteLength){
      try{ const arr=JSON.parse(dec.decode(new Uint8Array(ab,o,pn)));
           if(Array.isArray(arr) && arr.length) rec.particles=arr; }catch(_){ }
      o+=pn;
    }
  }
  /* Round 17y: and what moves — the animated nodes above a shape and its material's
     fade, by part index, after the particles. Attached to the part it names
     (`part.anim`); `animMatrixAt` and `animAlphaAt` above run it. */
  rec.animated=false;
  if(o+4<=dv.byteLength){
    const an=dv.getUint32(o,true); o+=4;
    if(an>0 && o+an<=dv.byteLength){
      try{ const arr=JSON.parse(dec.decode(new Uint8Array(ab,o,an)));
           if(Array.isArray(arr)) for(const a of arr){
             const p=rec.parts[a.part|0];
             if(p && ((a.nodes&&a.nodes.length) || a.alpha || (a.vis&&a.vis.length))){
               p.anim={nodes:a.nodes||[], alpha:a.alpha||null, vis:a.vis||[]}; rec.animated=true; }
           } }catch(_){ }
      o+=an;
    }
  }
  /* Round 17y: the light under AttachLight, when the file put one there - Glow in the
     Dahrk's windows do, for the light they throw into a room by day: a colour and a radius
     (the mod keeps the radius as the light node's scale). */
  rec.attachLightDef=null;
  if(o+1<=dv.byteLength && dv.getUint8(o)===1 && o+17<=dv.byteLength){
    rec.attachLightDef={colour:[dv.getFloat32(o+1,true), dv.getFloat32(o+5,true), dv.getFloat32(o+9,true)],
                        radius:dv.getFloat32(o+13,true)};
    o+=17;
  } else if(o+1<=dv.byteLength) o+=1;
  /* Round 17y: the dark maps - NiTexturingProperty's slot 1, a second stage multiplied
     over the base with no doubling - by part, with the UVs they read. Glow in the Dahrk's
     lit windows keep their colour here: a grey gradient base, the warm (or Hlaalu green)
     in the dark map, the pane's pattern in the detail. Robin: "ex_nord_win_02 which is
     supposed to be a warm glow, but they are quite bright or a white looking light." */
  if(o+4<=dv.byteLength){
    const nd=dv.getUint32(o,true); o+=4;
    for(let i=0;i<nd && o+6<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const tex=str();
      const p=rec.parts[pi];
      const nv=p? p.pos.length/3 : 0;
      if(!p || o+nv*8>dv.byteLength) break;
      p.dark=tex||null; p.uvDark=new Float32Array(ab.slice(o,o+nv*8)); o+=nv*8;
    }
  }
  /* Round 18ag: the skinned shapes under an animated skeleton - the silt strider's
     feelers - by part: the bones (each a chain of moving nodes, a still tail and the
     skin-to-bone transform), then the skin-space vertices, normals, four bone slots and
     four weights a vertex. `skinBoneMats`/`skinVerts` above move them; the renderer
     writes the result over the part's buffers each frame. Nought on nearly every mesh. */
  if(o+4<=dv.byteLength){
    const ns=dv.getUint32(o,true); o+=4;
    for(let i=0;i<ns && o+8<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const jl=dv.getUint32(o,true); o+=4;
      let bones=null;
      try{ bones=JSON.parse(dec.decode(new Uint8Array(ab,o,jl))); }catch(_){ }
      o+=jl;
      if(o+4>dv.byteLength) break;
      const nv=dv.getUint32(o,true); o+=4;
      const take=n=>{ const a=new Float32Array(ab.slice(o,o+n*4)); o+=n*4; return a; };
      const pos=take(nv*3);
      const hasN=dv.getUint8(o)===1; o+=1;
      const nrm=hasN? take(nv*3) : null;
      const idx=new Uint8Array(ab.slice(o,o+nv*4)); o+=nv*4;
      const w=take(nv*4);
      const p=rec.parts[pi];
      if(p && Array.isArray(bones) && bones.length && pos.length===p.pos.length){
        p.skin={bones,pos,nrm,idx,w}; rec.animated=true;
      }
    }
  }
  /* Round 18au: the morph-animated shapes - the moths' wingbeat - by part: the
     controller's flags and clock, then per target its weight keys and its offsets, three
     floats a vertex in the part's own space. `morphVerts` below adds the weighted
     offsets; the renderer writes the result over the part's buffers each frame, the way
     it does a skinned part's. Nought on nearly every mesh. */
  if(o+4<=dv.byteLength){
    const nm=dv.getUint32(o,true); o+=4;
    for(let i=0;i<nm && o+30<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const flags=dv.getUint16(o,true); o+=2;
      const freq=dv.getFloat32(o,true), phase=dv.getFloat32(o+4,true), start=dv.getFloat32(o+8,true), stop=dv.getFloat32(o+12,true); o+=16;
      const nt=dv.getUint32(o,true); o+=4;
      const nv=dv.getUint32(o,true); o+=4;
      const targets=[];
      for(let t=0;t<nt && o+4<=dv.byteLength;t++){
        const nk=dv.getUint32(o,true); o+=4;
        const keys=[];
        for(let k=0;k<nk && o+8<=dv.byteLength;k++){ keys.push([dv.getFloat32(o,true), dv.getFloat32(o+4,true)]); o+=8; }
        if(o+nv*12>dv.byteLength) break;
        const offsets=new Float32Array(ab.slice(o,o+nv*12)); o+=nv*12;
        targets.push({keys, offsets});
      }
      const p=rec.parts[pi];
      if(p && targets.length && nv*3===p.pos.length){
        p.morph={flags, freq, phase, start, stop, targets}; rec.animated=true;
      }
    }
  }
  /* Round 18de: the material's ambient colour, by part, for the parts whose ambient is
     not their diffuse - about one static shape in twelve (the ships, the piers, the
     Daedric walls at 0.1 under a white diffuse). The renderer scales the scene's ambient
     by it and the sun and the lamps by the diffuse, as the fixed pipeline does; a part
     not listed here has `ambient` null and the renderer takes its diffuse for both. */
  if(o+4<=dv.byteLength){
    const na=dv.getUint32(o,true); o+=4;
    for(let i=0;i<na && o+16<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const amb=[dv.getFloat32(o,true), dv.getFloat32(o+4,true), dv.getFloat32(o+8,true)]; o+=12;
      const p=rec.parts[pi];
      if(p) p.ambient=amb;
    }
  }
  /* Round 18df, the audit's cheap round. Three more tails, each a count and then per
     entry a part index, and each nought on nearly every mesh:
     - the vertex alpha, one byte a vertex, for the parts with a vertex below 255 (none
       in vanilla; OAAB's root pillars fade both ends through it) - `colA`;
     - the decal map (NiTexturingProperty slot 6) and its UVs, laid out like the dark
       maps - `decal`, `uvDecal`;
     - the base map's clamp: bit 0 clamps S, bit 1 clamps T - `clamp`. 447 vanilla
       static shapes; the rest wrap, as every texture did. */
  if(o+4<=dv.byteLength){
    const nva=dv.getUint32(o,true); o+=4;
    for(let i=0;i<nva && o+8<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const nv=dv.getUint32(o,true); o+=4;
      if(o+nv>dv.byteLength) break;
      const p=rec.parts[pi];
      if(p && p.col && nv*3===p.col.length) p.colA=new Uint8Array(ab.slice(o,o+nv));
      o+=nv;
    }
  }
  if(o+4<=dv.byteLength){
    const ndc=dv.getUint32(o,true); o+=4;
    for(let i=0;i<ndc && o+6<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const tex=str();
      const p=rec.parts[pi];
      const nv=p? p.pos.length/3 : 0;
      if(!p || o+nv*8>dv.byteLength) break;
      p.decal=tex||null; p.uvDecal=new Float32Array(ab.slice(o,o+nv*8)); o+=nv*8;
    }
  }
  if(o+4<=dv.byteLength){
    const ncl=dv.getUint32(o,true); o+=4;
    for(let i=0;i<ncl && o+5<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const bits=dv.getUint8(o); o+=1;
      const p=rec.parts[pi];
      if(p) p.clamp=bits&3;
    }
  }
  /* Round 18dj: the UV animations of the other maps - a count, then per entry a part
     index, one byte of the maps the controller moves (1 the dark map, 2 the detail, 4
     the glow, 8 the decal) and the controller laid out as the base map's. A
     NiUVController names the UV set it moves, and each map takes the controller of the
     set it reads: the Ghostgate dome's ghostfence pattern (its dark map) scrolls while
     the alpha of its base map holds its own, slower course; OAAB's lava scrolls its
     decal; Tamriel Rebuilt's bulb mushrooms their glow map. Nought on every vanilla
     shape. `uvAnim2` carries the first such controller with its maps in `maps`; the
     renderer has one transform for the other maps, and no shape surveyed has two. */
  if(o+4<=dv.byteLength){
    const nua=dv.getUint32(o,true); o+=4;
    for(let i=0;i<nua && o+21<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const maps=dv.getUint8(o); o+=1;
      const a=readUvAnim(); a.maps=maps;
      const p=rec.parts[pi];
      if(p && !p.uvAnim2) p.uvAnim2=a;
    }
  }
  /* Round 18dl: the environment maps - a count, then per entry a part index, the
     texture's name, one byte of the NiTextureEffect's clamp mode (0 clamp both, 1 clamp S,
     2 clamp T, 3 wrap - kept here as the bits `_wrapTex0` takes) and one byte saying a
     bump map follows: its name, the luma scale and offset, and the four floats of its
     matrix. The Telvanni crystals and portals in vanilla; every shape of Telvanni Bump
     Maps. `env`, `envClamp`, `bump`, `bumpLuma`, `bumpMat`. */
  if(o+4<=dv.byteLength){
    const nen=dv.getUint32(o,true); o+=4;
    for(let i=0;i<nen && o+8<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const tex=str();
      const mode=dv.getUint8(o); o+=1;
      const hasBump=dv.getUint8(o); o+=1;
      const p=rec.parts[pi];
      if(p){ p.env=tex||null; p.envClamp= mode===0? 3 : mode===1? 1 : mode===2? 2 : 0; }
      if(hasBump===1){
        const bt=str();
        if(o+24>dv.byteLength) break;
        const ls=dv.getFloat32(o,true), lo=dv.getFloat32(o+4,true); o+=8;
        const m=[dv.getFloat32(o,true),dv.getFloat32(o+4,true),dv.getFloat32(o+8,true),dv.getFloat32(o+12,true)]; o+=16;
        if(p){ p.bump=bt||null; p.bumpLuma=[ls,lo]; p.bumpMat=m; }
      }
    }
  }
  // Wraithguard: the gloss maps (slot 3) - a count, then per entry a part index and a name.
  if(o+4<=dv.byteLength){
    const ng=dv.getUint32(o,true); o+=4;
    for(let i=0;i<ng && o+6<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const tex=str();
      const p=rec.parts[pi];
      if(p) p.gloss=tex||null;
    }
  }
  /* Round 18ev: the glow maps that read a UV set of their own - a count, then per entry a
     part index and its UVs. The map's *name* has come up with the part since 17p; what was
     missing was the set it reads, and 17p's note said so in as many words - "every glow map
     in Morrowind and in OAAB names 0 [...] a shape asking for another set is drawn with set
     0 rather than dropped, and the count is what would say the assumption had broken".
     Tamriel Data's bulb mushrooms are the shape that broke it: two UV sets, the glow on the
     second, and drawn with the first its mask was tiled across the whole cap and then
     scrolled by its own animation. Nothing in vanilla and nothing in OAAB sends this, so a
     glow on set 0 is the empty case and is drawn exactly as it was. */
  if(o+4<=dv.byteLength){
    const ngu=dv.getUint32(o,true); o+=4;
    for(let i=0;i<ngu && o+4<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const p=rec.parts[pi];
      const nv=p? p.pos.length/3 : 0;
      if(!p || o+nv*8>dv.byteLength) break;
      p.uvGlow=new Float32Array(ab.slice(o,o+nv*8)); o+=nv*8;
    }
  }
  /* Round 18ey: the flipbooks. Robin: "These meshes: TR\\x\\TR_water_Circle2048_DG.NIF,
     CAP\\nb_ex_vivec_p_water_01.nif (there are several of this type), have animated
     textures in the game, but not in the tool." A NiFlipController swaps one map's texture
     for the next every `delta` seconds; Tamriel Rebuilt's circle has thirty-two frames of
     water at 0.065 s. The base slot names the first frame, which is what was drawn, for
     ever. Nothing in vanilla's statics sends this, so the empty case costs a count. */
  if(o+4<=dv.byteLength){
    const nf=dv.getUint32(o,true); o+=4;
    for(let i=0;i<nf && o+40<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const slot=dv.getUint32(o,true); o+=4;
      const f={slot, texStart:dv.getFloat32(o,true), delta:dv.getFloat32(o+4,true),
               freq:dv.getFloat32(o+8,true), phase:dv.getFloat32(o+12,true),
               start:dv.getFloat32(o+16,true), stop:dv.getFloat32(o+20,true), frames:[]};
      o+=24;
      const n=dv.getUint32(o,true); o+=4;
      let bad=false;
      for(let k=0;k<n;k++){
        if(o+2>dv.byteLength){ bad=true; break; }
        f.frames.push(str());
      }
      if(bad) break;
      const p=rec.parts[pi];
      if(p && f.frames.length>1 && f.delta>0) p.flip=f;
    }
  }
  /* Round 18ez: the billboards - a shape under a NiBillboardNode, kept in the node's own
     frame, with the node's origin in mesh space and the mode (0 always face the camera,
     1 turn about the up axis only, 2 rigid, 3 face the centre). The shader turns it per
     instance; see `VS_STATIC_M`. Robin: "Fix the billboards to turn towards the eye." */
  if(o+4<=dv.byteLength){
    const nb=dv.getUint32(o,true); o+=4;
    for(let i=0;i<nb && o+21<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const mode=dv.getUint8(o); o+=1;
      const origin=[dv.getFloat32(o,true), dv.getFloat32(o+4,true), dv.getFloat32(o+8,true)]; o+=12;
      const scale=dv.getFloat32(o,true); o+=4;
      const p=rec.parts[pi];
      if(p) p.billboard={mode, origin, scale};
    }
  }
  /* Gardenfell 0034: the sort groups - the shapes under a NiSortAdjustNode set to off (1) or
     subsort (2). Per entry the part, the mode, the node's index and the shape's depth-first
     order (and, Gardenfell 0040, each blended NoSorter shape with mode 0: its order only); absent
     from an older payload (no bytes left), which then has none. The shapes of
     one node share one `sortGroup` object ({mode, members, mid}) so the renderer can tell
     them from another mesh's node of the same index; `mid` is the middle of the members'
     box, the group's centre for the sort. See `Renderer._sortClear`. */
  if(o+4<=dv.byteLength){
    const ns=dv.getUint32(o,true); o+=4;
    const groups=new Map();
    for(let i=0;i<ns && o+13<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true), mode=dv.getUint8(o+4), node=dv.getUint32(o+5,true), order=dv.getUint32(o+9,true); o+=13;
      const p=rec.parts[pi];
      // Gardenfell 0040: a blended NoSorter shape comes with mode 0, for its tree order alone (cs-ghidra/archive/r37.md 4).
      if(p && mode===0){ p.sortOrder=order; continue; }
      if(!p || (mode!==1 && mode!==2)) continue;
      let g=groups.get(node);
      if(!g){ g={mode, members:[], mid:[0,0,0]}; groups.set(node,g); }
      p.sortMode=mode; p.sortOrder=order; p.sortGroup=g; g.members.push(p);
    }
    for(const g of groups.values()){
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
      for(const p of g.members){
        const v=p.pos;
        for(let k=0;k+2<v.length;k+=3){
          if(v[k]<x0)x0=v[k]; if(v[k]>x1)x1=v[k]; if(v[k+1]<y0)y0=v[k+1]; if(v[k+1]>y1)y1=v[k+1];
          if(v[k+2]<z0)z0=v[k+2]; if(v[k+2]>z1)z1=v[k+2];
        }
      }
      if(x0<=x1) g.mid=[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2];
    }
  }
  /* Play 2026-12-26: the face windows of the morphs - per entry the part and four floats, the head mesh's Blink Start, Blink
     Stop, Talk Start and Talk Stop text keys (NaN for one it lacks): `WgBlink` blinks and talks inside them. */
  if(o+4<=dv.byteLength){
    const nf=dv.getUint32(o,true); o+=4;
    for(let i=0;i<nf && o+20<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true), k=[0,1,2,3].map(j=>dv.getFloat32(o+4+j*4,true)); o+=20;
      const p=rec.parts[pi]; if(p && p.morph) p.morph.face=k;
    }
  }
  /* Play 2026-12-26: the item each part of a figure is worn for (`npc::assemble`): the inventory figure's click. */
  if(o+4<=dv.byteLength){
    const ni=dv.getUint32(o,true); o+=4;
    for(let i=0;i<ni && o+6<=dv.byteLength;i++){
      const pi=dv.getUint32(o,true); o+=4;
      const id=str(), p=rec.parts[pi]; if(p && id) p.item=id;
    }
  }
  rec.tris=rec.parts.reduce((a,p)=>a+p.idx.length/3,0);
  /* The bounds of what is *drawn*, which is not `rec.aabb` above — that one is the
     collision shape's, and for a mesh with no collision at all it is null.
     Right-clicking used to be answered from the collision box, so the pointer picked
     things it was nowhere near (a tree's collision cylinder is far wider than its
     trunk) and could not pick things that had no collision at all, however plainly
     they were on screen. Picking is a question about what you can see. */
  if(rec.parts.length){
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
    for(const p of rec.parts){
      const v=p.pos;
      /* An animated shape's vertices are baked under its moving node (round 17y); for
         the box they are put everywhere the node takes them - sampled across its cycle,
         so a sheet that rises a thousand units is not culled once it has risen. */
      const moving=!!(p.anim && p.anim.nodes && p.anim.nodes.length);
      const span=moving? Math.max(...p.anim.nodes.map(L=>(+L.stop||0)-(+L.start||0)), 0) : 0;
      const samples=moving? (span>0? 12 : 1) : 1;
      for(let k=0;k<samples;k++){
        const A=moving? animMatrixAt(p.anim, samples>1? (k/samples)*span : 0) : null;
        /* Round 18ez: a billboard's vertices sit about its node's origin and turn every
           which way, so the box is the sphere they can reach, about that origin. */
        const bb=p.billboard;
        if(bb){
          const {o,r}=billboardReach(p);
          const [ox,oy,oz]=o;
          if(ox-r<x0)x0=ox-r; if(ox+r>x1)x1=ox+r;
          if(oy-r<y0)y0=oy-r; if(oy+r>y1)y1=oy+r;
          if(oz-r<z0)z0=oz-r; if(oz+r>z1)z1=oz+r;
          continue;
        }
        for(let i=0;i<v.length;i+=3){
          let x=v[i], y=v[i+1], z=v[i+2];
          if(A){ const ax=A[0]*x+A[4]*y+A[8]*z+A[12], ay=A[1]*x+A[5]*y+A[9]*z+A[13], az=A[2]*x+A[6]*y+A[10]*z+A[14]; x=ax; y=ay; z=az; }
          if(x<x0)x0=x; if(x>x1)x1=x;
          if(y<y0)y0=y; if(y>y1)y1=y;
          if(z<z0)z0=z; if(z>z1)z1=z;
        }
      }
    }
    if(x1>=x0) rec.visAabb={x0,y0,z0,x1,y1,z1};
  }
  /* Only a mesh with nothing at all to show. A particle emitter (chimney smoke, mist) has no
     triangles of its own and draws its particles, and an editor marker is invisible in the game
     by design (Static 2026-11-24: "the mist and smoke are particle emitters, the other 3 are
     editor markers"): neither is a placeholder. */
  if(!rec.parts.length && !(rec.particles && rec.particles.length) && !isMarkerMesh(rec.path))
    App.loadLog.push({k:'w', t:T('report.no_geometry',{path:rec.path})});
  return rec;
}

/** Every texture this mesh names, asked for at once rather than one after another. A
    tree with eight parts used to be eight round trips end to end. After a bundle
    (`loadMeshes`) these are cache hits. */
/** The install's OpenMW-style sibling maps (`_n`, `_nh`, `_spec`) by name without
    extension, for finding a diffuse's normal and specular maps; built once per texture
    list. Null when the list is not there yet. */
function normalMapIndex(){
  const list=Assets.textures;
  if(!Array.isArray(list) || !list.length) return null;
  if(normalMapIndex._of===list) return normalMapIndex._map;
  const m=new Map();
  // Wraithguard: the suffixes the setup's OpenMW looks for (settings.cfg's map patterns).
  const suf=normalMapSuffixes();
  for(const t of list){
    // Keyed and answered without the textures/ folder, the way a NIF names its maps.
    const k=VFS.norm(String(t)).toLowerCase().replace(/^textures\//,'');
    const base=k.replace(/\.[a-z0-9]+$/,'');
    if([suf.n, suf.nh, suf.spec].some(x=>x && base.endsWith(x))) m.set(base, k);
  }
  normalMapIndex._of=list; normalMapIndex._map=m;
  return m;
}
/** The normal, normal-and-height and specular suffixes: settings.cfg's patterns when the
    setup's OpenMW names them, else OpenMW's defaults (`_n`, `_nh`, `_spec`). */
function normalMapSuffixes(){
  const m=(typeof Sky==='object' && Sky.data && Sky.data.renderer && Sky.data.renderer.maps) || {};
  const s=v=>String(v||'').trim().toLowerCase();
  return {n:s(m.normalPattern)||'_n', nh:s(m.normalHeightPattern)||'_nh', spec:s(m.specularPattern)||'_spec'};
}
/** Wraithguard: a land texture's own maps - `{nrm, dspec}`, either null - by the setup's
    suffixes (settings.cfg's terrain patterns; `_diffusespec` by default), and only as far
    as its OpenMW uses them (`auto use terrain normal / specular maps`; on when unsaid). */
function landMaps(file){
  const idx=normalMapIndexAll();
  if(!idx) return null;
  const m=(typeof Sky==='object' && Sky.data && Sky.data.renderer && Sky.data.renderer.maps) || {};
  const said=!!(m.found && m.setObjNormal);
  const wantN = said? !!m.terrainNormal : true, wantS = said? !!m.terrainSpecular : true;
  const suf=normalMapSuffixes();
  const ds=String(m.terrainSpecularPattern||'_diffusespec').trim().toLowerCase();
  const base=VFS.norm(file).toLowerCase().replace(/^textures\//,'').replace(/\.[a-z0-9]+$/,'');
  return {nrm: wantN? (idx.get(base+suf.nh)||idx.get(base+suf.n)||null) : null,
          dspec: wantS? (idx.get(base+ds)||null) : null};
}
/** Every texture by name without extension (and without textures/), for landMaps. */
function normalMapIndexAll(){
  const list=Assets.textures;
  if(!Array.isArray(list) || !list.length) return null;
  if(normalMapIndexAll._of===list) return normalMapIndexAll._map;
  const m=new Map();
  for(const t of list){
    const k=VFS.norm(String(t)).toLowerCase().replace(/^textures\//,'');
    m.set(k.replace(/\.[a-z0-9]+$/,''), k);
  }
  normalMapIndexAll._of=list; normalMapIndexAll._map=m;
  return m;
}
async function attachMeshTextures(rec){
  const withTex=rec.parts.filter(p=>p.tex);
  await inFlight(withTex, 8, async p=>{
    p.glTex=await loadTexture(p.tex);
    // Carried onto the part: the batch is built from the part, and by then the texture
    // has arrived (round 17n).
    p.texAlpha=(p.glTex && p.glTex.alpha) || 'opaque';
  });
  // The detail map beside it (round 17h), the same way.
  /* Wraithguard: the OpenMW-style normal map beside the diffuse - `<name>_nh` or
     `<name>_n`, any extension the install has - when the install ships one. Read while
     `App.loadNormalMaps` is on (the mesh viewer); a cell does without, as it always has. */
  const texSet=App.loadNormalMaps? normalMapIndex() : null;
  if(texSet){
    for(const p of withTex){
      const base=VFS.norm(p.tex).toLowerCase().replace(/^textures\//,'').replace(/\.[a-z0-9]+$/,'');
      const suf=normalMapSuffixes();
      p.nrmName=texSet.get(base+suf.nh)||texSet.get(base+suf.n)||null;
      p.nrmHeight=!!(p.nrmName && texSet.get(base+suf.nh)===p.nrmName);
      p.specName=texSet.get(base+suf.spec)||null;
    }
    await inFlight(withTex.filter(p=>p.nrmName), 8, async p=>{ p.glNrm=await loadTexture(p.nrmName); });
    await inFlight(withTex.filter(p=>p.specName), 8, async p=>{ p.glSpec=await loadTexture(p.specName); });
  }
  const withDetail=rec.parts.filter(p=>p.detail);
  await inFlight(withDetail, 8, async p=>{ p.glDetail=await loadTexture(p.detail); });
  // And the glow map (round 17p) — a lamp's glass, a lit sign.
  const withGlow=rec.parts.filter(p=>p.glow);
  await inFlight(withGlow, 8, async p=>{ p.glGlow=await loadTexture(p.glow); });
  // Round 17y: and the dark map — the colour of a Glow in the Dahrk window's light.
  const withDark=rec.parts.filter(p=>p.dark);
  await inFlight(withDark, 8, async p=>{ p.glDark=await loadTexture(p.dark); });
  // Round 18df: and the decal - a poster on a wall, a sign on its post.
  const withDecal=rec.parts.filter(p=>p.decal);
  await inFlight(withDecal, 8, async p=>{ p.glDecal=await loadTexture(p.decal); });
  /* Round 18ey: and every frame of a flipbook. Asked for together with the rest rather
     than on the frame it is first shown, because a flipbook runs at fifteen frames a
     second and a texture that arrives late is a hole in the water. Tamriel Rebuilt's
     circle is thirty-two 256-pixel frames, which is one tile's worth of memory and the
     same eight-at-a-time queue as everything else. The first frame is already loaded as
     the base map, so it is a cache hit. */
  const withFlip=rec.parts.filter(p=>p.flip && p.flip.frames.length>1);
  for(const p of withFlip){
    p.glFlip=new Array(p.flip.frames.length).fill(null);
    await inFlight(p.flip.frames.map((f,i)=>({f,i})), 8, async e=>{ p.glFlip[e.i]=await loadTexture(e.f); });
    /* A frame that would not load leaves the flipbook where it was: a gap that showed the
       white placeholder every third of a second would read as a fault rather than as a
       missing file, and the still first frame is what the tool drew before this round. */
    if(p.glFlip.some(t=>!t || !t.gl)) { p.glFlip=null; p.flip=null; }
  }
  // Round 18dl: and the environment map, and the bump map that perturbs it.
  // The gloss map only matters where the mesh viewer draws (its studio views).
  if(App.loadNormalMaps){
    const withGloss=rec.parts.filter(p=>p.gloss);
    await inFlight(withGloss, 8, async p=>{ p.glGloss=await loadTexture(p.gloss); });
  }
  const withEnv=rec.parts.filter(p=>p.env);
  await inFlight(withEnv, 8, async p=>{ p.glEnv=await loadTexture(p.env); });
  const withBump=rec.parts.filter(p=>p.env && p.bump);
  await inFlight(withBump, 8, async p=>{ p.glBump=await loadTexture(p.bump); });
  // Round 17w: and the particle systems' sheets — mist, flame, smoke.
  const systems=(rec.particles||[]).filter(s=>s.tex);
  await inFlight(systems, 8, async s=>{ s.glTex=await loadTexture(s.tex); });
  // Round 18hn: and a system's glow map, when it has one (OAAB's crystal flakes carry
  // their own sheet in the glow slot, which is what makes them glow in a dark cave).
  const systemsGlow=(rec.particles||[]).filter(s=>s.glow);
  await inFlight(systemsGlow, 8, async s=>{ s.glGlow=await loadTexture(s.glow); });
  for(const p of withTex){
    if(!rec.thumb && p.glTex && p.glTex.thumb){ rec.thumb=p.glTex.thumb; break; }
  }
}

/* Round 16b: many meshes, and the textures they name, in one round trip each way.
   A nine-cell load asked the engine for 190 meshes and then 220 textures, a trip per
   file; the engine's own work behind them is a few milliseconds (bench: 220 textures
   decode in 9 ms, 190 meshes parse in 15 ms), the trips through the shell were the
   time. `assets_bundle` takes a batch of mesh paths and the texture keys the page
   already holds, and answers with every mesh and every texture it did not have.
   Everything lands in the same caches `loadMesh` and `loadTexture` fill, so nothing
   else changes. Returns the records in the order asked. `onProgress(done,total)` is
   for the busy bar. */
const BUNDLE=8;
/* Round 18cr: where the objects phase's time goes, for the report's Loading line. Reset
   by the cell preview at the head of its objects phase; the sums are read at its end.
   `engine` is what the engine clocked inside each bundle (its own threads); `wait` is the
   page's wait for the answer, summed over bundles in flight at once, so it overstates
   wall time on purpose - it is the transport plus the engine, as the page felt it. The
   texture and mesh sums are main-thread time and so are real. */
const LoadProf={engine:0, engineKnown:false, wait:0, bundles:0, tex:0, texN:0, texBytes:0, mesh:0, meshN:0, build:0, groupsMs:null,
  slow:null, pending:new Map(), decoding:new Map(), nextId:0,
  /* Wraithguard (slow cell loads, 2026-10): every bundle of the objects phase as it
     landed - its meshes, and each texture's format, its own size and the size it came
     as, the bytes read for it and which cut applied (`texture_payload`) - for the
     Report's bundle lines. `list` is this phase's; `take` hands it over with the sums. */
  list:[],
  reset(){ this.engine=0; this.engineKnown=false; this.wait=0; this.bundles=0; this.tex=0; this.texN=0; this.texBytes=0; this.mesh=0; this.meshN=0; this.build=0; this.groupsMs=null; this.slow=null; this.pending.clear(); this.decoding.clear(); this.list=[]; },
  /** One line on where the time has gone so far, for the busy card while it loads. */
  live(full=false){
    const s=v=>(v/1000).toFixed(1)+' s', mb=v=>(v/1048576).toFixed(0)+' MB';
    let t='engine '+s(this.engine)+' · wait '+s(this.wait)+'\ntextures '+this.texN+' ('+mb(this.texBytes)+', decode '+s(this.tex)+') · mesh decode '+s(this.mesh);
    if(this.slow){
      const names=this.slow.meshes.slice(0,full? undefined : 3).map(m=>full? m : m.split('/').pop()).join(', ');
      t+='\nslowest bundle '+s(this.slow.ms)+' (engine '+s(this.slow.engine||0)+', '+mb(this.slow.bytes)+', '+this.slow.tex+' tex): '+names+(!full && this.slow.meshes.length>3? '…' : '');
    }
    const now=performance.now();
    for(const [id,b] of [...this.pending].slice(0,full? undefined : 3)){
      t+='\nbundle #'+id+' '+b.stage+' '+s(now-b.started)+': '+(full? '\n  '+b.meshes.join('\n  ') : b.meshes.slice(0,3).map(m=>m.split('/').pop()).join(', ')+(b.meshes.length>3? '…' : ''));
    }
    if(!full && this.pending.size>3) t+='\n'+(this.pending.size-3)+' more bundles pending';
    for(const [,d] of [...this.decoding].slice(0,full? undefined : 3)) t+='\ndecoding '+d.path+' '+s(now-d.started);
    if(!full && this.decoding.size>3) t+='\n'+(this.decoding.size-3)+' more textures decoding';
    return t;
  },
  take(){ const list=this.list; this.list=[];   // later bundles (distant objects) are not this load's objects
          return {engine:this.engine, engineKnown:this.engineKnown, wait:this.wait, bundles:this.bundles, tex:this.tex, texN:this.texN, texBytes:this.texBytes, mesh:this.mesh, meshN:this.meshN, build:this.build, groupsMs:this.groupsMs, list}; }};
async function loadMeshes(relPaths,onProgress){
  const world=worldToken(), textureEpoch=_textureEpoch, meshEpoch=_meshEpoch;
  const out=new Array(relPaths.length);
  const need=new Map();   // key -> {relPath, still, resolve, reject, promise}
  relPaths.forEach((ask,i)=>{
    // Round 18ez: an entry is a path, or `{path, still}` for the rest-pose face.
    const rp=(ask && typeof ask==='object')? ask.path : ask;
    const still=!!(ask && typeof ask==='object' && ask.still);
    const key=meshKey(rp, still);
    if(!key){ out[i]=Promise.resolve(null); return; }
    if(App.meshCache.has(key)){ out[i]=Promise.resolve(App.meshCache.get(key)); return; }
    const inflight=_meshLoading.get(key);
    if(inflight){ out[i]=inflight; return; }
    let e=need.get(key);
    if(!e){
      e={relPath:rp, still};
      e.promise=new Promise((res,rej)=>{ e.resolve=res; e.reject=rej; }).finally(()=>{ if(_meshLoading.get(key)===e.promise) _meshLoading.delete(key); });
      _meshLoading.set(key,e.promise);
      need.set(key,e);
    }
    out[i]=e.promise;
  });
  const entries=[...need.values()];
  let done=0;
  const total=entries.length;
  const batches=[];
  for(let i=0;i<entries.length;i+=BUNDLE) batches.push(entries.slice(i,i+BUNDLE));
  const bc=!!(App.R && App.R.bcFormats());
  const maxSize=textureDetail();
  const pulse=onProgress? setInterval(()=>onProgress(done,total),1000) : null;
  try{
  await inFlight(batches, 6, async batch=>{
    const recs=batch.map(e=>{ const r=newMeshRec(e.relPath); r.still=!!e.still; return r; });
    const id=++LoadProf.nextId;
    const pending={started:performance.now(), stage:'requesting', meshes:batch.map(e=>VFS.norm(e.relPath))};
    LoadProf.pending.set(id,pending);
    try{
      const have=[...App.texGL.keys(), ..._texLoading.keys()];
      const tw=performance.now();
      const bcx=(App.R && App.R.bcExtra)? App.R.bcExtra() : [];
      /* Wraithguard: the normal and specular maps beside the textures, in the same bundle
         (they were fetched one by one afterwards, eight at a time, and a cell of a
         thousand meshes waited minutes on them). */
      let maps=[];
      if(App.loadNormalMaps){ const s=normalMapSuffixes(); maps=[s.nh, s.n, s.spec]; }
      // Round 18ez: and which of them are asked for still (a reference the game never animates).
      const ab=await Engine.bytes('assets_bundle',{meshes:batch.map(e=>VFS.norm(e.relPath)), have, bc, maxSize, bcx, maps,
                                                     still:batch.map(e=>!!e.still)});
      const took=performance.now()-tw;
      LoadProf.wait+=took; LoadProf.bundles++;
      pending.stage='reading bundle';
      const b=readBundle(ab);
      if(b.ms!=null){ LoadProf.engine+=b.ms; LoadProf.engineKnown=true; }
      /* Wraithguard: the slowest bundle so far and what was in it, shown live under the
         busy bar - a load that never finishes never reaches the report's Loading line. */
      if(!LoadProf.slow || took>LoadProf.slow.ms){
        LoadProf.slow={ms:took, engine:b.ms, bytes:ab.byteLength, tex:b.textures.length, meshes:batch.map(e=>VFS.norm(e.relPath))};
      }
      pending.stage='decoding textures';
      const detail={id, ms:took, engine:b.ms, bytes:ab.byteLength, meshes:pending.meshes, tex:[]};
      LoadProf.list.push(detail);
      // The textures first, so the meshes' lookups below are hits.
      await Promise.all(b.textures.map(async t=>{
        const key=VFS.norm(t.name).toLowerCase();
        // A returned bundle may belong to a cache that was cleared while it travelled.
        if(App.swapping || worldToken()!==world || _textureEpoch!==textureEpoch) return;
        if(App.texGL.has(key)) return;
        const inflight=_texLoading.get(key);
        if(inflight) return inflight;
        const p=(async()=>{
          const rec={gl:null,err:null,thumb:null,w:0,h:0};
          // Round 18cs: the decode's own main-thread time (`rec.msDecode`), not the wall
          // time around it - six bundles decode side by side, and a clock across an
          // `await` counted the others' work as this one's.
          if(t.ok){ await decodeTexture(t.data,rec,t.name);
                    LoadProf.tex+=rec.msDecode||0; LoadProf.texN++; LoadProf.texBytes+=rec.bytes||0; }
          else { rec.err=t.err; App.loadLog.push({k:'e',t:t.name+': '+t.err}); }
          detail.tex.push(Object.assign({name:t.name, kind:rec.kind||'', w:rec.w|0, h:rec.h|0, gpu:rec.bytes||0,
                                         dec:rec.msDecode||0, err:rec.err||''}, rec.meta||{}));
          keepTexture(key,rec,world,textureEpoch); return rec;
        })().finally(()=>{ if(_texLoading.get(key)===p) _texLoading.delete(key); });
        _texLoading.set(key,p);
        await p;
      }));
      pending.stage='decoding meshes';
      for(let k=0;k<batch.length;k++){
        const e=batch[k], rec=recs[k], m=b.meshes[k];
        if(!m || !m.ok){
          rec.err=m? m.err : T('report.missing_from_bundle');
          App.loadLog.push({k:'e', t:T('report.mesh_missing',{path:e.relPath})});
        }else{
          const tm=performance.now();
          decodeMesh(m.data,rec);
          LoadProf.mesh+=performance.now()-tm; LoadProf.meshN++;
          await attachMeshTextures(rec);
        }
      }
    }catch(err){
      /* The bundle itself failed (an older engine without the command, say): each
         mesh the old way, one trip each, so nothing is lost but time. */
      pending.stage='fallback mesh reads';
      for(let k=0;k<batch.length;k++){
        const e=batch[k];
        try{ recs[k]=await readMeshInto(meshKey(e.relPath, e.still), e.relPath, recs[k], !!e.still); }
        catch(e2){ recs[k].err=String(e2.message||e2); }
      }
    }finally{
      LoadProf.pending.delete(id);
    }
    for(let k=0;k<batch.length;k++){
      const key=meshKey(batch[k].relPath, batch[k].still);
      /* Judged against the token taken *before* the bundle was asked for, the same one
         its textures are judged against. Building the keeper here instead would date
         the read to the moment it finished, which is always current and so never
         refuses anything — the hole round 18ab's poisoned cache came through. */
      meshKeeper(key,recs[k],world,meshEpoch)();
      batch[k].resolve(recs[k]);
    }
    done+=batch.length;
    if(onProgress) onProgress(done,total);
  });
  }finally{ if(pulse!=null) clearInterval(pulse); }
  return Promise.all(out);
}

/** `readMesh` for a record that already exists — the bundle's fallback. */
async function readMeshInto(key,relPath,rec,still){
  let ab;
  try{ ab=await Engine.bytes('mesh_data',{path:VFS.norm(relPath), still:!!still}); }
  catch(e){ rec.err=String(e.message||e); App.loadLog.push({k:'e', t:T('report.mesh_missing',{path:relPath})}); return rec; }
  decodeMesh(ab,rec);
  await attachMeshTextures(rec);
  return rec;
}

/** The bundle apart: `{meshes:[{path,ok,data|err}], textures:[{name,ok,data|err}]}`. */
function readBundle(ab){
  const dv=new DataView(ab);
  /* "GDNB", or since round 18cr "GDNC": the same bundle with the engine's own clock for
     it - a u32 of milliseconds - right after the tag, for the Loading line. */
  const tag=dv.byteLength>=8? dv.getUint32(0,true) : 0;
  if(tag!==0x424e4447 && tag!==0x434e4447) throw new Error('not a bundle');
  const dec=new TextDecoder();
  let o=4, ms=null;
  if(tag===0x434e4447){ ms=dv.getUint32(o,true); o+=4; }
  const str16=()=>{ const n=dv.getUint16(o,true); o+=2; const v=dec.decode(new Uint8Array(ab,o,n)); o+=n; return v; };
  const item=(nameKey)=>{
    const name=str16();
    const ok=dv.getUint8(o)===1; o+=1;
    const n=dv.getUint32(o,true); o+=4;
    const r={ok}; r[nameKey]=name;
    if(ok) r.data=ab.slice(o,o+n); else r.err=dec.decode(new Uint8Array(ab,o,n));
    o+=n; return r;
  };
  const nm=dv.getUint32(o,true); o+=4;
  const meshes=[]; for(let i=0;i<nm;i++) meshes.push(item('path'));
  const nt=dv.getUint32(o,true); o+=4;
  const textures=[]; for(let i=0;i<nt;i++) textures.push(item('name'));
  return {meshes,textures,ms};
}

/** The longest side a texture arrives at (round 16b) - `[viewport] texture_detail`,
    0 for the file's own size. `App.textureDetail` is set by the Preview picker. */
function textureDetail(){
  const v=App.textureDetail;
  return (v==null)? 2048 : Math.max(0,+v||0);
}

function loadTexture(relPath){
  const key=VFS.norm(relPath).toLowerCase();
  if(!key) return Promise.resolve(null);
  if(App.texGL.has(key)) return Promise.resolve(App.texGL.get(key));
  const inflight=_texLoading.get(key);
  if(inflight) return inflight;
  const p=readTexture(key,relPath).finally(()=>{ if(_texLoading.get(key)===p) _texLoading.delete(key); });
  _texLoading.set(key,p);
  return p;
}

/** The engine's answer for one texture: `GDN2`, a header, then the levels.
 *
 *  Views rather than copies wherever it can: a compressed level goes to
 *  `compressedTexImage2D` exactly as it arrived. See `img.rs` for the other end.
 */
function readTextureBytes(buf){
  const dv=new DataView(buf);
  const tag=String.fromCharCode(dv.getUint8(0),dv.getUint8(1),dv.getUint8(2),dv.getUint8(3));
  if(tag!=='GDN2') throw new Error('not a texture payload: '+tag);
  const headLen=dv.getUint32(4,true);
  const head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,8,headLen)));
  let at=8+headLen;
  head.levels=(head.levels||[]).map(l=>{
    const data=new Uint8Array(buf,at,l.bytes); at+=l.bytes;
    return {w:l.w, h:l.h, data};
  });
  if(head.thumb){ head.thumb.data=new Uint8Array(buf,at,head.thumb.bytes); at+=head.thumb.bytes; }
  return head;
}

/* ---------------- what a mesh looks like ----------------

   One picture per mesh, drawn rather than borrowed. `loadMesh` already hands back the
   swatch of the mesh's first *texture*, and that is what the grass cards and the picker
   used to show: for a tuft of grass an alpha sheet that is mostly nothing, for a rock a
   slab of stone, and for a mesh whose first part names no texture, black. Robin: "I want
   the thumbnails for the meshes in the 'Inspect a mesh' picker to be the actual 3D item",
   and "I want the same thumbnails on the Grass Slots, most are just black currently".

   Cached by path and shared by both, so a mesh is drawn once however many cards name it. */
const _meshThumb=new Map();      // lc path -> data URL, or '' for "nothing to draw"
const _meshThumbBusy=new Map();


/** Throws the cache away — the meshes belong to an install, and so do their pictures. */
function clearMeshThumbs(){ _meshThumb.clear(); _meshThumbBusy.clear(); }

function keepTexture(key,rec,world,textureEpoch){
  if(!App.swapping && (world==null || worldToken()===world) &&
     (textureEpoch==null || _textureEpoch===textureEpoch)){
    // Round 18bd (F4): a key that already holds a different texture gives it up first.
    const had=App.texGL.get(key);
    if(had && had!==rec) dropTexRec(had);
    App.texGL.set(key,rec);
  }
  return rec;
}

/** Frees one cached texture's GL object — round 18bd (F4). */
function dropTexRec(rec){
  if(!rec || !rec.gl) return;
  const gl=App.R && App.R.gl;
  if(!gl) return;
  try{ gl.deleteTexture(rec.gl); }catch(_){ }
  rec.gl=null;
}

/** Empties the texture cache **and deletes the textures in it** — round 18bd (F4).
 *
 *  `makeTexture` and `makeCompressed` hand back a bare `gl.createTexture()` and nothing
 *  registers it, so the only reference to a texture is `rec.gl` inside this map: a bare
 *  `Map.clear()` made every one of them unreachable *and* undeleted. Change "Texture
 *  detail" a few times, or switch installs a few times, and the earlier passes' textures
 *  are still on the card — the page's own report line sums `rec.bytes` and can read
 *  hundreds of megabytes for a busy cell. The part buffers have always got this right
 *  (`_partGpuAll` + `dropPartGpu`, "Freed with the mesh cache, which is the only thing
 *  that lets a part go"); the asset textures were dropped by a bare clear. */
/** The icons drawn so far (`Icons\`), let go: the Editor's folder of replacement icons changed, so each is
 *  read again from where it now comes. A read still in flight is forgotten too. */
function dropIconTextures(){
  if(App.texGL) for(const [k, rec] of [...App.texGL]) if(k.startsWith('icons/')){ dropTexRec(rec); App.texGL.delete(k); }
  for(const k of [..._texLoading.keys()]) if(k.startsWith('icons/')) _texLoading.delete(k);
}
function dropTextures(){
  if(App.texGL){
    for(const rec of App.texGL.values()) dropTexRec(rec);
    App.texGL.clear();
  }
  _texLoading.clear(); _textureEpoch++;
  /* Round 18dh: and the two places that keep a texture of their own out of this map -
     the MGE water's wave volume (`waterVolume`) and the sky's cloud sheets (`cloudTex`).
     Both were deleted with the rest and kept being sampled: change "Texture detail" and
     the water went flat, still and its reflection askew (Robin), the clouds gone. The
     install switch forgot the volume itself; now every caller of this does. */
  if(App.R && App.R.dropWaterVolume) App.R.dropWaterVolume();
  if(typeof Sky==='object' && Sky.dropClouds) Sky.dropClouds();
}

async function readTexture(key,relPath){
  const rec={gl:null,err:null,thumb:null,w:0,h:0};
  const world=worldToken(), textureEpoch=_textureEpoch;
  if(!VFS.ok()){ rec.err=T('card.tag_no_folder'); return keepTexture(key,rec,world,textureEpoch); }
  try{
    /* One ask, and the engine does the reading, the resolving and — for anything that is
       not already blocks the GPU takes — the decoding. It used to be a `read_asset` and
       then a DDS or TGA decode in JavaScript on the thread the window is drawn on:
       11.7 ms for a 1024² DXT1, hundreds of them in a busy cell. See `img.rs`. */
    const bc=!!(App.R && App.R.bcFormats());
    const bcx=(App.R && App.R.bcExtra)? App.R.bcExtra() : [];
    const args={path:VFS.norm(relPath), bc, maxSize:textureDetail(), bcx};
    // The Editor's folder of replacement icons (CSSE's icon overrides): above every data folder, for Icons\ only.
    if(App.iconDir && key.startsWith('icons/')) args.icons=App.iconDir;
    const buf=await Engine.bytes('texture_data',args);
    await decodeTexture(buf,rec,relPath);
  }catch(e){
    rec.err=e.message||String(e);
    App.loadLog.push({k:'e',t:relPath+': '+rec.err});
  }
  return keepTexture(key,rec,world,textureEpoch);
}

/** The engine's texture payload onto the GPU, into `rec`. Throws on a bad payload. */
async function decodeTexture(buf,rec,relPath){
  // The main thread's own time in here, the browser's off-thread decode left out (18cs).
  let spent=0, t0=performance.now();
  const id=++LoadProf.nextId;
  LoadProf.decoding.set(id,{path:relPath, started:t0});
  try{
    const t=readTextureBytes(buf);
    rec.w=t.w; rec.h=t.h; rec.kind=t.kind; rec.from=t.from||'';
    /* Wraithguard: what the engine says it cost (see LoadProf.list) - absent from an engine
       older than these fields. */
    if(t.srcW!=null) rec.meta={ext:t.ext||'', srcW:t.srcW|0, srcH:t.srcH|0, read:t.read|0, cut:t.cut||'', us:t.us|0};
    /* Round 17n: what the alpha channel is for — 'opaque', 'binary' or 'soft', worked out
       by the engine at full resolution (`img::classify_alpha`). A NiAlphaProperty says
       how to draw a shape but not what its texture holds, and the two want opposite
       treatment: cutting a gradient at a threshold is what turned Vivec's waterfalls into
       hard stencils. `alphaBlend` in 06_gl.js is where it is used. */
    rec.alpha=t.alpha||'opaque';
    rec.bytes=t.levels.reduce((a,l)=>a+(l.data? l.data.byteLength : 0),0);   // what the GPU holds
    if(t.kind==='bc1'||t.kind==='bc2'||t.kind==='bc3'||t.kind==='bc4'||t.kind==='bc5'||t.kind==='bc7'){
      rec.gl=App.R? App.R.makeCompressed(t.kind,t.levels) : null;
    }else if(t.kind==='volume'){
      // Round 15: MGE's water normals, a 3D texture (26_water.js).
      const l=t.levels[0];
      rec.gl=App.R? App.R.makeVolume(l.w,l.h,t.depth||1,l.data) : null;
      rec.is3d=true;
    }else if(t.kind==='file'){
      // PNG, JPEG and BMP: the browser's own decoders, which run off this thread.
      const raw=t.levels[0].data;
      const mime = raw[0]===0xFF? 'image/jpeg' : raw[0]===0x42? 'image/bmp' : 'image/png';
      spent+=performance.now()-t0;
      const img=await decodeViaBrowser(raw.slice().buffer,mime);
      t0=performance.now();
      rec.w=img.w; rec.h=img.h;
      rec.gl=App.R? App.R.makeTexture(img) : null;
      if(!t.thumb) try{ rec.thumb=rgbaToDataURL(img,72); }catch(_){}
    }else{
      const l=t.levels[0];
      rec.gl=App.R? App.R.makeTexture({w:l.w,h:l.h,data:l.data}) : null;
    }
    /* The swatch comes back beside the texture — 72 pixels of RGBA the engine shrank —
       so drawing a card never means decoding four megabytes. */
    if(t.thumb) try{
      rec.thumb=rgbaToDataURL({w:t.thumb.w,h:t.thumb.h,data:t.thumb.data},72);
    }catch(_){}
  }catch(e){
    rec.err=e.message||String(e);
    App.loadLog.push({k:'e',t:relPath+': '+rec.err});
  }finally{
    LoadProf.decoding.delete(id);
  }
  rec.msDecode=spent+(performance.now()-t0);
  return rec;
}

/** The "choose a rule" notice over an empty viewport, on or off.
 *
 *  One place decides, because two would eventually disagree about whether the viewport is
 *  empty — and the notice outliving the scene it described is worse than never showing it.
 *  Called with `false` by every path that puts something on screen.
 */
function showEmptyViewport(on){
  const el=document.getElementById('vpempty');
  if(el) el.hidden=!on;
}

let previewTimer=null;
function schedulePreview(){
  clearTimeout(previewTimer);
  previewTimer=setTimeout(rebuildPreview,180);
  // Wraithguard: a load Play waits for (another cell, not the next one walked into) is under way from here (95_wg_play.js `sceneReady`).
  if(typeof inPlayMode==='function' && inPlayMode() && App.mode==='cell' && !streamsInPlay(App.cellSel)) App._cellBusy=true;
  // Almost every preview setting change asks for a redraw, so this is the one place that
  // reliably sees an edit; the viewer profile save is debounced and skipped when unchanged.
  if(typeof PrevSettings!=='undefined') PrevSettings.touch();
}

/** Runs the rebuild the last `schedulePreview` queued, now, and waits for the scene.
 *
 *  Round 18bl. `schedulePreview` debounces by 180 ms, so a caller that wants to *wait* for
 *  the viewport has nothing to await: `refreshAll()` returns before the timer has even
 *  fired. That is the gap the connect fell into — the busy card came down when the world
 *  arrived, and the minute the scene took to rebuild after it was spent looking at a
 *  checkerboard with nothing on screen saying why.
 *
 *  Cancelling the pending timer rather than letting it fire alongside matters: both would
 *  run, the second superseding the first, and the wait would be paid twice. */
function previewNow(){
  clearTimeout(previewTimer);
  previewTimer=null;
  return rebuildPreview();
}


/* =====================================================================================
   Simplified mode: one texture, on ground that does not exist.

   The point of it is speed — pick a texture out of a mod set and see what its rule
   does, without going to find a cell that paints it. It used to be a whole second
   pipeline: the page grew its own procedural terrain and its own grid scatter to serve
   it, which meant the fast way to look at a texture showed an arrangement no export
   would ever contain.

   Now the engine invents a cell — real landscape record, real texture, a band of the
   rule's own banned texture if you ask for one — and everything after this is the
   ordinary cell path. Same Poisson scatter, same coverage maps, same ban rules. There
   is no simplified renderer left, only a cell that happens not to be in anybody's
   Morrowind.
   ===================================================================================== */
/* Serialised, for the same reason the cell rebuild is — and this is the one that
   matters more, because this is where the *engine's* patch is installed.

   Two of these overlapping is not a redraw done twice: each one calls `preview_patch`,
   which replaces the invented cell in the engine's world, and then rebuilds the scene
   from whatever is there when it gets round to looking. Let an older run finish after a
   newer one and the engine is left holding the older patch while `App.patchSig` claims
   the newer — so the view shows the wrong ground, and the scene key says it is the right
   one. In practice: switch to a set of rules and get the bare default ground back a
   moment later, at random. */
let _previewQueue=Promise.resolve();
function rebuildPreview(){
  /* How many rebuilds are queued or running, so "is the scene still arriving?" is a
     question with an answer rather than a guess at a timer.
   *
   * A rebuild reframes the camera, and a reframe landing in the middle of a drag resets
   * the pivot the drag is measured against — which `t_input` sees as a drag that did
   * nothing at all. It waited for `_framedKey` to hold still for half a second and called
   * that settled, which is true most of the time and false on a slow machine. A counter
   * is the thing it was trying to approximate. */
  App.previewRuns=(App.previewRuns||0)+1;
  const done=()=>{ App.previewRuns=Math.max(0,(App.previewRuns||1)-1); if(!App.previewRuns) App._cellBusy=false; };
  /* Round 18n: the newest ask wins. Robin: "it feels like scattering grass gets put on a
     queue on every change I do [...] I want to cancel the current scattering process, and
     start a new one whenever I make a change." Every ask takes a number; an ask that is
     no longer the newest by the time its turn comes does nothing, since the newest will
     do it all with the state as it is then. The one running keeps its promise chain but
     the engine is told the number too (`preview_cell`'s `ask`), stops throwing darts for
     a superseded number, and `scatterIntoScene` puts nothing stale on screen. So a
     burst of edits costs one wait, after the last of them. */
  const my=(App.previewAsk=(App.previewAsk|0)+1);
  tellPreviewAsk(my);
  const next=_previewQueue
    .then(()=>{ if(my!==App.previewAsk) return; return _rebuildPreview(); })
    .catch(e=>{ console.error(e); })
    .then(done,done);
  _previewQueue=next;
  /* What the caller gets is not this ask's run - which may be skipped or overtaken - but
     the moment the scene stands for the newest ask (see `previewSettled`): "await
     rebuildPreview()" has always meant "and now the viewport shows the state", and the
     tests lean on that. */
  return next.then(()=>previewSettled());
}
/** Whether an ask made when this number was current has been overtaken since. */
function previewSuperseded(ask){ return ask!==App.previewAsk; }
/** Resolves once both rebuild queues have drained and nothing was asked while they
    did. An ask that was skipped or overtaken resolves through this, so whoever awaited
    it waits for the ask that took its place rather than reading a scene that is still
    being replaced. Only ever awaited from outside the queues: a run awaiting it from
    inside would be waiting on itself. */
function previewSettled(){
  const a=_previewQueue, b=_cellQueue;
  return Promise.all([a,b]).then(()=>(_previewQueue!==a || _cellQueue!==b)? previewSettled() : undefined);
}
/** Tells the engine the newest ask's number the moment it is made. The rebuilds run one
    after another, so the newer ask's own cells would only reach the engine once the
    older rebuild had finished - which is the wait this round is meant to cut short.
    With the number there at once, every sampler still throwing darts for an older
    number stops at its next check, and the older rebuild is over in a few milliseconds
    instead of a few seconds. Fire and forget: nothing waits on the answer. */
function tellPreviewAsk(){ /* the scatter it told is gone */ }

async function _rebuildPreview(){
  const R=App.R;
  if(!R) return;
  // Wraithguard: the mesh viewer owns the viewport while it is on (41_wg_meshview.js).
  if(typeof WgMeshView==='object' && WgMeshView.active()) return WgMeshView.render();
  /* The painting button follows the mode wherever the mode was set — the two UI
     handlers sync it themselves, but nothing stops other code (or a test) writing
     `App.mode` directly, and a button describing a stale mode invites a click that
     does nothing. A rebuild is the one thing every mode change causes. */
  { const st=$('#stats'); if(st) st.hidden=false;
    const vt=$('#vptools'); if(vt) vt.hidden=false;
    R.opts.inspecting=false;
    if(typeof placeLegend==='function') placeLegend();
    R.opts.paintFree=false; }
  // Real cells only: the viewer has no synthetic-patch mode.
  showEmptyViewport(false);
  // The raw run: this is inside the queue, and the settled chain would wait on itself.
  try{ await rebuildCellPreview(true); }
  /* Round 18bf (§I22): keyed. `cell.status_failed` is the line the cell rebuild's own
     failure path already uses, so one failure reads one way wherever it is caught. */
  catch(e){ console.error(e); setCellStatus(T('cell.status_failed',{err:e.message||e}),'warn'); }

}







