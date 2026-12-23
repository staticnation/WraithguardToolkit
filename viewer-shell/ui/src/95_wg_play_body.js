/* The player's own body in the world (a first version: third person, and rough first-person arms). The engine puts it together
   from race, looks and what is worn (`WgMenus.figurePath`); it stands where the player stands, turns with the look, and plays
   its groups from the shared animation pool as an NPC does. It is no scene reference: nothing picks it or walks into it.
   Not here yet: the first-person body's own meshes, animations and draw pass, casts, blocks, hits, falls, death, the draw itself, a jump's group, the female and beast animations. */
'use strict';
const WgPlayBody={
  on:true,
  _b:null, _ask:'', _raf:0, _bad:'',

  player(){ return typeof WgPlayFight==='object'? WgPlayFight.player() : null; },
  /** Whether the body is to be seen now. */
  wanted(){
    const R=typeof App==='object' && App.R;
    return !!(this.on && typeof WgPlay==='object' && WgPlay.on && R && R.swapLive && R.moveInstance && App._scene);
  },
  /** Starts following the player; it ends by itself outside Play and in the first person. */
  start(){
    if(this._raf || typeof requestAnimationFrame!=='function') return;
    const go=()=>{
      this._raf=0;
      const play=typeof WgPlay==='object' && WgPlay.on; this._idle=play? 0 : (this._idle|0)+1;
      if(!this.on || this._idle>600){ this._idle=0; this.drop(); return; }      // Play was left
      try{ if(this.wanted()) this.frame(); else if(this._b) this.drop(); }
      catch(e){ this.on=false; this.drop(); this.log(e); return; }
      this._raf=requestAnimationFrame(go);
    };
    this._raf=requestAnimationFrame(go);
  },
  log(e){ console.warn('Play: the player\'s body is off after an error', e); },
  drop(){
    const b=this._b; this._b=null; this._ask='';
    if(b && b.batches.length && App.R===b.R) b.R.swapLive(b.batches, []);
  },
  /** The weapon's animation letters and its swing group, by the weapon record's type. */
  kind(type){
    return type==null? ['hh', 'HandToHand'] : type===9? ['1h', 'BowAndArrow'] : type===10? ['1h', 'Crossbow'] : type===11? ['1h', 'ThrowWeapon']
      : [2, 4, 8].includes(type)? ['2c', 'WeaponTwoHand'] : [5, 6].includes(type)? ['2w', 'WeaponTwoWide'] : ['1h', 'WeaponOneHand'];
  },
  /** The group the legs play: `v` is [forward, right] in units a second. Pure. */
  legs(v, running, sneaking){
    const [f, r]=v, d=Math.hypot(f, r); if(d<8) return sneaking? 'IdleSneak' : 'Idle';
    if(sneaking) return 'SneakForward';
    return (running? 'Run' : 'Walk')+(Math.abs(f)>=Math.abs(r)? (f>=0? 'Forward' : 'Back') : r>0? 'Right' : 'Left');
  },
  /** Whether a part belongs to the arms or to what they hold: the first person shows only those (rough: the third person's
   *  own arms; the game has a first-person body of its own, cs-ghidra/r62_first_person.md). Pure. */
  armPart(p){
    const arm=n=>/forearm|hand|finger|upperarm|weapon bone|shield bone/i.test(String(n||''));
    if(p.skin && p.skin.bones && p.skin.bones.length){
      const own=p.skin.bones.map(b=>b.name || ((b.chain||[]).slice(-1)[0]||{}).name || '');
      return own.filter(n=>arm(n) || /clavicle/i.test(n)).length>=own.length*0.75 && own.some(arm);
    }
    return !!(p.anim && p.anim.nodes && p.anim.nodes.some(x=>arm(x.name)));
  },
  HEAD:40,   // units: the third person's camera nearer than this to its pivot stands in the head, and the body is not drawn
  /** Whether the camera stands inside the body (a wall right behind it, as at a door). */
  inHead(){ const R=App.R; return !!(R && R.thirdDist>0 && R.cam && R.cam.dist<this.HEAD); },
  first(){ return !(App.R && App.R.thirdDist>0); },
  async load(path, first){
    const ask=path+(first? '#1' : '');
    if(this._ask===ask || this._bad===ask) return;
    this._ask=ask;
    const R=App.R, scene=App._scene;
    let info=null, lib=null;
    try{ [[info], lib]=await Promise.all([loadMeshes([path]), WgAnimPool.load(path)]); }catch(_){}
    if(this._ask!==ask) return;
    this._ask='';
    if(!info || info.err || !info.parts || !info.parts.length){ this._bad=ask; return; }
    if(!this.wanted() || App.R!==R || App._scene!==scene) return;
    const parts=first? info.parts.filter(p=>this.armPart(p)) : info.parts; if(!parts.length){ this._bad=ask; return; }
    const b={R, scene, path, first, base:path, model:path, arr:new Float32Array(12), i:0, runs:null, batches:[], pool:lib? {lib} : null, spec:null, legs:'', at:null};
    b.arr.set(this.matrix());
    const add=liveBatches(b, parts.map(p=>WgAnimPool.ownPart(p, true))), was=this._b;
    R.swapLive(was && was.R===R && was.scene===scene? was.batches : [], add);
    b.batches=add; this._b=b;
  },
  matrix(){
    const S=WgScripts, p=S.posOf({player:true}), o=(App._scene && App._scene.origin)||[0, 0];
    // `posOf` is the walk body's foot under an eye of 116; the third person's pivot has this race's height.
    const rot=S.rotOf({player:true}), m=refMatrix([p[0]-o[0], p[1]-o[1], p[2]], rot, 1);
    if(this.inHead()) for(const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) m[i]=0;   // drawn at no size, where it stands
    if(!this.first() || !App.R.cameraLook) return m;
    // Round the eye with the look: three quarters of its pitch, all of it in a swing (r62 1).
    const A=this.player(), st=(A && A._cb)||{}, l=App.R.cameraLook(), t=Math.asin(Math.max(-1, Math.min(1, l[2])))*(st.swing? 1 : 0.75);
    const x=Math.cos(rot[2]), y=-Math.sin(rot[2]), c=Math.cos(t), s=Math.sin(t), k=1-c;
    const q=[[c+x*x*k, x*y*k, y*s], [x*y*k, c+y*y*k, -x*s], [-y*s, x*s, c]], e=[p[0]-o[0], p[1]-o[1], p[2]+116], out=new Array(12);
    for(let i=0; i<3; i++) for(let j=0; j<4; j++){
      let v=0; for(let n=0; n<3; n++) v+=q[i][n]*(m[n*4+j]-(j===3? e[n] : 0));
      out[i*4+j]=v+(j===3? e[i] : 0);
    }
    return out;
  },
  frame(){
    const A=this.player(), M=typeof WgMenus==='object'? WgMenus : null; if(!A || !M || !M.D) return;
    const st=A._cb||{}, path=M.figurePath(A, !!st.drawn); if(!path) return;
    let b=this._b;
    if(b && (b.R!==App.R || b.scene!==App._scene)){ this._b=b=null; }     // a scene built again has let its batches go
    const first=this.first();
    if(!b || b.path!==path || b.first!==first) this.load(path, first);
    if(b && b.first!==first){ this._b=null; b.R.swapLive(b.batches, []); return; }
    if(!b) return;
    const m=new Float32Array(this.matrix()), R=b.R, now=performance.now();
    let moved=false; for(let i=0; i<12; i++) if(Math.abs(m[i]-b.arr[i])>1e-4){ moved=true; break; }
    if(b.at==null) b.at=now;
    const dt=(now-b.at)/1000;
    if(dt>=0.08){                                     // the speed over the last few frames picks the group
      const q=b.last||[m[3], m[7]], dx=(m[3]-q[0])/dt, dy=(m[7]-q[1])/dt, z=WgScripts.rotOf({player:true})[2], s=Math.sin(z), c=Math.cos(z);
      b.v=[dx*s+dy*c, dx*c-dy*s]; b.last=[m[3], m[7]]; b.at=now;
      if(Math.hypot(b.v[0], b.v[1])>4000) b.v=[0, 0];  // put somewhere else
    }
    if(moved){ b.arr.set(m); for(const x of b.batches) R.moveInstance(x, 0, m); R.dirty=true; }
    if(b.pool) this.pose(b, A, st, M);
  },
  pose(b, A, st, M){
    const w=M.item(M.weaponInHand(A)), armed=!!st.drawn, [x, swing]=this.kind(w && w.t==='WEAP'? w.st : null);
    const lib=b.pool.lib, has=g=>!!lib[g.toLowerCase()], legs0=this.legs(b.v||[0, 0], !WgPlay.walking(), !!b.R._sneaking);
    const legs=armed && has(legs0+x)? legs0+x : has(legs0)? legs0 : 'Idle', hit=armed && !!st.swing && has(swing);
    const label=legs+'|'+(hit? swing : ''); if(label===b.spec) return;
    const at=(b.R._uvSecs)||0, slot=g=>({group:g, at, speed:1}), sl=[slot(legs), slot(legs), slot(legs), slot(legs)];
    if(hit){
      const k=WgAnimPool.keys(b.base, swing)||new Map(), a=k.get('chop start')!=null? k.get('chop start') : k.get('shoot start');
      const e=k.get('chop small follow stop')!=null? k.get('chop small follow stop') : k.get('shoot follow stop');
      for(const i of [1, 2, 3]) sl[i]=Object.assign(slot(swing), a!=null && e!=null? {from:a, to:e, hold:true} : {});
    }
    if(!WgAnimPool.set(b, sl, true, label)) b.spec=label;
    b.R.dirty=true;
  },
};
