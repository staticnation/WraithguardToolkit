'use strict';
/* `animVisibleAt` (10_preview.js) over the controllers the page is given. The keys are the bonelord's own
   (`xtr_cr_bonelord_grt_01.nif`, controller flags 0xc = active + clamp): Hood Node and Robe Node share one
   set (shown 0.07-18.5 s, gone as it dies); its two death sprays (`F\XSuperSpray`, `F\Xsmaller spray`)
   another (shown 18.4-20.6 s, in Death1 only).
   What the game does with them is decided before the page sees them (Gardenfell 0021 and 0022, VENDOR.md):
   they have no clock of their own (no AutoPlay), so the animation drives them. With the creature's .kf
   they are re-timed to its idle clip, looping (`follow_clip`); with none they stand at the time the
   animation system gives with no clip playing, 0 (`rest_vis`: a still instant). The bonelord's own mesh
   and .kf are checked in Rust (`wraithguard_kf_clock.rs`). Here: the page draws what it is given, and a
   clamped controller that does run on the clock (a free-running one) holds its last key past its stop,
   as OpenMW's Constant extrapolation does (`ControllerFunction::calculate`: std::clamp of the time). */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const src=fs.readFileSync(path.join(__dirname,'../src/10_preview.js'),'utf8');
const cut=(from,to)=>{ const a=src.indexOf(from), b=src.indexOf(to,a); assert.ok(a>=0 && b>a, from); return src.slice(a,b); };
const ctx=vm.createContext({});
vm.runInContext(cut('function ctrlTime(','/** Linear key lookup')+cut('function animVisibleAt(','/** Hidden: every vertex')+';this.animVisibleAt=animVisibleAt;',ctx);
const visible=(anim,secs)=>ctx.animVisibleAt(anim,secs);

const HOOD={flags:0xc, freq:1, phase:0, start:0.06666667, stop:22.6667, keys:[[0.067,1],[18.467,1],[18.533,0],[20.667,0]]};
const SPRAY={flags:0xc, freq:1, phase:0, start:0.06666667, stop:22.6667, keys:[[0,0],[18.333,0],[18.4,1],[20.6,1],[20.667,0]]};

test('the hood is on and the death spray off at the first frame', ()=>{
  assert.equal(visible({vis:[HOOD]}, 0), true);
  assert.equal(visible({vis:[SPRAY]}, 0), false);
});

// As `rest_vis` hands them over with no .kf: a still instant at the controller's time 0.
const still=c=>{ const at=Math.min(c.stop, Math.max(c.start, 0)); return {...c, start:at, stop:at}; };
// As `follow_clip` hands them over with the .kf: the idle clip's window (0.083-3.333 s), looping.
const idle=c=>({...c, start:0.083, stop:3.333, freq:1, phase:0, flags:(c.flags & ~0x6) | 0x8});

test('with no .kf the hood (and the robe) stay on and the spray off, however long the Preview runs', ()=>{
  for(const secs of [0, 5, 22.7, 60, 3600]){
    assert.equal(visible({vis:[still(HOOD)]}, secs), true, 'hood at '+secs);
    assert.equal(visible({vis:[still(SPRAY)]}, secs), false, 'spray at '+secs);
  }
});

test('with the .kf the idle clip loops and keeps the hood on and the spray off', ()=>{
  for(const secs of [0, 2, 3.4, 22.7, 60, 3600]){
    assert.equal(visible({vis:[idle(HOOD)]}, secs), true, 'hood at '+secs);
    assert.equal(visible({vis:[idle(SPRAY)]}, secs), false, 'spray at '+secs);
  }
});

test('a clamped controller on the clock runs once and holds its last key', ()=>{
  assert.equal(visible({vis:[HOOD]}, 5), true);
  assert.equal(visible({vis:[SPRAY]}, 5), false);
  assert.equal(visible({vis:[SPRAY]}, 19), true);      // the spray's keys 18.4-20.6
  assert.equal(visible({vis:[HOOD]}, 19), false);     // the hood off from 18.533
  for(const secs of [22.7, 60, 3600]){
    assert.equal(visible({vis:[HOOD]}, secs), false, 'hood at '+secs);
    assert.equal(visible({vis:[SPRAY]}, secs), false, 'spray at '+secs);
  }
});

test('a looping controller still runs on the clock', ()=>{
  const flicker={flags:0x8, freq:1, phase:0, start:0, stop:2, keys:[[0,1],[1,0],[2,1]]};
  assert.equal(visible({vis:[flicker]}, 0.5), true);
  assert.equal(visible({vis:[flicker]}, 1.5), false);
  assert.equal(visible({vis:[flicker]}, 2.5), true);    // round again
  assert.equal(visible({vis:[flicker]}, 3.5), false);
});

test('every controller over the part must say shown', ()=>{
  assert.equal(visible({vis:[HOOD, SPRAY]}, 0), false);
  assert.equal(visible({vis:[]}, 0), true);
  assert.equal(visible(null, 0), true);
});
