/* =====================================================================================
   Wraithguard: the key binding page (TODO, "The world": remappable Editor shortcuts, with
   the controller's buttons below them).

   Every Editor shortcut is an action with its keys (`ACTIONS`); the Editor asks
   `WgKeys.is(e, 'undo')` instead of reading the key itself, so a chord changed here is
   the chord the Editor answers. The page lists them by group: click a key to press a
   new one in its place, + adds another, x takes one away, a key two actions share is
   marked. The controller's buttons (49_wg_gamepad.js) are a table of their own: each
   function the pad has (switch mode, Escape, the clicks...) on the button you choose.
   Kept in this browser's storage (`wgKeys`, `wgPadMap`); Reset puts the defaults back.

   Fixed, and listed as such in the Keys help: the held axis keys (Z, X, Y while
   dragging; a right-drag on the selected object turns it about Z, X held: X, Z held: Y, as the
   Construction Set's), the selection sets (1-9, Ctrl+Alt+1-9), the layers (Ctrl+1-9 shows or hides, Shift+1-9 tints, Ctrl+Shift+1-9 too), Escape,
   and the path grid mode's own keys.
   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
const WgKeys={
  ACTIONS:[
    {id:'undo',      group:'Editing',  label:'Undo the last change',                    def:['Ctrl+Z']},
    {id:'redo',      group:'Editing',  label:'Redo it',                                 def:['Ctrl+Y','Ctrl+Shift+Z']},
    {id:'copy',      group:'Editing',  label:'Copy the selected objects',               def:['Ctrl+C']},
    {id:'cut',       group:'Editing',  label:'Cut them (copy, then delete; not markers or blocked ones)', def:['Ctrl+X']},
    {id:'paste',     group:'Editing',  label:'Paste all of them in front of the camera', def:['Ctrl+V']},
    {id:'pasteFirst',group:'Editing',  label:'Paste only the first one copied, in front of the camera', def:['Ctrl+Shift+V']},
    {id:'duplicate', group:'Editing',  label:'Duplicate the first selected (copy, paste it in front of the camera)', def:['Ctrl+D']},
    {id:'delete',    group:'Editing',  label:'Delete the selected object',              def:['Delete']},
    {id:'drop',      group:'Editing',  label:'Drop it to the ground',                   def:['F']},
    {id:'quick',     group:'Editing',  label:'Quick menu under the pointer',            def:['Q']},
    {id:'transform', group:'Editing',  label:'Transform by numbers',                    def:['Ctrl+T']},
    {id:'grid',      group:'Snapping', label:'Snap to grid on or off',                  def:['G']},
    {id:'angle',     group:'Snapping', label:'Snap to angle on or off',                 def:['Shift+G']},
    {id:'deselect',  group:'Editing',  label:'Deselect everything',                     def:['D']},
    {id:'frame',     group:'View',     label:'Centre the view on the selection',        def:['C']},
    {id:'viewTop',   group:'View',     label:'Top-down view of the selection',          def:['T']},
    {id:'camLeft',   group:'View',     label:'Move the camera half a cell west (-x)',   def:['ArrowLeft']},
    {id:'camRight',  group:'View',     label:'Move the camera half a cell east (+x)',   def:['ArrowRight']},
    {id:'camUp',     group:'View',     label:'Move the camera half a cell north (+y)',  def:['ArrowUp']},
    {id:'camDown',   group:'View',     label:'Move the camera half a cell south (-y)',  def:['ArrowDown']},
    {id:'hide',      group:'View',     label:'Hide the selection',                      def:['H']},
    {id:'isolate',   group:'View',     label:'Show only the selection (again: all)',    def:['Shift+H']},
    {id:'ori',       group:'View',     label:'Inspector (ORI) on or off',               def:['I']},
    {id:'tfh',       group:'View',     label:'Full help (TFH) on or off',               def:['Shift+I']},
    {id:'messages',  group:'Windows',  label:'Messages',                                def:['Ctrl+Shift+M']},
    {id:'filter',    group:'Windows',  label:'Filter the Object Window',                def:['Ctrl+F']},
    {id:'searchAll', group:'Windows',  label:'Search everything, and replace',          def:['Ctrl+Shift+F']},
    {id:'record',    group:'Windows',  label:'Edit the record shown in ORI',            def:['F2']},
    {id:'reference', group:'Windows',  label:'Edit the selected reference',             def:['F3']},
    {id:'uses',      group:'Windows',  label:'Use Report of the selected object or record', def:['F1']},
    {id:'verify',    group:'Patch',    label:'Verify what the patch carries',           def:['Ctrl+Alt+V']},
    {id:'toDoor',    group:'View',     label:'Camera to a door\'s marker (or a marker\'s door)', def:['Ctrl+F2']},
    {id:'testRun',   group:'Patch',    label:'Test in OpenMW',                          def:['Ctrl+F5']},
    {id:'palette',   group:'Windows',  label:'Command palette: find an action, tool, cell or record', def:['Ctrl+P']},
    {id:'histBack',  group:'Windows',  label:'Back to the record opened before',         def:['Alt+ArrowLeft']},
    {id:'histFwd',   group:'Windows',  label:'Forward again',                            def:['Alt+ArrowRight']},
    {id:'prefab',    group:'Patch',    label:'Prefabs under the pointer',               def:['Ctrl+Shift+P']},
  ],
  /** The pad's functions (49_wg_gamepad.js), each on a standard-mapping button. */
  PAD:[
    {slot:0,  label:'Switch FLY / CURSOR'},
    {slot:1,  label:'Escape (CURSOR)'},
    {slot:2,  label:'Shift+click (CURSOR)'},
    {slot:3,  label:'Orbit / WASD (FLY)'},
    {slot:4,  label:'Zoom out / slower (FLY)'},
    {slot:5,  label:'Zoom in / faster (FLY)'},
    {slot:6,  label:'Down (FLY) / right click (CURSOR)'},
    {slot:7,  label:'Up (FLY) / left click (CURSOR)'},
    {slot:12, label:'North cell / list up'},
    {slot:13, label:'South cell / list down'},
    {slot:14, label:'West cell / slider down'},
    {slot:15, label:'East cell / slider up'},
    // The menus' own functions (49_wg_gamepad.js `nav`): while a menu, a dialog or a panel has
    // the focus the D-pad moves it, so they sit on the D-pad by default but are theirs to move.
    {slot:20, def:12, label:'Menus: focus up'},
    {slot:21, def:13, label:'Menus: focus down'},
    {slot:22, def:14, label:'Menus: focus left (a list or number: lower)'},
    {slot:23, def:15, label:'Menus: focus right (a list or number: higher)'},
    {slot:24, def:0,  label:'Menus: confirm (click the focused control)'},
    {slot:25, def:1,  label:'Menus: cancel (close, as Esc)'},
  ],
  BUTTONS:['A','B','X','Y','LB','RB','LT','RT','View','Menu','L3','R3','D-pad up','D-pad down','D-pad left','D-pad right','Home'],

  _map:null, _pad:null,

  /** The chords of each action: the user's, else the default. */
  map(){
    if(!this._map){
      let v={}; try{ v=JSON.parse(localStorage.getItem('wgKeys')||'{}')||{}; }catch(_){ v={}; }
      this._map={};
      for(const a of this.ACTIONS) this._map[a.id]=Array.isArray(v[a.id])? v[a.id].slice() : a.def.slice();
    }
    return this._map;
  },
  save(){
    const out={};
    for(const a of this.ACTIONS){ const m=this.map()[a.id]; if(m.join('|')!==a.def.join('|')) out[a.id]=m; }
    try{ localStorage.setItem('wgKeys', JSON.stringify(out)); }catch(_){}
  },
  /** The pad: function slot -> the physical button it is on. */
  pad(){
    if(!this._pad){
      let v={}; try{ v=JSON.parse(localStorage.getItem('wgPadMap')||'{}')||{}; }catch(_){ v={}; }
      this._pad={};
      for(const p of this.PAD) this._pad[p.slot]=Number.isInteger(v[p.slot])? v[p.slot] : (p.def!==undefined? p.def : p.slot);
    }
    return this._pad;
  },
  savePad(){
    const out={};
    for(const p of this.PAD) if(this.pad()[p.slot]!==(p.def!==undefined? p.def : p.slot)) out[p.slot]=this.pad()[p.slot];
    try{ localStorage.setItem('wgPadMap', JSON.stringify(out)); }catch(_){}
  },
  /** The physical button a pad function is on (49_wg_gamepad.js reads through this). */
  padButton(slot){ const m=this.pad(); return (slot in m)? m[slot] : slot; },

  /** A key press as a chord: Ctrl, Alt, Shift, then the key (a letter by its place on
   *  the keyboard, so another layout's letters still find it). */
  chordOf(e){
    const c=e.code||'';
    let k=/^Key[A-Z]$/.test(c)? c.slice(3) : /^Digit\d$/.test(c)? c.slice(5) : String(e.key||'');
    if(k===' ') k='Space';
    if(k.length===1) k=k.toUpperCase();
    if(['Control','Shift','Alt','Meta'].includes(k)) return '';
    return (e.ctrlKey||e.metaKey? 'Ctrl+' : '')+(e.altKey? 'Alt+' : '')+(e.shiftKey? 'Shift+' : '')+k;
  },
  is(e, id){ const ch=this.chordOf(e); return !!ch && (this.map()[id]||[]).includes(ch); },
  /** An action's keys, for menus and help. */
  label(id){ return (this.map()[id]||[]).join(' / ')||'(none)'; },

  /* ---- the page ------------------------------------------------------------------ */

  page(){
    if(!this.el){
      const d=document.createElement('div');
      d.id='wgKeysPage'; d.className='ori'; d.hidden=true;
      Object.assign(d.style,{width:'min(560px,92vw)', maxHeight:'80vh'});
      d.innerHTML='<div class="orihead"><b>Keys</b><span style="flex:1"></span>'+
        '<button class="btn dim sm" id="wgKeysReset" title="Every key and button back as it came">Reset all</button>'+
        '<button class="btn dim ic" id="wgKeysX" title="Close">&#x2715;</button></div><div class="oribody" id="wgKeysBody" style="overflow:auto"></div>';
      if(typeof WgUI==='object' && WgUI.mount) WgUI.mount(d); else document.body.appendChild(d);
      d.querySelector('#wgKeysX').onclick=()=>{ this.stopCapture(); d.hidden=true; };
      d.querySelector('#wgKeysReset').onclick=()=>{
        this._map=null; this._pad=null;
        try{ localStorage.removeItem('wgKeys'); localStorage.removeItem('wgPadMap'); }catch(_){}
        this.draw();
      };
      this.el=d;
    }
    this.el.hidden=false;
    this.draw();
  },

  draw(){
    const body=this.el && this.el.querySelector('#wgKeysBody'); if(!body) return;
    const m=this.map(), uses=new Map();
    for(const a of this.ACTIONS) for(const ch of m[a.id]) uses.set(ch, (uses.get(ch)||0)+1);
    // Built with calls (DOM API slice 3): a key's name is text, whatever it holds. Each table has
    // the <tbody> the parser made of the string the page used to write.
    const rows=[]; let group='';
    for(const a of this.ACTIONS){
      if(a.group!==group){ group=a.group; rows.push(wgEl('tr',null,wgEl('th',{colspan:'3',style:'text-align:left;padding-top:8px'},group))); }
      const keys=m[a.id].map((ch,i)=>{
        const dup=uses.get(ch)>1;
        return [i? ' ' : null,
          wgEl('button',{class:'btn sm'+(dup? ' warn' : ''),'data-a':a.id,'data-i':i,title:dup? 'Another action has this key too' : 'Press a new key for this',
            style:dup? 'border-color:var(--warn);color:var(--warn)' : null},ch),
          wgEl('button',{class:'btn dim ic','data-x':a.id,'data-i':i,title:'Take this key away'},'\u2715')];
      });
      const changed=m[a.id].join('|')!==a.def.join('|');
      rows.push(wgEl('tr',null,
        wgEl('td',null,a.label),
        wgEl('td',null,keys,' ',wgEl('button',{class:'btn dim sm','data-add':a.id,title:'Another key for this'},'+')),
        wgEl('td',null,changed && wgEl('button',{class:'btn dim sm','data-def':a.id,title:'Back to '+a.def.join(' / ')},'Reset'))));
    }
    const pm=this.pad();
    wgSet(body,
      wgEl('div',{class:'hint'},'Click a key to press a new one in its place. A key two actions share is marked, and the first in the list wins.'),
      wgEl('table',{class:'edT',style:'width:100%'},wgEl('tbody',null,rows)),
      wgEl('div',{style:'margin-top:12px;font-weight:600'},'Controller'),
      wgEl('div',{class:'hint'},'Each of the pad\'s functions on the button you choose (a standard, Xbox-style layout; the Steam Deck reports its own that way).'),
      wgEl('table',{class:'edT',style:'width:100%'},wgEl('tbody',null,this.PAD.map(p=>wgEl('tr',null,
        wgEl('td',null,p.label),
        wgEl('td',null,wgEl('select',{class:'fld','data-pad':p.slot},this.BUTTONS.map((bn,i)=>wgEl('option',{value:i,selected:pm[p.slot]===i},bn)))))))),
      wgEl('div',{class:'hint',style:'margin-top:8px'},'Fixed: Z, X and Y held while dragging (a right-drag on the selected object turns it: about Z, X held about X, Z held about Y), the selection sets (1-9, Ctrl+Alt+1-9), the layers (Ctrl+1-9 shows or hides, Shift+1-9 tints, Ctrl+Shift+1-9 too), Esc, and the path grid mode\'s keys (the Construction Set\'s - click, Ctrl+click, right-click, drag with X / Y / Z, Delete, F11 - and the Editor\'s own extras, listed in the Editor\'s keys sheet).'));
    body.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>this.capture(b, b.dataset.a, +b.dataset.i));
    body.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>this.capture(b, b.dataset.add, -1));
    body.querySelectorAll('[data-x]').forEach(b=>b.onclick=()=>{ m[b.dataset.x].splice(+b.dataset.i, 1); this.save(); this.draw(); });
    body.querySelectorAll('[data-def]').forEach(b=>b.onclick=()=>{ const a=this.ACTIONS.find(x=>x.id===b.dataset.def); m[a.id]=a.def.slice(); this.save(); this.draw(); });
    body.querySelectorAll('[data-pad]').forEach(s=>s.onchange=()=>{ pm[+s.dataset.pad]=+s.value; this.savePad(); });
  },

  /** The next key pressed goes to the action (in place of key `i`, or added when -1);
   *  Esc gives up. */
  capture(btn, id, i){
    this.stopCapture();
    btn.textContent='press a key…';
    this._cap=e=>{
      if(['Control','Shift','Alt','Meta'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      this.stopCapture();
      if(e.key==='Escape' && !e.ctrlKey && !e.shiftKey && !e.altKey){ this.draw(); return; }
      const ch=this.chordOf(e); if(!ch){ this.draw(); return; }
      const list=this.map()[id];
      if(i>=0) list[i]=ch; else if(!list.includes(ch)) list.push(ch);
      this.map()[id]=[...new Set(list)];
      this.save(); this.draw();
    };
    window.addEventListener('keydown', this._cap, true);
  },
  stopCapture(){ if(this._cap){ window.removeEventListener('keydown', this._cap, true); this._cap=null; } },
};
