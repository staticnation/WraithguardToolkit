/* =====================================================================================
   Wraithguard: path grid editing in the render window (the Editor's "Path grid" mode).

   The Construction Set's path grid mode, over the loaded cells: each cell's PGRD points
   drawn with their links, and edited where they stand.

   The Construction Set's own bindings (from its executable, in this order):
     Click a point            select it (the old one lets go); click elsewhere: deselect
     Ctrl+click a point       link it to the selected point, or unlink the two; the selected
                              point stays the one it was
     Drag a point             move it, the links following (X or Y held: along that axis;
                              Z held: up and down; the grid snap applies)
     Right-click the ground   a new point on the surface under the pointer (with nothing there,
                              500 units out along the view), not linked to anything, and
                              selected. A right-DRAG still orbits the camera
     Delete                   delete the selected point and its links (Shift+Delete: nothing)
     F11                      Fix invalid points in the cell's grid (`fixInvalid`): below the
                              land is raised to it + 5 (the land at or under the sea: gone),
                              a sea point gone, an interior's below its water gone, an exact
                              duplicate gone, a point with no links gone

   Wraithguard's own extras (the Editor's, not the Construction Set's):
     Shift+click a point      add it to the selection (and again: take it out)
     Alt while dragging       the point onto the surface under the pointer
     Shift+click the ground   a new point there, linked to the one selected
     Ctrl+drag from a point   a connection dragged out (OpenMW-CS's way): let go on a point
                              to link the two (again: unlink), on the ground for a new point
                              there, linked
     Drag on the ground       a box: the points inside it selected (Shift: added), in a
                              path from the first so J joins them in a sensible chain
     J / U                    link the selected points in a chain / unlink them
     Backspace                delete, as Delete does
     Ctrl+Z / Ctrl+Y          undo / redo (path grid changes only, while the mode is on)
     (right-click the button) points from the navmesh: one per walkable polygon of the
                              cell on screen, linked as the mesh joins them
     Esc                      let the selection go; again, leave the mode

   Every change queues the cell's whole path grid in Wraithguard's patch pool
   (`editPathgridSet`; `EditorSession.set_pathgrid`), a cell without one getting the
   patch's own. Points are kept in world units here; an exterior's go to the record
   relative to its cell's south-west corner, as the record holds them. A link joins two
   points of one cell's grid. With the navmesh overlay on (Tools), the navigator's mesh
   is under the grid to place it by.
   ===================================================================================== */
