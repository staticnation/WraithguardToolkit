/* =====================================================================================
   Wraithguard Editor (50_wg_editor.js): moving the selected object in the render window, box selection, undo and redo (the pool's), copy and paste, dropping onto what is under it.

   2026-11-30 (checked against the Construction Set, cs-ghidra/archive/r3.md q4): Ctrl+C copies, Ctrl+X
   cuts (refusing markers and blocked references), Ctrl+V pastes all in front of the camera,
   Ctrl+Shift+V the first only, Ctrl+D copies then pastes the first. Paste in place and under the
   pointer moved to the Quick Menu.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
Object.assign(WgEditor, {
  /* ---- moving the selected object in the render window -------------------------------- */

  /** The selected object, when it is a reference the editor can change: the inspector's
   *  pick and its {cell, origin, refr, plugins}. */
  selected(){
    const s=this._sel, R=App.R;
    if(!this.on || !this.canEdit() || !s || !s.hit || !R) return null;
    if(!(R.pickables||[]).includes(s.hit) || !s.hit.m || !s.hit.wpos) return null;
    if(String(s.hit.refKey).toLowerCase()!==this.refKeyOf(s.ref).toLowerCase()) return null;
    return s;
  },

  /** Where a ray meets the horizontal plane at height `z`, or null when it runs along it. */
  onPlane(ray, z){
    if(Math.abs(ray.dir[2])<1e-4) return null;
    const t=(z-ray.eye[2])/ray.dir[2];
    if(!(t>0)) return null;
    return [ray.eye[0]+ray.dir[0]*t, ray.eye[1]+ray.dir[1]*t, z];
  },

  /** The renderer's `onGrab`: a press on the selected object - the drag that moves or
   *  turns it, or null to leave the press to the viewport. Positions here are the scene's
   *  (the renderer's origin); `off` takes them back to the world's. */
  grab(e){
    const right=e.button===2;
    // The right button: the Construction Set's turn - a press on the selected object (nothing
    // else held) turns it; anywhere else the camera's own orbit keeps the button.
    if(typeof WgPath==='object' && WgPath.on) return WgPath.grab(e);   // its right button adds a point and still orbits
    if(right && (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey)) return null;
    const sel=this.selected(), R=App.R;
    if(!R) return null;
    if(right && !(sel && R.pickAt(e.clientX,e.clientY)===sel.hit)) return null;
    // A press on one of several selected moves them all; anywhere but on the selected
    // object draws a selection box.
    const under=R.pickAt(e.clientX,e.clientY);
    const group=this.group();
    if(!right && group.length>1 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && group.some(g=>g.hit===under))
      return this.grabGroup(e, group);
    const onSel=sel && !e.ctrlKey && !e.metaKey && under===sel.hit;
    if(!onSel) return (this.on && this.canEdit() && !e.altKey)? this.boxSelect(e) : null;
    const hit=sel.hit, m=hit.m;
    const local=[m[3], m[7], m[11]];
    const off=[hit.wpos[0]-local[0], hit.wpos[1]-local[1], hit.wpos[2]-local[2]];
    const st={sel, off, cur:local.slice(), rot:(hit.rot||[0,0,0]).slice(), scale:hit.scale||1,
              mode:null, base:null, rotBase:null, x0:0, y0:0, p0:null, moved:false, turned:false};
    // Right-drag, as the Construction Set's own help has it: about Z; X held, about X; Z held,
    // about Y (deliberate there, and so here). Y held is Y too, as Shift-drag has it.
    const modeOf=ev=> right? 'turn'+(this.held.has('x')? 0 : (this.held.has('z') || this.held.has('y'))? 1 : 2)
      : ev.altKey? 'surface'
      : ev.shiftKey? 'turn'+(this.held.has('x')? 0 : this.held.has('y')? 1 : 2)
      : this.held.has('z')? 'lift' : this.held.has('x')? 'x' : this.held.has('y')? 'y' : 'slide';
    const rebase=(ev, mode)=>{
      st.mode=mode; st.base=st.cur.slice(); st.rotBase=st.rot.slice();
      st.x0=ev.clientX; st.y0=ev.clientY;
      st.p0=this.onPlane(R.rayAt(ev.clientX,ev.clientY), st.base[2]);
    };
    const ghost=()=>R.setStaticHighlight([Object.assign({}, hit, {m:refMatrix(st.cur, st.rot, st.scale)})], {alone:true});
    rebase(e, modeOf(e));       // from the press, so the first few pixels count
    return {
      move:ev=>{
        const mode=modeOf(ev);
        this._dragMode=mode;
        if(mode!==st.mode) rebase(ev, mode);
        if(mode==='surface'){
          // CSSE's Alt-drag: onto the surface under the pointer, the chosen axis turned
          // to face out of it.
          const at=this.surfaceUnder(ev.clientX, ev.clientY, hit);
          if(!at) return;
          st.cur=at.p.slice(); st.moved=true;
          st.cur=this.snapPos(st.cur, off, [true, true, false], ev.ctrlKey);
          if(this.snapAxis){
            st.rot=EdMath.alignAxis(st.rotBase, this.snapAxis, at.n);
            st.turned=true;
          }
        } else if(mode.startsWith('turn')){
          const k=+mode.slice(4);
          let a=(ev.clientX-st.x0)*this.TURN*this.prefMul('objRot');
          const step=(this.angleOn || ev.ctrlKey)? this.angle*Math.PI/180 : 0;
          if(this.rotWorld){ if(step) a=Math.round(a/step)*step; st.rot=EdMath.turnWorld(st.rotBase, k, a); }
          else{ st.rot[k]=st.rotBase[k]+a; if(step) st.rot[k]=Math.round(st.rot[k]/step)*step; }
          st.turned=true;
        } else if(mode==='lift'){
          const ray=R.rayAt(ev.clientX,ev.clientY);
          const dist=Math.hypot(ray.eye[0]-st.base[0], ray.eye[1]-st.base[1], ray.eye[2]-st.base[2]);
          const H=(R.cv && R.cv.clientHeight)||800;
          const perPx=2*Math.tan((typeof curFovY==='function'? curFovY() : 0.84)/2)*dist/H;
          st.cur=this.snapPos([st.base[0], st.base[1], st.base[2]-(ev.clientY-st.y0)*perPx*this.prefMul('objMove')], off, [false, false, true], ev.ctrlKey);
          st.moved=true;
        } else {
          const p=this.onPlane(R.rayAt(ev.clientX,ev.clientY), st.base[2]);
          if(!p || !st.p0) return;
          const mv=this.prefMul('objMove');
          let dx=(p[0]-st.p0[0])*mv, dy=(p[1]-st.p0[1])*mv;
          if(mode==='x') dy=0; else if(mode==='y') dx=0;
          st.cur=this.snapPos([st.base[0]+dx, st.base[1]+dy, st.base[2]], off, [mode!=='y', mode!=='x', false], ev.ctrlKey);
          st.moved=true;
        }
        ghost();
      },
      end:()=>{
        this._dragMode=null;
        R.setStaticHighlight([hit]);
        const world=st.cur.map((v,i)=>v+off[i]);
        const sends=[];
        if(st.moved) sends.push(['translation', world]);
        if(st.turned) sends.push(['rotation', st.rot.slice()]);
        this.sendRef(sel.ref, sends);
      },
      cancel:()=>{ this._dragMode=null; R.setStaticHighlight([hit]); },
      state:st,
    };
  },

  /** Several selected objects dragged together: across the ground plane (Z held: up and
   *  down, X or Y: along that axis), the grid kept, each moved by the same amount; one
   *  undo step each. */
  grabGroup(e, group){
    const R=App.R;
    const items=group.map(g=>({g, m:g.hit.m, local:[g.hit.m[3], g.hit.m[7], g.hit.m[11]],
      off:[g.hit.wpos[0]-g.hit.m[3], g.hit.wpos[1]-g.hit.m[7], g.hit.wpos[2]-g.hit.m[11]]}));
    const lead=items[0];
    const base=lead.local.slice();
    const p0=this.onPlane(R.rayAt(e.clientX, e.clientY), base[2]);
    const y0=e.clientY;
    let d=[0,0,0], moved=false;
    const ghost=()=>R.setStaticHighlight(items.map(it=>Object.assign({}, it.g.hit,
      {m:refMatrix([it.local[0]+d[0], it.local[1]+d[1], it.local[2]+d[2]], it.g.hit.rot||[0,0,0], it.g.hit.scale||1)})), {alone:true});
    return {
      move:ev=>{
        if(this.held.has('z')){
          const ray=R.rayAt(ev.clientX, ev.clientY);
          const dist=Math.hypot(ray.eye[0]-base[0], ray.eye[1]-base[1], ray.eye[2]-base[2]);
          const H=(R.cv && R.cv.clientHeight)||800;
          const perPx=2*Math.tan((typeof curFovY==='function'? curFovY() : 0.84)/2)*dist/H;
          d=[0, 0, -(ev.clientY-y0)*perPx*this.prefMul('objMove')];
        }else{
          const p=this.onPlane(R.rayAt(ev.clientX, ev.clientY), base[2]);
          if(!p || !p0) return;
          const mv=this.prefMul('objMove');
          d=[(p[0]-p0[0])*mv, (p[1]-p0[1])*mv, 0];
          if(this.held.has('x')) d[1]=0; else if(this.held.has('y')) d[0]=0;
        }
        // On the grid: the lead object lands on it, the rest keep their spacing.
        const snapped=this.snapPos([base[0]+d[0], base[1]+d[1], base[2]+d[2]], lead.off, [true, true, this.held.has('z')], ev.ctrlKey);
        d=[snapped[0]-base[0], snapped[1]-base[1], snapped[2]-base[2]];
        moved=true;
        ghost();
      },
      end:async()=>{
        this._dragMode=null;
        R.setStaticHighlight(items.map(it=>it.g.hit));
        if(!moved) return;
        // One step for the whole group (`editRefsSet`): one at a time, each followed by the
        // pending list and the scene built again, 600 objects took minutes (gonzo, 2026-11-10).
        const ok=await this.sendRefs(items.map(it=>{ const w=it.g.hit.wpos; return [it.g.ref, [['translation', [w[0]+d[0], w[1]+d[1], w[2]+d[2]]]]]; }));
        if(ok!==false) toast(items.length+' moved','ok',1500);
      },
      cancel:()=>{ this._dragMode=null; R.setStaticHighlight(items.map(it=>it.g.hit)); },
      state:{group:true},
    };
  },

  /* ---- box selection ------------------------------------------------------------------ */

  /** Where a point of the scene is on screen: `[x, y]` in the page's pixels, or null
   *  behind the camera. The projection the frame was drawn with. */
  projector(){
    const R=App.R; if(!R || !R.cam || !R.cv || typeof M4!=='object') return null;
    const rect=R.cv.getBoundingClientRect(), W=rect.width||1, H=rect.height||1, c=R.cam;
    const ce=Math.cos(c.el), se=Math.sin(c.el);
    const eye=[c.tx+c.dist*ce*Math.cos(c.az), c.ty+c.dist*ce*Math.sin(c.az), c.tz+c.dist*se];
    const [n, f]=R.nearFar? R.nearFar() : [1, 1e6];
    const VP=M4.mul(M4.persp((typeof curFovY==='function'? curFovY() : 0.84), W/H, n, f), M4.lookAt(eye, [c.tx,c.ty,c.tz], [0,0,1]));
    return p=>{
      const x=VP[0]*p[0]+VP[4]*p[1]+VP[8]*p[2]+VP[12];
      const y=VP[1]*p[0]+VP[5]*p[1]+VP[9]*p[2]+VP[13];
      const w=VP[3]*p[0]+VP[7]*p[1]+VP[11]*p[2]+VP[15];
      if(!(w>0)) return null;
      return [rect.left+((x/w)*0.5+0.5)*W, rect.top+(1-((y/w)*0.5+0.5))*H];
    };
  },

  /** The placed objects whose middle is inside a screen rectangle (`{l, t, r, b}`, the
   *  page's pixels): the bounding box's centre, or where the object stands. */
  pickInRect(rect){
    const R=App.R, proj=this.projector();
    if(!R || !proj) return [];
    const out=[];
    for(const h of R.pickables||[]){
      if(!h || !h.refKey || !h.m) continue;
      const a=h.aabb;
      const p= a && a.x0!=null? [(a.x0+a.x1)/2, (a.y0+a.y1)/2, (a.z0+a.z1)/2] : [h.m[3], h.m[7], h.m[11]];
      const s=proj(p);
      if(s && s[0]>=rect.l && s[0]<=rect.r && s[1]>=rect.t && s[1]<=rect.b) out.push(h);
    }
    return out;
  },

  /** A left drag that starts off the selected object: a box, as the Construction Set's.
   *  Let go and what is inside is selected (Ctrl or Shift held at the press: added to
   *  what is selected) - Q acts on them all, Esc lets them go. A still click picks, as
   *  ever. */
  boxSelect(e){
    const R=App.R, host=$('#vpwrap');
    if(!R || !host) return null;
    const add=e.ctrlKey || e.metaKey || e.shiftKey;
    const x0=e.clientX, y0=e.clientY;
    const before=add? this.group().map(g=>g.hit) : [];
    let box=null, t=0, rect=null;
    const rectOf=ev=>({l:Math.min(x0, ev.clientX), t:Math.min(y0, ev.clientY), r:Math.max(x0, ev.clientX), b:Math.max(y0, ev.clientY)});
    const done=()=>{ if(box) box.remove(); box=null; };
    return {
      move:ev=>{
        rect=rectOf(ev);
        if(!box){ box=document.createElement('div'); box.id='edBox'; host.appendChild(box); }
        const hr=host.getBoundingClientRect();
        Object.assign(box.style, {left:(rect.l-hr.left)+'px', top:(rect.t-hr.top)+'px', width:(rect.r-rect.l)+'px', height:(rect.b-rect.t)+'px'});
        const now=performance.now();
        if(now-t>90){
          t=now;
          const inside=this.pickInRect(rect);
          box.dataset.n=inside.length;
          R.setStaticHighlight(before.concat(inside.filter(h=>!before.includes(h))), {alone:true});
        }
      },
      end:ev=>{
        done();
        const r=rect||rectOf(ev);
        // A hand that shook a few pixels on a click: a click, not an empty box.
        if(r.r-r.l<10 && r.b-r.t<10){
          R.setStaticHighlight(null);
          const hit=R.pickAt(x0, y0);
          if(typeof Ori==='object') return Ori.pick(hit, {ctrlKey:e.ctrlKey, metaKey:e.metaKey, shiftKey:e.shiftKey});
          return null;
        }
        R.setStaticHighlight(null);
        return this.selectHits(this.pickInRect(r), add);
      },
      cancel:()=>{ done(); R.setStaticHighlight(null); this.syncSel(); },
      state:{box:true},
    };
  },

  /** What names a placed object to Wraithguard, asked of the engine (`ori`), or null. */
  async refOfHit(hit){
    const key=String(hit.refKey||'').toLowerCase();
    if(key.startsWith('new:')){
      const uid=key.slice(4);
      for(const [c, list] of this.liveNew) if(list.some(a=>a.uid===uid)) return {cell:c, uid};
      return null;
    }
    try{
      const r=await Engine.call('ori',{key:hit.refKey, model:hit.model||''});
      if(r && r.refCell && r.createdBy && r.refIndex!=null)
        return {cell:r.refCell, origin:r.createdBy, refr:r.refIndex|0, plugins:r.cellPlugins||null};
    }catch(_){ }
    return null;
  },

  /** `refOfHit` for many at once, in their order (null: one that cannot be edited). */
  async refsOfHits(hits){
    const out=new Array(hits.length).fill(null), ask=[];
    hits.forEach((h, i)=>{
      const key=String(h.refKey||'').toLowerCase();
      if(key.startsWith('new:')){
        const uid=key.slice(4);
        for(const [c, list] of this.liveNew) if(list.some(a=>a.uid===uid)) out[i]={cell:c, uid};
      }else ask.push(i);
    });
    if(!ask.length) return out;
    let named=null;
    /* WGTB (`editor_ref_names`): `names` [found, cell, origin, refr] a row per key asked,
       `plugins` [row, plugin] - back into [{cell, origin, refr, plugins} | null]. */
    try{
      const tb=unpackTables(await Engine.bytes('editor_ref_names', {keys:ask.map(i=>String(hits[i].refKey))}));
      named=(tb.names||[]).map(([found,cell,origin,refr])=>found? {cell, origin, refr, plugins:[]} : null);
      for(const [row,p] of tb.plugins||[]) if(named[row]) named[row].plugins.push(p);
    }catch(_){ }
    if(Array.isArray(named) && named.length===ask.length){
      ask.forEach((i, j)=>{ const r=named[j]; if(r && r.cell && r.origin && r.refr!=null) out[i]={cell:r.cell, origin:r.origin, refr:r.refr|0, plugins:r.plugins||null}; });
      return out;
    }
    // An engine without it: one at a time, eight together.
    for(let k=0;k<ask.length;k+=8){
      const part=ask.slice(k, k+8);
      const got=await Promise.all(part.map(i=>this.refOfHit(hits[i])));
      part.forEach((i, j)=>{ out[i]=got[j]; });
    }
    return out;
  },

  /** Selects several objects at once (a box): in place of the selection, or added to it. */
  async selectHits(hits, add){
    const R=App.R;
    const CAP=5000;
    if(!add){ this._group=[]; this._sel=null; if(typeof Ori==='object' && Ori.el) Ori.el.hidden=true; }
    else if(!this._group.length && this._sel && this._sel.hit) this._group.push({hit:this._sel.hit, ref:this._sel.ref});
    const have=new Set(this._group.map(g=>String(g.hit.refKey).toLowerCase()));
    const want=hits.filter(h=>!have.has(String(h.refKey).toLowerCase())).slice(0, CAP);
    if(hits.length>CAP) toast('Only the first '+CAP+' objects in the box are selected','warn',3000);
    // Named by the engine in one answer (`editor_ref_names`): a box over an interior is
    // hundreds of objects, and asking `ori` about each took seconds.
    let skipped=0;
    const refs=await this.refsOfHits(want);
    refs.forEach((ref, j)=>{ if(ref) this._group.push({hit:want[j], ref}); else skipped++; });
    this.syncSel();
    if(R) R.setStaticHighlight(null);
    const n=this._group.length;
    toast(n? n+' selected'+(skipped? ' ('+skipped+' that cannot be edited left out)' : '')+' - Q for what to do with them, Esc to clear'
           : 'Nothing in the box','ok',2500);
    return n;
  },

  /** Queue changes to a reference (`[[path, value], ...]`), one after another; the dialog,
   *  when it shows that reference, and the render window follow. */
  async sendRef(ref, changes, opts){
    if(!changes.length) return true;
    if(!(opts && opts.noUndo)){
      // What it was, from the object as the render window has it, so Ctrl+Z puts it back.
      const prior=this.priorOf(ref, changes);
      if(prior){ this._undo.push({ref:Object.assign({}, ref), changes:changes.map(c=>c.slice()), prior}); this._redo=[]; }
      if(this._undo.length>200) this._undo.shift();
    }
    let v=null, ok=true;
    try{
      for(const [path, value] of changes)
        v=await this.ask(ref.uid? 'editNewSet' : 'editRefSet', Object.assign(this.refBody(ref), {path, value}));
    }catch(e){
      ok=false;
      toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',6000);
    }
    // A new reference dragged into the next exterior cell now belongs to that one.
    if(v && ref.uid && v.cell) ref.cell=v.cell;
    const same=this.refRec && this.dlg && !this.dlg.hidden && this.refKeyOf(this.refRec)===this.refKeyOf(ref);
    if(v && same) this.drawRef(v);
    // A dialog open on another reference keeps its own target: a transform must not move it.
    const dlgOpen=this.dlg && !this.dlg.hidden;
    if(!this.refRec || (!same && !dlgOpen)) this.refRec=Object.assign({}, ref);
    await this.refreshPending();
    return ok;
  },

  /** A position snapped to the grid (the world's coordinates, not the scene's: `off` is
   *  the scene's offset), on the axes `which` says - unchanged with Snap to Grid off. */
  snapPos(p, off, which, force){
    if(!(this.gridOn || force) || !(this.grid>0)) return p;
    const g=this.grid, all=this.snapAll!==false;   // CSSE's legacy mode: every axis of the result
    return p.map((v,i)=> (all || which[i])? Math.round((v+off[i])/g)*g-off[i] : v);
  },

  /** CSSE's snap sizes, stepped with Ctrl+wheel (the grid) and Ctrl+Shift+wheel (the angle). */
  GRID_STEPS:[8, 16, 32, 64, 128, 256, 512],
  ANGLE_STEPS:[5, 15, 30, 45, 90],
  /** The next step from `cur` in direction `dir` (+1 / -1): a value between steps goes to the
   *  nearest step that way, and the ends hold. */
  stepFrom(steps, cur, dir){
    if(dir>0) return steps.find(s=>s>cur) || steps[steps.length-1];
    return [...steps].reverse().find(s=>s<cur) || steps[0];
  },
  /** The wheel over the render window with Ctrl held, the Editor on: the snap size steps and
   *  the camera does not zoom (or move its pivot). Ctrl+Shift, or a turn in the middle of a
   *  drag, steps the angle; otherwise the grid. True when taken. */
  snapWheel(e){
    if(!this.on || !e.ctrlKey || !e.deltaY) return false;
    const R=(typeof App==='object')? App.R : null;
    if(!R || !R.cv || e.target!==R.cv) return false;
    const dir=e.deltaY<0? 1 : -1;
    const angle=e.shiftKey || (this._dragMode && String(this._dragMode).startsWith('turn'));
    if(angle){ this.angle=this.stepFrom(this.ANGLE_STEPS, this.angle, dir); toast('Angle: '+this.angle,'ok',1200); }
    else{ this.grid=this.stepFrom(this.GRID_STEPS, this.grid, dir); toast('Grid: '+this.grid,'ok',1200); }
    this.savePrefs();
    if(typeof WgUI==='object' && WgUI.refresh) WgUI.refresh();
    return true;
  },

  /** The values a change to a reference replaces, read off the object the render window
   *  drew (its selection, or one of Ctrl+click's) - or null when it is not on screen. */
  priorOf(ref, changes){
    const key=this.refKeyOf(ref).toLowerCase();
    const picks=[this._sel, ...(this._group||[])].filter(Boolean);
    const g=picks.find(x=>x.ref && this.refKeyOf(x.ref).toLowerCase()===key);
    const h=g && g.hit;
    if(!h) return null;
    const was={translation:h.wpos? h.wpos.slice() : null, rotation:(h.rot||[0,0,0]).slice(), scale:h.scale||1, deleted:false};
    const out=[];
    for(const [path] of changes){
      if(!(path in was) || was[path]==null) return null;
      out.push([path, was[path]]);
    }
    return out;
  },

  /** Ctrl+Z: the last change to a reference made here, taken back. */
  async undo(){
    if(this.links().editUndo) return this.poolStep('editUndo');
    const u=this._undo.pop();
    if(!u) return toast('Nothing to undo','warn',1500);
    this._redo.push(u);
    await this.sendRef(u.ref, u.prior, {noUndo:true});
    toast('Undone: '+u.changes.map(c=>this.REF_LABELS[c[0]]||c[0]).join(', ').toLowerCase(),'ok',1800);
  },
  /** Ctrl+Y: what Ctrl+Z took back, made again. */
  async redo(){
    if(this.links().editRedo) return this.poolStep('editRedo');
    const u=this._redo.pop();
    if(!u) return toast('Nothing to redo','warn',1500);
    this._undo.push(u);
    await this.sendRef(u.ref, u.changes, {noUndo:true});
    toast('Redone','ok',1500);
  },

  /** Ctrl+Z / Ctrl+Y as one history for everything the Editor changes: the patch pool
   *  steps back or forward (Wraithguard keeps the history, `editUndo` / `editRedo`), and
   *  what is open here is read again - the render window's objects, the dialog, the path
   *  grid, the topic. */
  async poolStep(link){
    let r;
    try{ r=await this.ask(link, {}); }
    catch(e){ return toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',5000); }
    const hist={undo:r.undo|0, redo:r.redo|0};
    this._hist=hist;
    if(!r.done){ toast(link==='editUndo'? 'Nothing to undo' : 'Nothing to redo','warn',1500); if(typeof WgUI==='object') WgUI.refresh(); return r; }
    await this.refreshPending();
    await this.rereadViews(true);
    const what=(r.what||[]);
    toast((link==='editUndo'? 'Undone' : 'Redone')+(what.length? ': '+what.slice(0,3).join(', ')+(what.length>3? ' and '+(what.length-3)+' more' : '') : ''),'ok',2500);
    this._hist=hist;            // refreshPending forgets it: a change elsewhere is undoable
    if(typeof WgUI==='object') WgUI.refresh();
    return r;
  },

  /** The open views read again from the pool: the record or reference dialog, the path
   *  grid, the topic. `force`: the dialog too while something in it has the focus (an
   *  undo asked for it; a change from elsewhere does not take a field from under the
   *  cursor - the dialog says it is out of date instead). */
  async rereadViews(force){
    const dlgOpen=this.dlg && !this.dlg.hidden;
    const typing=dlgOpen && document.activeElement && this.dlg.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if(dlgOpen && typing && !force){
      const t=this.dlg.querySelector('#edDlgTitle');
      if(t && !t.querySelector('.edStale')) t.insertAdjacentHTML('beforeend', ' <span class="edStale from" title="The pool changed elsewhere (the Patch Builder, an undo): open it again to see it">changed elsewhere</span>');
    }else if(dlgOpen && this.refRec) await this.openRef(this.refRec);
    else if(dlgOpen && this.record) await this.openRecord(this.record.tag, this.record.id, this.record.plugins);
    if(typeof WgPath==='object' && WgPath.on) await WgPath.load();
    if(this.dial && !this.dial.hidden && this._dialSel) await this.openTopic(this._dialSel);
  },

  /** One selected reference as the clipboard keeps it: its record, turn, size and world position. */
  clipItem(g){
    const rec=this.selectedRecord(g);
    if(!rec.tag) return null;
    return {tag:rec.tag, id:rec.id, model:rec.model, rotation:(g.hit.rot||[0,0,0]).slice(), scale:g.hit.scale||1,
            world:g.hit.wpos? g.hit.wpos.slice() : null};
  },

  /** The references Ctrl+C / Ctrl+X / Ctrl+D act on: the Ctrl+click group or box, else the one selected. */
  clipTargets(){ return this.group().length>1? this.group() : (this.selected()? [this.selected()] : []); },

  /** Fills the clipboard from the selection. `_clip` is the first one copied, and `items` (when
   *  there are several) all of them, in the order picked. False (and said) when a record is not known. */
  takeClip(targets){
    const items=targets.map(g=>this.clipItem(g));
    if(items.some(i=>!i)) return toast('The selected object\'s record is not known yet','warn',2500), false;
    this._clip=Object.assign({}, items[0]);
    if(items.length>1) this._clip.items=items;
    return true;
  },

  /** Ctrl+C, as the Construction Set's: every selected reference (a Ctrl+click group or a box,
   *  else the one selected) goes on the clipboard. */
  copySel(){
    const targets=this.clipTargets();
    if(!targets.length) return false;
    if(!this.takeClip(targets)) return true;
    const n=targets.length;
    toast('Copied '+(n>1? n+' objects' : this._clip.id)+' - Ctrl+V places '+(n>1? 'them' : 'it')+' in front of the camera'+(n>1? ', Ctrl+Shift+V only the first' : ''),'ok',2500);
    return true;
  },

  /** Why the Construction Set will not delete a reference (null when it will): a door's or a
   *  travel service's marker, or a blocked reference. A new one (the patch's own) is only taken back. */
  async whyNotDelete(sel, rec){
    if(sel.ref.uid) return null;
    const base=String(rec && rec.id || '').toLowerCase();
    if(base==='doormarker' || base==='travelmarker') return 'A '+(base==='doormarker'? 'door' : 'travel')+' marker goes with its '+(base==='doormarker'? 'door\'s teleport' : 'owner\'s travel service')+': change that instead (the Construction Set will not delete the marker)';
    try{
      const v=await this.ask('editRef', this.refBody(sel.ref));
      const b=(v && v.fields || []).find(f=>f.path==='blocked');
      if(b && +b.value) return 'This reference is blocked: take the Blocked flag off in its dialog first (the Construction Set will not delete a blocked reference)';
    }catch(_){ /* not read: the delete goes ahead, as before */ }
    return null;
  },

  /** Ctrl+X, as the Construction Set's: copy, then delete the selected references - except door
   *  markers, travel markers and blocked references, which it refuses (said, and left where they are;
   *  they are still on the clipboard). The rest go as one change when Wraithguard can. */
  async cutSel(){
    const targets=this.clipTargets();
    if(!targets.length) return false;
    if(!this.takeClip(targets)) return true;
    const go=[], refused=[];
    for(const g of targets){
      const why=await this.whyNotDelete(g, this.selectedRecord(g));
      if(why) refused.push(why); else go.push(g);
    }
    const olds=go.filter(g=>!g.ref.uid), news=go.filter(g=>g.ref.uid);
    if(olds.length) await this.sendRefs(olds.map(g=>[g.ref, [['deleted', true]]]));
    for(const g of news){ this.refRec=Object.assign({}, g.ref); await this.refChange('editRefRevert', {}); }
    if(go.length){ this._group=[]; this._sel=null; this.syncSel(); }
    if(refused.length) toast(refused[0]+(refused.length>1? ' ('+refused.length+' kept)' : ''),'err',6000);
    else toast('Cut '+go.length+' - Ctrl+V places '+(go.length>1? 'them' : 'it')+' in front of the camera','ok',2500);
    return true;
  },

  /** The point "in front of the camera": where the view's centre ray meets the scene (an object, or
   *  the ground) - else the view's pivot, which is the distance (`cam.dist`) along that ray the
   *  Editor's other placements fall back to (`placePoint`). `[clientX, clientY]` of the centre. */
  frontSpot(){
    const R=App.R, r=R && R.cv && R.cv.getBoundingClientRect? R.cv.getBoundingClientRect() : null;
    return r? [(r.left+r.right)/2, (r.top+r.bottom)/2] : [null, null];
  },

  /** Ctrl+V, as the Construction Set's: new references of everything copied, in front of the
   *  camera (the first copied at the point `frontSpot` gives, snapped as any placement is, the rest
   *  by their offsets from it), turned as the originals were; the new ones become the selection.
   *  `mode`: 'all' (the default), 'first' (Ctrl+Shift+V: only the first copied), and the Quick
   *  Menu's 'here' (where they were copied from, not snapped) and 'pointer' (the first at the
   *  pointer, or `at`, the Quick Menu's own place). */
  async paste(mode, at){
    const c=this._clip; if(!c) return toast('Nothing copied (select an object, Ctrl+C)','warn',2500);
    mode=mode||'all';
    const items= mode==='first'? [c] : (c.items && c.items.length>1? c.items : [c]);
    const here=mode==='here';
    let cx=null, cy=null;
    if(mode==='pointer'){
      const pt=at||this._pointer, R=App.R;
      const over=pt && R && R.cv && R.cv.getBoundingClientRect && (r=>pt[0]>=r.left && pt[0]<=r.right && pt[1]>=r.top && pt[1]<=r.bottom)(R.cv.getBoundingClientRect());
      if(over){ cx=pt[0]; cy=pt[1]; }
    }else if(!here) [cx, cy]=this.frontSpot();
    if(c.items && c.items.length>1) return this.placeGroup(items, cx, cy, here);
    const v=await this.placeAt(c, cx, cy, here && c.world? c.world.slice() : null, c.rotation);
    if(v && c.scale!==1) await this.sendRef({cell:v.cell, uid:v.uid}, [['scale', c.scale]], {noUndo:true});
    return v;
  },

  /** Ctrl+D, as the Construction Set's: copy, then paste the first - the first selected
   *  reference, in front of the camera. (The Quick Menu's and the toolbar's Duplicate is the
   *  Editor's own: on top of the original.) */
  async duplicateSel(){
    const targets=this.clipTargets();
    if(!targets.length) return false;
    if(!this.takeClip(targets)) return true;
    await this.paste('first');
    return true;
  },

  /** The Quick Menu's Duplicate with several selected: each one's copy on top of it (the group
   *  pasted in place). */
  async duplicateGroup(){
    const group=this.group();
    const items=group.map(g=>this.clipItem(g)).filter(Boolean);
    if(!items.length) return toast('The selected object\'s record is not known yet','warn',2500), true;
    await this.placeGroup(items, null, null, true);
    return true;
  },

  /** New references for `items` (`clipItem`s), as one change (`editPlaceMany`): the first
   *  where a single paste would put it (at the point given, or snapped to the grid) and the
   *  rest by the same offsets from it - or, `inPlace`, each where it stands. An exterior
   *  reference goes to the cell its position falls in. The new references become the
   *  selection. Without `editPlaceMany` they are placed one by one (one undo step each). */
  async placeGroup(items, clientX, clientY, inPlace){
    if(!this.canEdit()) return toast('Placing needs the Editor open on an OpenMW setup (see Messages)','warn',5000);
    const sel=App.cellSel; if(!sel) return toast('Open a cell first','warn',3000);
    const first=items[0].world||[0,0,0];
    let d=[0,0,0];
    if(!inPlace){
      const at=this.placePoint(clientX, clientY);
      if(!at) return toast('Open a cell first','warn',3000);
      if(this.gridOn && this.grid>0) at.world=at.world.map((v,i)=> i<2? Math.round(v/this.grid)*this.grid : v);
      d=[0,1,2].map(k=>at.world[k]-first[k]);
    }
    const spots=items.map(i=>{ const w=i.world||first; return [w[0]+d[0], w[1]+d[1], w[2]+d[2]]; });
    // The cells they land in, each made ready (a square with no cell record gets the patch's own).
    const args=[], cells=new Map();
    spots.forEach(w=>{
      const a= sel.kind==='int'? 'int:'+sel.name : Math.floor(w[0]/CELL)+','+Math.floor(w[1]/CELL);
      if(!args.includes(a)) args.push(a);
    });
    for(const a of args){
      const c=await this.cellFor(a);
      if(!c) return;
      cells.set(a, c);
    }
    for(const i of items){ if(i.model) CellData.models.set(String(i.id).toLowerCase(), i.model); }
    await this.actorsFor(items.map(i=>i.id));
    const entry=cells.get(args[0]).refCell;
    let placed;
    if(this.links().editPlaceMany){
      try{
        const r=await this.ask('editPlaceMany', {cell:entry, items:items.map((i, k)=>({tag:i.tag, id:i.id, translation:spots[k], rotation:i.rotation, scale:i.scale}))});
        placed=(r.placed||[]).map(n=>({cell:n.cell, uid:n.uid}));
      }catch(e){ return toast(String(e.message||e).replace(/^Wraithguard answered 400:\s*/,''),'err',6000); }
    }else{
      placed=[];
      for(let k=0;k<items.length;k++){
        const v=await this.placeAt(items[k], null, null, spots[k], items[k].rotation);
        if(!v) continue;
        if(items[k].scale!==1) await this.sendRef({cell:v.cell, uid:v.uid}, [['scale', items[k].scale]], {noUndo:true});
        placed.push({cell:v.cell, uid:v.uid});
      }
    }
    await this.refreshPending();
    this.selectNew(placed);
    toast(placed.length+' placed','ok',2000);
    return placed;
  },

  /** The new references (`[{cell, uid}]`) made the selection - as soon as the render window
   *  has drawn them (`reselect` finishes it after the scene is drawn again). */
  selectNew(refs){
    this._wantSel=refs&&refs.length? refs.slice() : null;
    this.takeWanted();
  },
  takeWanted(){
    const want=this._wantSel, R=App.R; if(!want || !R) return;
    const byKey=new Map((R.pickables||[]).map(p=>[String(p.refKey||'').toLowerCase(), p]));
    const found=[];
    for(const ref of want){ const hit=byKey.get(this.refKeyOf(ref).toLowerCase()); if(hit) found.push({hit, ref}); }
    if(!found.length) return;   // not drawn yet: tried again after the next draw
    this._wantSel=null;
    if(found.length===1){ this._group=[]; this._sel=found[0]; }
    else{ this._group=found; this._sel=found[found.length-1]; }
    this.syncSel();
  },

  /** D: let go of the selection (the one picked and the Ctrl+click group). */
  deselect(){
    this._group=[]; this._sel=null;
    this.syncSel();
    if(App.R && App.R.setStaticHighlight) App.R.setStaticHighlight(null);
    return true;
  },

  /** T: the camera looks straight down at the selection (the middle of several) from close
   *  above - near enough to fill the view with it, as C frames it from the side. */
  viewTop(){
    const items=this.transformTargets(), R=App.R;
    if(!items.length || !R || !R.cam) return false;
    const lo=[1e9,1e9,1e9], hi=[-1e9,-1e9,-1e9];
    for(const g of items){
      const h=g.hit, a=h.aabb;
      const b=a && a.x0!=null? [a.x0,a.y0,a.z0,a.x1,a.y1,a.z1] : [h.m[3],h.m[7],h.m[11],h.m[3],h.m[7],h.m[11]];
      for(let i=0;i<3;i++){ lo[i]=Math.min(lo[i],b[i]); hi[i]=Math.max(hi[i],b[i+3]); }
    }
    const c=R.cam, size=Math.max(hi[0]-lo[0], hi[1]-lo[1], 64);
    c.tx=(lo[0]+hi[0])/2; c.ty=(lo[1]+hi[1])/2; c.tz=(lo[2]+hi[2])/2;
    c.el=1.553;                                   // the camera's own top stop: straight down
    c.dist=Math.min(Math.max(size*1.6, 300), 12000);
    c.vs=1;
    if(R._turn){ R._turn.az=0; R._turn.el=0; }
    R.dirty=true;
    return true;
  },

  /** The arrows: the camera half a cell (4096 units) along the world's x or y - the
   *  Construction Set's, the world's axes whichever way the camera faces. Only when the
   *  render window has the keyboard (nothing focused but the page or the canvas). */
  CAM_STEP:4096,
  camStep(e, K){
    const dir=K('camLeft')? [-1,0] : K('camRight')? [1,0] : K('camUp')? [0,1] : K('camDown')? [0,-1] : null;
    if(!dir) return false;
    const R=App.R, ae=document.activeElement;
    if(!R || !R.cam) return false;
    if(ae && ae!==document.body && ae.tagName!=='CANVAS') return false;
    if(this.qm && !this.qm.hidden) return false;
    R.cam.tx+=dir[0]*this.CAM_STEP; R.cam.ty+=dir[1]*this.CAM_STEP;
    R.dirty=true;
    return true;
  },

  /** C: the view's pivot onto the selected object, so the camera turns about it. */
  centreOnSel(){
    const sel=this.selected(), R=App.R;
    if(!sel || !R || !R.cam) return false;
    const m=sel.hit.m;
    R.cam.tx=m[3]; R.cam.ty=m[7]; R.cam.tz=m[11];
    R.dirty=true;
    return true;
  },

  /** The surface under the pointer, leaving out `self`: `{p, n}` in the scene's
   *  coordinates, its normal from the hits a few pixels either side (an object's faces
   *  carry none the picker returns), or the ground's from its slope. */
  surfaceUnder(x, y, self){
    const R=App.R; if(!R) return null;
    const all=R.pickables;
    const at=(cx, cy)=>{
      let s=null;
      try{ R.pickables=(all||[]).filter(o=>o!==self); s=R.surfaceAt? R.surfaceAt(cx, cy) : null; }
      finally{ R.pickables=all; }
      const g=R.groundAt? R.groundAt(cx, cy) : null;
      const gp=g? [g[0], g[1], (g.length>2 && g[2]!=null)? g[2] : (R.groundZ? R.groundZ(g[0], g[1]) : 0)] : null;
      if(s && s.p){
        if(!gp) return s.p;
        const eye=R.cameraEye? R.cameraEye() : [0,0,0];
        const d=q=>Math.hypot(q[0]-eye[0], q[1]-eye[1], q[2]-eye[2]);
        return d(s.p)<=d(gp)? s.p : gp;
      }
      return gp;
    };
    const p=at(x, y); if(!p) return null;
    const a=at(x+3, y), b=at(x, y+3);
    let n=[0,0,1];
    if(a && b){
      const u=[a[0]-p[0], a[1]-p[1], a[2]-p[2]], v=[b[0]-p[0], b[1]-p[1], b[2]-p[2]];
      const c=[u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
      const L=Math.hypot(c[0], c[1], c[2]);
      if(L>1e-6){ n=c.map(q=>q/L); if(n[2]<0) n=n.map(q=>-q); }
    }
    return {p, n};
  },

  /** The object's lowest vertices in world (scene) space: every vertex within 1 unit of the
   *  lowest, as `[x, y, z]` (the Construction Set's "feet"). Walks the drawn parts' vertex
   *  arrays through the instance matrix, so rotation and scale count. An animated part is
   *  taken in its rest pose. Empty for an object with no geometry. At most `cap` are kept
   *  (every n-th), the lowest first. */
  feet(hit, cap){
    const m=hit.m, parts=hit.parts;
    if(!m || !parts) return [];
    let lo=Infinity;
    const z=(V, q)=>m[8]*V[q]+m[9]*V[q+1]+m[10]*V[q+2]+m[11];
    for(const part of parts){
      const V=part && part.pos; if(!V) continue;
      for(let q=0; q+2<V.length; q+=3){ const w=z(V, q); if(w<lo) lo=w; }
    }
    if(!isFinite(lo)) return [];
    const seen=new Set(), out=[];
    for(const part of parts){
      const V=part && part.pos; if(!V) continue;
      for(let q=0; q+2<V.length; q+=3){
        const w=z(V, q);
        if(w>lo+1) continue;
        const x=m[0]*V[q]+m[1]*V[q+1]+m[2]*V[q+2]+m[3], y=m[4]*V[q]+m[5]*V[q+1]+m[6]*V[q+2]+m[7];
        const k=Math.round(x*100)+','+Math.round(y*100)+','+Math.round(w*100);
        if(seen.has(k)) continue;
        seen.add(k); out.push([x, y, w]);
      }
    }
    if(cap && out.length>cap){
      out.sort((a, b)=>a[2]-b[2]);
      const step=out.length/cap, pick=[];
      for(let n=0; n<cap; n++) pick.push(out[Math.floor(n*step)]);
      return pick;
    }
    return out;
  },

  /** How far up (negative: down) the Construction Set's F would move `hit`, or null for
   *  "stays where it is". From each foot vertex a ray goes straight down at everything but
   *  the object itself: a hit counts when it is 0.1 or more below; in an exterior the land
   *  under the vertex counts too, from either side (a sunk object is lifted). The smallest
   *  absolute distance over all vertices and both sources wins. With none, an exterior takes
   *  the land under the first foot vertex and an interior stays. (`cs-ghidra/archive/r26.md` 5) */
  dropDelta(hit, exterior){
    const R=App.R; if(!R) return null;
    const feet=this.feet(hit, 512);
    if(!feet.length) return null;
    const land=(exterior && typeof R.groundZ==='function')? R.groundZ : null;
    let best=null;
    const all=R.pickables, key=String(hit.refKey||'').toLowerCase();
    try{
      R.pickables=(all||[]).filter(o=>o!==hit && !(key && String(o.refKey||'').toLowerCase()===key));
      for(const f of feet){
        const h=R.pickRay(f, [0,0,-1]);
        if(h && h.t>=0.1 && (best==null || h.t<Math.abs(best))) best=-h.t;
        if(land){
          const g=land(f[0], f[1]);
          if(g!=null && isFinite(g)){ const d=g-f[2]; if(best==null || Math.abs(d)<Math.abs(best)) best=d; }
        }
      }
    }finally{ R.pickables=all; }
    if(best==null && land){ const g=land(feet[0][0], feet[0][1]); if(g!=null && isFinite(g)) best=g-feet[0][2]; }
    return best;
  },

  /** F: the selection dropped onto the ground or the object under it, its lowest vertices
   *  on the surface (the Construction Set's "drop to ground"): z only, every selected
   *  object. `items` (`[{hit, ref}]`) overrides the selection. */
  drop(items){
    const R=App.R;
    if(!R) return false;
    let list=items;
    if(!list){ const g=this.group(); list=g.length? g : (this.selected()? [this.selected()] : []); }
    if(!list.length) return false;
    const sc=App._scene||{}, exterior=!(sc.centre && sc.centre.kind==='int');
    // All the distances first, against the scene as it stands, then the moves.
    const todo=[];
    for(const it of list){
      const d=this.dropDelta(it.hit, exterior);
      if(d!=null && Math.abs(d)>1e-6) todo.push([it, d]);
    }
    if(!todo.length){ toast('Nothing under it to drop onto','warn',3000); return true; }
    for(const [it, d] of todo){
      const w=it.hit.wpos;
      this.sendRef(it.ref, [['translation', [w[0], w[1], w[2]+d]]]);
    }
    return true;
  },
});
// Before the camera's own wheel handler (on the canvas) sees it.
if(typeof window==='object' && window.addEventListener)
  window.addEventListener('wheel', e=>{ if(WgEditor.snapWheel(e)){ e.preventDefault(); e.stopImmediatePropagation(); } }, {capture:true, passive:false});
