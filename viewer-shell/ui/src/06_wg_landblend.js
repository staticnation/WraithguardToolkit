/* =====================================================================================
   Wraithguard: how land textures meet, in Morrowind's way or OpenMW's (the Preview's Land
   blending; cs-ghidra/archive/r56_land_blend.md has where each rule was read).

   A cell is 16 x 16 texture squares of 512 units. Both ways fade a square into its
   neighbors to the west and north only, over the 256 units inside it along that edge:

   - Morrowind lays at most one neighbor's texture over the square's own, by an alpha at each
     of the square's 5 x 5 vertices (0, half or full), straight across each triangle.
   - OpenMW mixes the square's own, its west, north and northwest neighbors' smoothly.

   The renderer (06_gl.js `landWeight`) reads a cell's squares from one small texture, made
   here: which layer each square wears (`grid`, 18 x 18 with a ring of the neighboring cells'),
   or that worked out per vertex (`morrowind`, 80 x 80). Drawing only: grass placement is the
   engine's, and reads its own maps (gardenfell-world coverage.rs).
   ===================================================================================== */
const WgLandBlend={
  TS:16, P:18,

  /** The style by its saved name: Morrowind's unless OpenMW's was picked. */
  style(v){ return v==='openmw'? 'openmw' : 'morrowind'; },

  /** What one square draws over its own texture `o`, given its north, west and northwest
   *  neighbors' (`n`, `w`, `d`): `{t, a}`, the neighbor's texture and how much of it each of the
   *  25 vertices shows (row by row from the south-west; 0, 127 or 255), or null for its own
   *  texture alone. Textures are numbers; 0 is no texture, which draws as the default one.
   *  North wins over west, west over northwest. */
  patch(o,n,w,d){
    const F=255, H=127, a=new Uint8Array(25);
    const north=()=>{ for(let c=0;c<5;c++){ a[20+c]=F; a[15+c]=H; } };
    const west=()=>{ for(let r=0;r<5;r++){ a[r*5]=F; a[r*5+1]=H; } };
    const corner=(nw,ne,sw,se)=>{ a[20]=nw; a[21]=ne; a[15]=sw; a[16]=se; };
    // No texture on any of the three, one of its own here: a case of its own in the game.
    if(!n && !w && !d){
      if(!o) return null;
      west(); north(); corner(F,F,F,F);
      return {t:0, a};
    }
    if(n!==o){
      north();
      if(w===n){ west(); if(d===n) corner(F,F,F,H); else corner(d===o? 0 : H, H, H, H); }
      else if(d===n) corner(F,F,H,H);
      else corner(0,H,0,0);
      return {t:n, a};
    }
    if(w!==o){
      west();
      if(d===w) corner(F,H,F,H); else corner(0,0,H,0);
      return {t:w, a};
    }
    if(d!==o){ corner(F,H,H,0); return {t:d, a}; }
    return null;
  },

  /** Which layer each square of a cell wears, 18 x 18 with the ring, from the layers' maps
   *  (each texel belongs to one). Null when the layers carry no such maps. */
  grid(layers){
    const P=this.P, L=layers||[];
    if(!L.length || L.length>255) return null;
    const out=new Uint8Array(P*P);
    for(let k=0;k<L.length;k++){
      const m=L[k].blend, S=L[k].size|0;
      if(!m || m.length!==S*S || (S!==P && S!==P-2)) return null;
      for(let j=0;j<P;j++) for(let i=0;i<P;i++){
        // A map without a ring holds its edge.
        const x=S===P? i : Math.min(S-1,Math.max(0,i-1)), y=S===P? j : Math.min(S-1,Math.max(0,j-1));
        if(m[y*S+x]) out[j*P+i]=k;
      }
    }
    return out;
  },

  /** The layer that stands for no texture (the default land texture's), or -1. */
  none(layers){ return (layers||[]).findIndex(L=>!L.id || L.id===DEFAULT_LTEX); },

  /** What square (i, j) of a cell draws over its own, as `patch`, with layers for textures. */
  square(grid, none, i, j){
    const P=this.P, at=(x,y)=>{ const k=grid[(y+1)*P+x+1]; return k===none? 0 : k+1; };
    const n=at(i,j+1), d=at(i-1,j+1);
    let w=at(i-1,j);
    // The game redoes a cell's borders once its neighbors are in, but passes over the
    // northwest square when neither its north nor its northwest has a texture: its west
    // stays the none it was first built with.
    if(i===0 && j===this.TS-1 && !n && !d) w=0;
    const p=this.patch(at(i,j), n, w, d);
    return p && {t: p.t? p.t-1 : none, a:p.a};
  },

  /** Morrowind's blend for a cell as the shader reads it: 80 x 80 RGBA, a texel for each
   *  vertex of each square: the neighbor's share, the square's own layer, the neighbor's. */
  morrowind(grid, none){
    const TS=this.TS, W=TS*5, out=new Uint8Array(W*W*4);
    for(let j=0;j<TS;j++) for(let i=0;i<TS;i++){
      const own=grid[(j+1)*this.P+i+1], q=this.square(grid, none, i, j);
      for(let k=0;k<25;k++){
        const o=((j*5+(k/5|0))*W + i*5+k%5)*4;
        out[o]=q? q.a[k] : 0; out[o+1]=own; out[o+2]=q? q.t : own; out[o+3]=255;
      }
    }
    return out;
  },

  /** How much of the ground at a point (in squares from the cell's south-west, 0 to 16) each
   *  layer shows: `[[layer, share], ...]`, summing to one. What the shader draws. */
  shares(style, grid, none, x, y){
    const TS=this.TS, P=this.P, i=Math.min(TS-1,Math.max(0,Math.floor(x))), j=Math.min(TS-1,Math.max(0,Math.floor(y)));
    const fx=Math.min(1,Math.max(0,x-i)), fy=Math.min(1,Math.max(0,y-j)), out=new Map();
    const add=(k,v)=>{ if(v>0) out.set(k,(out.get(k)||0)+v); };
    const own=grid[(j+1)*P+i+1];
    if(style==='openmw'){
      const w=Math.max(0,1-2*fx), n=Math.max(0,2*fy-1), at=(dx,dy)=>grid[(j+1+dy)*P+i+1+dx];
      add(own,(1-w)*(1-n)); add(at(-1,0),w*(1-n)); add(at(0,1),(1-w)*n); add(at(-1,1),w*n);
      return [...out];
    }
    const q=this.square(grid, none, i, j);
    if(!q) return [[own,1]];
    const cx=Math.min(3,Math.floor(fx*4)), cy=Math.min(3,Math.floor(fy*4)), tx=fx*4-cx, ty=fy*4-cy;
    const v=(dx,dy)=>q.a[(cy+dy)*5+cx+dx]/255;
    let s;
    if(((cx+cy)&1)===0) s= tx>=ty? v(0,0)*(1-tx)+v(1,0)*(tx-ty)+v(1,1)*ty : v(0,0)*(1-ty)+v(0,1)*(ty-tx)+v(1,1)*tx;
    else s= tx+ty<=1? v(0,0)*(1-tx-ty)+v(1,0)*tx+v(0,1)*ty : v(1,1)*(tx+ty-1)+v(0,1)*(1-tx)+v(1,0)*(1-ty);
    add(own,1-s); add(q.t,s);
    return [...out];
  },

  /** A cell's layers with the ring beside a neighbor that has no land wearing the default
   *  texture, as both the game and OpenMW have it; the engine holds the cell's own edge
   *  there. `noLand(dx,dy)`: is that neighbor known to have none. The layers themselves are
   *  not changed: those that differ are copies. */
  ring(layers, noLand){
    const P=this.P, L=layers||[], fix=[];
    if(!L.length || L.some(l=>!l.blend || l.blend.length!==P*P)) return L;
    const side=v=> v===0? -1 : v===P-1? 1 : 0, known=new Map();
    for(let j=0;j<P;j++) for(let i=0;i<P;i++){
      const dx=side(i), dy=side(j);
      if(!dx && !dy) continue;
      const key=dx+','+dy;
      if(!known.has(key)) known.set(key, !!noLand(dx,dy));
      if(known.get(key)) fix.push(j*P+i);
    }
    if(!fix.length) return L;
    let none=this.none(L);
    if(none>=0 && fix.every(t=>L[none].blend[t])) return L;
    const out=L.map(l=>Object.assign({}, l, {blend:Uint8Array.from(l.blend)}));
    if(none<0){ none=out.length; out.push({id:DEFAULT_LTEX, blend:new Uint8Array(P*P), size:P, coverage:0}); }
    for(const t of fix) out.forEach((l,k)=>{ l.blend[t]= k===none? 255 : 0; });
    return out;
  },
};