const WgPath={
  on:false,
  grids:new Map(),     // spec -> {spec, grid, base:[x,y], pts:[[x,y,z] world], edges:[[a,b]], queued, plugins}
  sel:[],              // [{spec, i}]
  undoStack:[], redoStack:[],
  PICK_PX:12,

  E(){ return WgEditor; },
  origin(){ const s=App._scene; return (s && s.origin)? s.origin : [0,0]; },
  specs(){ return (typeof WgTools==='object')? WgTools.specs() : []; },

  async toggle(){ return this.on? this.stop() : this.start(); },

  async start(){
    const E=this.E();
    if(!E.canEdit()) return toast('Path grid editing needs the Editor open on an OpenMW setup (see Messages)','warn',5000);
    if(!App.R) return;
    this.on=true; this.sel=[]; this.undoStack=[]; this.redoStack=[];
    this.hook();
    this.button();
    await this.load();
    toast('Path grid (as the Construction Set): click a point to select, drag to move (X / Y / Z held), right-click the ground to add, Ctrl+click to link or unlink, Delete. Wraithguard\'s own: Shift+click the ground (add and link), Ctrl+drag, box select, J / U (Keys lists them)','ok',7000);
  },

  stop(){
    this.on=false; this.sel=[];
    if(App.R) App.R.setOverlay('pgedit',null);
    this.button();
  },

  /** Clicks in the render window go to the mode while it is on. */
  hook(){
    const R=App.R; if(!R || R._wgPathHooked===R.onPick) return;
    const prev=R.onPick;
    R.onPick=(hit,e)=>{ if(this.on && e) return this.click(e); if(prev) prev(hit,e); };
    R._wgPathHooked=R.onPick;
  },

  button(){
    const b=document.getElementById('edPathBtn');
    if(b) b.classList.toggle('pri', this.on);
  },

  /** Every loaded cell's grid, as the patch would write it. */
  async load(){
    const E=this.E(), specs=this.specs();
    // A newer load (the cells changed again while this one waited) wins: its grids
    // are the loaded cells', this one's are not.
    const turn=this._loadN=(this._loadN||0)+1;
    this.grids.clear(); this.sel=[];
    this.draw();
    const got=new Map();
    for(const spec of specs){
      try{ got.set(spec, await E.ask('editPathgrid', {cell:spec})); }
      catch(e){ if(turn===this._loadN) toast(String(e.message||e),'err',4000); }
      if(turn!==this._loadN) return;
    }
    this.grids.clear();
    for(const [spec, v] of got) this.take(spec, v);
    this.draw();
  },

  /** A view from Wraithguard (`pathgrid_view`) kept in world units. */
  take(spec, v){
    const base= v.grid? [v.grid[0]*CELL, v.grid[1]*CELL] : [0,0];
    this.grids.set(spec, {spec, grid:v.grid||null, base, queued:!!v.queued, plugins:v.plugins||[],
      pts:(v.points||[]).map(p=>[p[0]+base[0], p[1]+base[1], p[2]]), edges:(v.edges||[]).map(e=>[e[0],e[1]])});
  },

  /** The loaded cell a world position falls in (an interior: the one interior). */
  cellAt(p){
    for(const g of this.grids.values()){
      if(!g.grid) return g;
      if(p[0]>=g.base[0] && p[0]<g.base[0]+CELL && p[1]>=g.base[1] && p[1]<g.base[1]+CELL) return g;
    }
    return null;
  },

  /** The point nearest the pointer on screen, within PICK_PX: `{spec, i}` or null. */
  pointAt(x, y){
    const proj=this.E().projector(); if(!proj) return null;
    const o=this.origin();
    let best=null, bd=this.PICK_PX;
    for(const g of this.grids.values()){
      g.pts.forEach((p,i)=>{
        const s=proj([p[0]-o[0], p[1]-o[1], p[2]]); if(!s) return;
        const d=Math.hypot(s[0]-x, s[1]-y);
        if(d<bd){ bd=d; best={spec:g.spec, i}; }
      });
    }
    return best;
  },

  isSel(spec, i){ return this.sel.some(s=>s.spec===spec && s.i===i); },

  draw(){
    const R=App.R; if(!R) return;
    if(!this.on){ R.setOverlay('pgedit',null); return; }
    const o=this.origin(), L=new OvlLines();
    const at=p=>[p[0]-o[0], p[1]-o[1], p[2]+10];
    for(const g of this.grids.values()){
      const has=new Set(g.edges.map(e=>e[0]+':'+e[1]));
      for(const [a,b] of g.edges){
        if(!g.pts[a] || !g.pts[b]) continue;
        const both=has.has(b+':'+a);
        if(both && a>b) continue;              // a two-way link once
        L.seg(at(g.pts[a]), at(g.pts[b]), both? (g.queued? [0.45,1,0.6] : [0.3,0.9,1]) : [1,0.55,0.2]);
      }
      g.pts.forEach((p,i)=>{
        const sel=this.isSel(g.spec,i);
        L.cross(at(p), sel? 22 : 14, sel? [1,1,1] : [1,0.9,0.3]);
        if(sel) L.circle(at(p), 26, [1,1,1], 'z', 16);
      });
    }
    // The connection being dragged out.
    if(this._rubber){ const [a,b]=this._rubber; L.seg(at(a), at(b), [1,1,1]); L.circle(at(b), 18, [1,1,1], 'z', 12); }
    R.setOverlay('pgedit', L, {xray:true});
    R.dirty=true;
  },

  snapshot(spec){
    const g=this.grids.get(spec);
    return {spec, pts:g.pts.map(p=>p.slice()), edges:g.edges.map(e=>e.slice())};
  },
  /** Before a change: what undo puts back. */
  remember(spec){ this.undoStack.push(this.snapshot(spec)); if(this.undoStack.length>200) this.undoStack.shift(); this.redoStack=[]; },

  async restore(from, to){
    const s=from.pop(); if(!s) return toast('Nothing to '+(from===this.undoStack? 'undo' : 'redo'),'ok',1500);
    to.push(this.snapshot(s.spec));
    const g=this.grids.get(s.spec); if(!g) return;
    g.pts=s.pts; g.edges=s.edges; this.sel=[];
    await this.send(s.spec);
  },

  /** The cell's grid to the pool; Wraithguard's answer is what is drawn after. */
  async send(spec){
    const g=this.grids.get(spec); if(!g) return;
    const body={cell:spec, points:g.pts.map(p=>[Math.round(p[0]-g.base[0]), Math.round(p[1]-g.base[1]), Math.round(p[2])]), edges:g.edges};
    this.draw();
    try{
      this.take(spec, await this.E().ask('editPathgridSet', body));
      this.E().refreshPending();
    }catch(e){ toast(String(e.message||e),'err',5000); }
    this.draw();
  },

  link(g, a, b, on){
    g.edges=g.edges.filter(e=>!((e[0]===a && e[1]===b) || (e[0]===b && e[1]===a)));
    if(on){ g.edges.push([a,b]); g.edges.push([b,a]); }
  },
  linked(g, a, b){ return g.edges.some(e=>(e[0]===a && e[1]===b) || (e[0]===b && e[1]===a)); },

  /** A still click in the render window. */
  async click(e){
    const hit=this.pointAt(e.clientX, e.clientY);
    if(hit && (e.ctrlKey||e.metaKey)){
      const last=this.sel[this.sel.length-1];
      if(!last) return;                  // nothing selected: nothing (as the Construction Set)
      if(last.spec!==hit.spec) return toast('A link joins two points of one cell\'s path grid','warn',3000);
      if(last.i===hit.i) return;
      const g=this.grids.get(hit.spec);
      this.remember(hit.spec);
      this.link(g, last.i, hit.i, !this.linked(g, last.i, hit.i));
      return this.send(hit.spec);          // the selected point stays the one it was (as the Construction Set)
    }
    if(hit){
      if(e.shiftKey){ if(this.isSel(hit.spec,hit.i)) this.sel=this.sel.filter(s=>!(s.spec===hit.spec && s.i===hit.i)); else this.sel.push(hit); }
      else this.sel=[hit];
      return this.draw();
    }
    if(e.shiftKey) return this.add(e.clientX, e.clientY);
    this.sel=[]; this.draw();
  },

  /** The right button on the ground, as the Construction Set's: a point at the surface under
   *  the pointer (500 units out along the view with none), not linked, and selected. */
  rightClick(e){ return this.add(e.clientX, e.clientY, {link:false, ray:500}); },

  /** The surface (an object's or the ground's, the nearer) under the pointer, else `far`
   *  units out along the view ray: `{local, world}` or null. */
  surfaceOr(x, y, far){
    const R=App.R, sc=App._scene; if(!R || !sc || !sc.origin) return null;
    const s=R.surfaceAt? R.surfaceAt(x, y) : null, g=R.groundAt? R.groundAt(x, y) : null;
    const eye=R.cameraEye? R.cameraEye() : (R.rayAt? R.rayAt(x, y).eye : [0,0,0]);
    const d=q=>q? Math.hypot(q[0]-eye[0], q[1]-eye[1], q[2]-eye[2]) : Infinity;
    let p=(s && s.p && d(s.p)<=d(g))? s.p : g;
    if(!p){ const r=R.rayAt(x, y); p=[r.eye[0]+r.dir[0]*far, r.eye[1]+r.dir[1]*far, r.eye[2]+r.dir[2]*far]; }
    return {local:p.slice(), world:[p[0]+sc.origin[0], p[1]+sc.origin[1], p[2]]};
  },

  /** A new point on the surface under the pointer, linked to the one point selected
   *  (`opts.link` false: not linked; `opts.ray`: with no surface, that far along the view). */
  async add(x, y, opts){
    opts=opts||{};
    const E=this.E(), at=opts.ray? this.surfaceOr(x, y, opts.ray) : E.placePoint(x, y); if(!at) return;
    const o=this.origin();
    let w=at.world.slice();
    if(E.gridOn){ const s=E.snapPos([at.local[0], at.local[1], at.local[2]], [o[0],o[1],0], [true,true,false]); w=[s[0]+o[0], s[1]+o[1], s[2]]; }
    const g=this.cellAt(w);
    if(!g) return toast('That is outside the loaded cells','warn',2500);
    this.remember(g.spec);
    g.pts.push(w);
    const i=g.pts.length-1;
    const one=this.sel.length===1 && this.sel[0].spec===g.spec? this.sel[0].i : null;
    if(one!=null && opts.link!==false) this.link(g, one, i, true);
    this.sel=[{spec:g.spec, i}];
    await this.send(g.spec);
  },

  async remove(){
    if(!this.sel.length) return;
    const by=new Map();
    for(const s of this.sel){ if(!by.has(s.spec)) by.set(s.spec, new Set()); by.get(s.spec).add(s.i); }
    this.sel=[];
    for(const [spec, gone] of by){
      const g=this.grids.get(spec); if(!g) continue;
      this.remember(spec);
      const map=[]; let n=0;
      g.pts.forEach((_,i)=>{ map[i]= gone.has(i)? -1 : n++; });
      g.pts=g.pts.filter((_,i)=>!gone.has(i));
      g.edges=g.edges.filter(e=>map[e[0]]>=0 && map[e[1]]>=0).map(e=>[map[e[0]], map[e[1]]]);
      await this.send(spec);
    }
  },

  /** J: the selected points (one cell's) joined in the order picked; U: all their links
   *  to each other taken away. */
  async chain(on){
    const specs=new Set(this.sel.map(s=>s.spec));
    if(this.sel.length<2) return toast('Select two or more points first (Shift+click)','warn',2500);
    if(specs.size>1) return toast('A link joins two points of one cell\'s path grid','warn',3000);
    const spec=this.sel[0].spec, g=this.grids.get(spec);
    this.remember(spec);
    if(on){ for(let k=1;k<this.sel.length;k++) this.link(g, this.sel[k-1].i, this.sel[k].i, true); }
    else{ const ids=new Set(this.sel.map(s=>s.i)); g.edges=g.edges.filter(e=>!(ids.has(e[0]) && ids.has(e[1]))); }
    await this.send(spec);
  },

  /** The renderer's `onGrab` while the mode is on: a press on a point drags it. */
  grab(e){
    const R=App.R, E=this.E(); if(!R) return null;
    // The right button keeps orbiting; a press that stays still adds a point (the viewport's `orbit` grab).
    if(e.button===2) return {orbit:true, click:ev=>this.rightClick(ev)};
    const hit0=this.pointAt(e.clientX, e.clientY);
    if((e.ctrlKey || e.metaKey) && hit0) return this.connectDrag(e, hit0);
    if(!hit0 && !e.ctrlKey && !e.metaKey && !e.altKey) return this.boxDrag(e);
    if(e.ctrlKey || e.metaKey || e.shiftKey) return null;
    const hit=hit0; if(!hit) return null;
    const g=this.grids.get(hit.spec), o=this.origin();
    const p0=g.pts[hit.i].slice();
    const local=[p0[0]-o[0], p0[1]-o[1], p0[2]], off=[o[0], o[1], 0];
    const st={cur:local.slice(), moved:false, x0:e.clientX, y0:e.clientY, start:E.onPlane(R.rayAt(e.clientX,e.clientY), local[2])};
    if(!this.isSel(hit.spec, hit.i)) this.sel=[hit];
    return {
      move:ev=>{
        if(ev.altKey){
          const at=E.surfaceUnder(ev.clientX, ev.clientY, null); if(!at) return;
          st.cur=E.snapPos(at.p.slice(), off, [true,true,false]);
        }else if(E.held.has('z')){
          const ray=R.rayAt(ev.clientX,ev.clientY);
          const dist=Math.hypot(ray.eye[0]-local[0], ray.eye[1]-local[1], ray.eye[2]-local[2]);
          const H=(R.cv && R.cv.clientHeight)||800;
          const perPx=2*Math.tan((typeof curFovY==='function'? curFovY() : 0.84)/2)*dist/H;
          st.cur=[local[0], local[1], local[2]-(ev.clientY-st.y0)*perPx];
        }else{
          const p=E.onPlane(R.rayAt(ev.clientX,ev.clientY), local[2]);
          if(!p || !st.start) return;
          // X or Y held: only along that axis (as the Construction Set).
          const ax=E.held.has('x'), ay=E.held.has('y');
          const mx=(ay && !ax)? 0 : 1, my=(ax && !ay)? 0 : 1;
          st.cur=E.snapPos([local[0]+(p[0]-st.start[0])*mx, local[1]+(p[1]-st.start[1])*my, local[2]], off, [true,true,false]);
        }
        st.moved=true;
        g.pts[hit.i]=[st.cur[0]+o[0], st.cur[1]+o[1], st.cur[2]];
        this.draw();
      },
      end:()=>{
        if(!st.moved) return;
        g.pts[hit.i]=p0; this.remember(hit.spec);
        g.pts[hit.i]=[st.cur[0]+o[0], st.cur[1]+o[1], st.cur[2]];
        this.send(hit.spec);
      },
      cancel:()=>{ g.pts[hit.i]=p0; this.draw(); },
    };
  },

  /** Ctrl+drag from a point: a connection drawn to the pointer; on a point it links the
   *  two (or unlinks them, as Ctrl+click does), on the ground it makes a point there, linked. */
  connectDrag(e, from){
    const g=this.grids.get(from.spec);
    const a=g.pts[from.i];
    return {
      move:ev=>{
        const to=this.pointAt(ev.clientX, ev.clientY);
        let b;
        if(to && to.spec===from.spec){ b=this.grids.get(to.spec).pts[to.i]; }
        else{ const at=this.E().placePoint(ev.clientX, ev.clientY); if(!at) return; b=at.world; }
        this._rubber=[a, b];
        this.draw();
      },
      end:async ev=>{
        this._rubber=null;
        const to=this.pointAt(ev.clientX, ev.clientY);
        if(to){
          if(to.spec!==from.spec){ this.draw(); return toast('A link joins two points of one cell\'s path grid','warn',3000); }
          if(to.i===from.i){ this.draw(); return; }
          this.remember(from.spec);
          this.link(g, from.i, to.i, !this.linked(g, from.i, to.i));
          this.sel=[to];
          return this.send(from.spec);
        }
        // On the ground: a new point, linked to the one dragged from.
        this.sel=[from];
        await this.add(ev.clientX, ev.clientY);
      },
      cancel:()=>{ this._rubber=null; this.draw(); },
    };
  },

  /** A drag on the ground: a box on screen, the points inside it selected. */
  boxDrag(e){
    const R=App.R, host=R.cv.parentElement||document.body;
    const hr=host.getBoundingClientRect();
    const x0=e.clientX, y0=e.clientY, add=e.shiftKey;
    let div=null;
    const rect=ev=>({l:Math.min(x0,ev.clientX), t:Math.min(y0,ev.clientY), r:Math.max(x0,ev.clientX), b:Math.max(y0,ev.clientY)});
    return {
      move:ev=>{
        if(!div){
          div=document.createElement('div');
          Object.assign(div.style,{position:'absolute', zIndex:'6', pointerEvents:'none', border:'1px dashed #fff', background:'rgba(255,255,255,.08)'});
          host.appendChild(div);
        }
        const q=rect(ev);
        Object.assign(div.style,{left:(q.l-hr.left)+'px', top:(q.t-hr.top)+'px', width:(q.r-q.l)+'px', height:(q.b-q.t)+'px'});
      },
      end:ev=>{
        if(div) div.remove();
        const q=rect(ev), proj=this.E().projector(); if(!proj) return;
        const o=this.origin();
        const inside=[];
        for(const g of this.grids.values()) g.pts.forEach((p,i)=>{
          const s=proj([p[0]-o[0], p[1]-o[1], p[2]]); if(!s) return;
          const x=s[0], y=s[1];   // the projector's are the window's own
          if(x>=q.l && x<=q.r && y>=q.t && y<=q.b) inside.push({spec:g.spec, i, p});
        });
        // In a path: from the westmost, each next the nearest not yet taken.
        const path=[];
        const left=inside.slice().sort((a,b)=>a.p[0]-b.p[0]);
        let cur=left.shift();
        while(cur){
          path.push({spec:cur.spec, i:cur.i});
          let k=-1, bd=Infinity;
          left.forEach((c,j)=>{ const d=Math.hypot(c.p[0]-cur.p[0], c.p[1]-cur.p[1], c.p[2]-cur.p[2]); if(d<bd){ bd=d; k=j; } });
          cur=k>=0? left.splice(k,1)[0] : null;
        }
        this.sel=add? this.sel.concat(path.filter(p=>!this.isSel(p.spec,p.i))) : path;
        if(path.length>1) toast(path.length+' points selected - J joins them in a chain, U unlinks them','ok',2500);
        this.draw();
      },
      cancel:()=>{ if(div) div.remove(); },
    };
  },

  keys(e){
    if(!this.on) return false;
    const typing=/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||'');
    if(typing || e.altKey) return false;
    const k=String(e.key||'').toLowerCase(), mod=e.ctrlKey||e.metaKey;
    // Wraithguard's history covers the path grid too (one Ctrl+Z for everything);
    // this mode's own steps are for a Wraithguard without it.
    const pool=this.E().links && this.E().links().editUndo;
    if(mod && k==='z'){ if(pool){ if(e.shiftKey) this.E().redo(); else this.E().undo(); } else if(e.shiftKey) this.restore(this.redoStack, this.undoStack); else this.restore(this.undoStack, this.redoStack); return true; }
    if(mod && k==='y'){ if(pool) this.E().redo(); else this.restore(this.redoStack, this.undoStack); return true; }
    if(e.key==='F11' && !mod && !e.shiftKey){ this.fixInvalid(); return true; }   // the Construction Set's FixInvalidPoints
    if(mod) return false;
    if(e.key==='Delete' || e.key==='Backspace'){ if(e.shiftKey && e.key==='Delete') return true; this.remove(); return true; }   // Shift+Delete: nothing (the Construction Set's)
    if(k==='j'){ this.chain(true); return true; }
    if(k==='u'){ this.chain(false); return true; }
    if(e.key==='Escape'){ if(this.sel.length){ this.sel=[]; this.draw(); } else this.stop(); return true; }
    return false;
  },

  /** The cell's path grid made from OpenMW's navmesh, one for one: a point for each
   *  walkable polygon of the mesh (Tools' Navmesh overlay, its chosen actor size) whose
   *  middle is in the cell on screen, at that middle; and a link, both ways, for each
   *  pair of polygons the mesh joins - an edge they share inside a tile, or an
   *  overlapping stretch of a tile's border where the navigator joins neighbouring tiles.
   *  Nothing is sampled or thinned. Replaces the cell's grid - Ctrl+Z puts it back. */
  async fromNavmesh(){
    const T=(typeof WgTools==='object')? WgTools : null;
    if(!T) return;
    if(!this.on) await this.start();
    let d=T.nav && T.nav.data;
    if(!d){
      try{ d=T.nav.data=T.readNav(await Engine.bytes('navmesh', {cells:T.specs(), db:T.navDb()})); }
      catch(e){ return toast(String(e.message||e),'err',6000); }
    }
    const cur=this.E().currentCell();
    const spec=cur? CellKey.spec(cur.key) : null;
    const g=spec && this.grids.get(spec);
    if(!g) return toast('No cell on screen to fill','warn',3000);
    const out=this.navGraph(d, (T.nav && T.nav.agent)||0, g.grid? [g.base[0], g.base[1], g.base[0]+CELL, g.base[1]+CELL] : null);
    if(!out.pts.length) return toast('The navmesh has nothing walkable in this cell (is the overlay\'s actor size the one you want?)','warn',4000);
    if(out.pts.length>65535) return toast('That is '+out.pts.length+' polygons: more than a path grid holds','warn',5000);
    this.remember(spec);
    g.pts=out.pts; g.edges=out.edges; this.sel=[];
    await this.send(spec);
    toast(out.pts.length+' points (one per navmesh polygon) and '+(out.edges.length/2)+' links in '+cur.label+' (Ctrl+Z puts the old grid back)','ok',6000);
  },

  /** The navmesh's polygon graph: `{pts, edges}` - a point per walkable polygon of the
   *  agent with its middle inside `box` ([x0, y0, x1, y1], world; null: all), edges
   *  `[a, b]` both ways between polygons the mesh joins. Inside a tile, Recast's own
   *  neighbour record says which (exact); across tiles, a portal edge joins the portal
   *  edges of the tile next to it that overlap it along their shared border, at about
   *  the same height - as the navigator connects tiles. */
  navGraph(d, agent, box){
    const P=d.polys.filter(p=>p.a===agent && (p.flags&1));
    const mids=P.map(p=>{ let x=0,y=0,z=0; const n=p.v.length/3; for(let i=0;i<p.v.length;i+=3){ x+=p.v[i]; y+=p.v[i+1]; z+=p.v[i+2]; } return [x/n, y/n, z/n]; });
    const keep=mids.map(m=>!box || (m[0]>=box[0] && m[0]<box[2] && m[1]>=box[1] && m[1]<box[3]));
    const ix=new Map(), pts=[];
    mids.forEach((m,i)=>{ if(keep[i]){ ix.set(i, pts.length); pts.push([Math.round(m[0]), Math.round(m[1]), Math.round(m[2])]); } });
    const links=new Set();
    const join=(a,b)=>{ if(a===b || !keep[a] || !keep[b]) return; const A=ix.get(a), B=ix.get(b); links.add(A<B? A+','+B : B+','+A); };
    const exact=P.length && P[0].nei;
    const byLocal=new Map(); P.forEach((p,i)=>{ if(exact) byLocal.set(p.tile+':'+p.index, i); });
    const portals=new Map();       // border line -> edges on it
    const W=d.tileW||0;
    P.forEach((p,pi)=>{
      const n=p.v.length/3;
      for(let e=0;e<n;e++){
        const f=(e+1)%n;
        let portal=false;
        if(exact){
          const nb=p.nei[e];
          if(nb===0xffff) continue;
          if(!(nb&0x8000)){ const q=byLocal.get(p.tile+':'+nb); if(q!=null) join(pi, q); continue; }
          portal=true;
        }
        // A border edge (from the record, or - without it - lying on a tile line).
        const x0=p.v[e*3], y0=p.v[e*3+1], z0=p.v[e*3+2], x1=p.v[f*3], y1=p.v[f*3+1], z1=p.v[f*3+2];
        const onLine=a=>W>0 && Math.abs(a/W-Math.round(a/W))*W<0.6;
        let line=null, u0, u1;
        if(Math.abs(x0-x1)<0.6 && (portal || onLine(x0))){ line='x'+Math.round(x0/(W||1)); u0=y0; u1=y1; }
        else if(Math.abs(y0-y1)<0.6 && (portal || onLine(y0))){ line='y'+Math.round(y0/(W||1)); u0=x0; u1=x1; }
        if(!line) continue;
        const seg= u0<=u1? {pi, tile:p.tile, lo:u0, hi:u1, zlo:z0, zhi:z1} : {pi, tile:p.tile, lo:u1, hi:u0, zlo:z1, zhi:z0};
        if(!portals.has(line)) portals.set(line, []); portals.get(line).push(seg);
      }
    });
    // No neighbour record (an older engine's answer): edges shared corner for corner.
    if(!exact){
      const key=(v,i)=>Math.round(v[i*3]*2)+','+Math.round(v[i*3+1]*2)+','+Math.round(v[i*3+2]*2);
      const byEdge=new Map();
      P.forEach((p,pi)=>{ const n=p.v.length/3; for(let i=0;i<n;i++){ const a=key(p.v,i), b=key(p.v,(i+1)%n), k=a<b? a+'|'+b : b+'|'+a; if(!byEdge.has(k)) byEdge.set(k, []); byEdge.get(k).push(pi); } });
      for(const list of byEdge.values()) for(let a=0;a<list.length;a++) for(let b=a+1;b<list.length;b++) join(list[a], list[b]);
    }
    // Height of a border edge at a point along it.
    const zAt=(s,u)=> s.hi-s.lo<1e-6? (s.zlo+s.zhi)/2 : s.zlo+(s.zhi-s.zlo)*(u-s.lo)/(s.hi-s.lo);
    for(const list of portals.values()){
      list.sort((a,b)=>a.lo-b.lo);
      for(let a=0;a<list.length;a++) for(let b=a+1;b<list.length && list[b].lo<list[a].hi;b++){
        const A=list[a], B=list[b];
        if(exact && A.tile===B.tile) continue;          // the same tile's own border pieces
        const lo=Math.max(A.lo,B.lo), hi=Math.min(A.hi,B.hi);
        if(hi-lo<=0.01) continue;
        if(Math.abs(zAt(A,lo)-zAt(B,lo))<=32 || Math.abs(zAt(A,hi)-zAt(B,hi))<=32) join(A.pi, B.pi);
      }
    }
    const edges=[];
    for(const k of links){ const [a,b]=k.split(',').map(Number); edges.push([a,b],[b,a]); }
    return {pts, edges};
  },

  /** The Construction Set's FixInvalidPoints on one grid `g` (pure: changes `g`, returns the
   *  number fixed). `land(x, y)`: the land height under a world position or null (that point
   *  is left); `water`: an interior's water height (null: none, or an exterior). In order:
   *  exterior - on or above the land with z < 0 goes (in the sea), under the land goes when
   *  the land is <= 0 else is raised to land + 5, above it at z >= 0 stays; interior with
   *  water - strictly below it goes; an exact duplicate of an earlier point goes; then a
   *  point with no links goes (after the rest, so those left unlinked by them too). */
  fixPoints(g, land, water){
    const n0=g.pts.length, gone=new Set(), pts=g.pts.map(p=>p.slice());
    let raised=0;
    pts.forEach((p,i)=>{
      if(g.grid){
        const h=land? land(p[0], p[1]) : null; if(h==null || isNaN(h)) return;
        if(h<=p[2]){ if(p[2]<0) gone.add(i); }
        else if(h<=0) gone.add(i);
        else{ p[2]=h+5; raised++; }
      }else if(water!=null && p[2]<water) gone.add(i);
    });
    const seen=new Set();
    pts.forEach((p,i)=>{
      if(gone.has(i)) return;
      const k=p[0]+','+p[1]+','+p[2];     // exact, no tolerance (the raised z counts)
      if(seen.has(k)) gone.add(i); else seen.add(k);
    });
    const out=new Set();
    for(const [a,b] of g.edges) if(!gone.has(a) && !gone.has(b)) out.add(a);
    pts.forEach((_,i)=>{ if(!gone.has(i) && !out.has(i)) gone.add(i); });
    const map=[]; let n=0;
    pts.forEach((_,i)=>{ map[i]= gone.has(i)? -1 : n++; });
    g.edges=g.edges.filter(e=>map[e[0]]>=0 && map[e[1]]>=0).map(e=>[map[e[0]], map[e[1]]]);
    g.pts=pts.filter((_,i)=>!gone.has(i));
    return gone.size+raised;
  },

  /** F11, as the Construction Set's: Fix invalid points on the cell on screen's grid, one undoable
   *  change. An empty grid, or one over 2000 points, only gets a warning. */
  async fixInvalid(){
    const E=this.E(), cur=E.currentCell? E.currentCell() : null;
    let g=cur && typeof CellKey==='object'? this.grids.get(CellKey.spec(cur.key)) : null;
    if(!g && this.grids.size===1) g=[...this.grids.values()][0];
    if(!g) return toast('No cell on screen to fix','warn',3000);
    if(!g.pts.length) return toast('This path grid is empty - nothing to fix','warn',3500);
    if(g.pts.length>2000) return toast('This path grid has '+g.pts.length+' points (over 2000) - nothing changed','warn',4500);
    const sc=App._scene, cells=(sc && sc.cells)||[];
    let land=null, water=null;
    if(g.grid){
      const c=cells.find(c=>c.kind!=='int' && c.gx===g.grid[0] && c.gy===g.grid[1]);
      if(c && typeof landHeightAt==='function') land=(x,y)=>landHeightAt(c, x-g.base[0], y-g.base[1]);
    }else{
      const c=cells.find(c=>c.kind==='int');
      if(c && c.water!=null) water=c.water;
    }
    const before=this.snapshot(g.spec), cp={grid:g.grid, pts:g.pts.map(p=>p.slice()), edges:g.edges.map(e=>e.slice())};
    const n=this.fixPoints(cp, land, water);
    if(!n) return toast('Path grid points are all valid - nothing to fix','ok',2500);
    this.undoStack.push(before); if(this.undoStack.length>200) this.undoStack.shift(); this.redoStack=[];
    g.pts=cp.pts; g.edges=cp.edges; this.sel=[];
    await this.send(g.spec);
    toast('Fixed '+n+' path grid point'+(n===1? '' : 's'),'ok',3500);
  },

  /** What the engine's count of the load order's path grids says, in the Construction Set's words (`editPathgridsTest`
   *  / `editPathgridsFix`: `message`, `changed` grids, `points`, `removed`, `raised`, `empty`, `over2000`). */
  allWords(r){
    const n=r.changed|0;
    let t=r.message||'';
    if(n) t+=' ('+r.points+' point'+(r.points===1? '' : 's')+': '+r.removed+' removed, '+r.raised+' raised)';
    const w=[];
    if(r.empty) w.push(r.empty+' empty');
    if(r.over2000) w.push(r.over2000+' over 2000 points');
    if(w.length) t+='. Only warned about, left as they are: '+w.join(', ');
    return t;
  },

  /** Tools > Test all path grids, dry run: every path grid of the load order (each cell's winning one, the patch's
   *  changes over it), what "Fix invalid points" would do to it, counted. Touches nothing. */
  async testAll(){
    const E=this.E();
    if(!E.canEdit()) return toast('Testing the path grids needs the Editor open on an OpenMW setup (see Messages)','warn',5000);
    let r;
    try{ r=await E.ask('editPathgridsTest', {}); }
    catch(e){ toast(String(e.message||e),'err',5000); return null; }
    toast(this.allWords(r), r.changed? 'warn' : 'ok', 8000);
    return r;
  },

  /** Fix all path grids, as the Construction Set's: the dry run's counts, a question naming how many grids
   *  from which plugins go into the patch, then every changed grid fixed as one change (Undo takes it back
   *  whole; nothing is saved) and the loaded cells' grids read again. */
  async fixAll(){
    const E=this.E();
    if(!E.canEdit()) return toast('Fixing the path grids needs the Editor open on an OpenMW setup (see Messages)','warn',5000);
    let r;
    try{ r=await E.ask('editPathgridsTest', {}); }
    catch(e){ toast(String(e.message||e),'err',5000); return null; }
    if(!r.changed){ toast(this.allWords(r),'ok',5000); return r; }
    const list=r.plugins||[], shown=list.slice(0,8).map(p=>p.plugin+' ('+p.grids+')');
    const from=shown.join(', ')+(list.length>8? ' and '+(list.length-8)+' more plugin'+(list.length-8===1? '' : 's') : '');
    const ok=await wgConfirm(this.allWords(r)+'.\n\n'+r.changed+' path grid'+(r.changed===1? '' : 's')+' will go into the patch, from: '+from+
      '.\n\nA grid a plugin has becomes the patch\'s. This is one change: Undo takes it all back. Nothing is saved.', 'Fix all path grids');
    if(!ok) return null;
    let done;
    try{ done=await E.ask('editPathgridsFix', {}); }
    catch(e){ toast(String(e.message||e),'err',5000); return null; }
    toast(done.message+' ('+done.points+' point'+(done.points===1? '' : 's')+')','ok',6000);
    this.undoStack=[]; this.redoStack=[]; this.sel=[];
    E.refreshPending();
    if(this.on) await this.load();
    return done;
  },

  /** Drops the queued grid of the cells in view (Wraithguard's copy comes back). */
  async revertAll(){
    for(const spec of this.grids.keys()){
      try{ this.take(spec, await this.E().ask('editPathgridSet', {cell:spec, revert:true})); }
      catch(e){ toast(String(e.message||e),'err',4000); }
    }
    this.sel=[]; this.undoStack=[]; this.redoStack=[];
    this.E().refreshPending();
    this.draw();
  },
};
