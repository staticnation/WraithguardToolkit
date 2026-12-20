/* The water's shore foam switch (src/26_water.js, 02_body.html, 11_events.js, 19_settings.js): foam on by default
   and off when switched off, the shallows' caustics not part of it, kept with the rest of a profile; and the
   blur-reflections uniform, which was once written inside the comment on the line above it and never set. */
'use strict';
const { source } = require('./harness');

module.exports = async (t) => {
  const water = source('src/26_water.js');
  const body = source('src/02_body.html');
  const events = source('src/11_events.js');
  const settings = source('src/19_settings.js');

  // The shader: one switch, tested where the foam is worked out; the caustics are drawn either way.
  t.ok(/uniform int\s+uShoreFoam;/.test(water), 'foam: the shader has its uniform');
  const gate = water.indexOf('if(uShoreFoam==1 && realWaterDepth < FOAM_DEPTH_THRESHOLD){');
  const caustics = water.indexOf('refracted *= 1.0 + proceduralCaustics(');
  t.ok(gate > 0 && caustics > gate, 'foam: the switch gates the foam block, ahead of the caustics');
  t.ok(water.slice(gate, caustics).split('uShoreFoam').length === 2, 'foam: tested once');
  // The frame sets it: on unless the option is false.
  t.ok(/gl\.uniform1i\(wp\.u\.uShoreFoam, this\.shoreFoamOn\(\)\? 1 : 0\)/.test(water), 'foam: set every frame');
  t.ok(/shoreFoamOn\(\)\{ return this\.opts\.shoreFoam!==false; \}/.test(water), 'foam: on unless shoreFoam is false');

  // Both uniform calls stand on their own lines (the blur one sat after a `//`, so it never ran).
  for (const name of ['uReflBlur', 'uShoreFoam', 'uSewers']) {
    const line = water.split('\n').find((l) => l.includes('gl.uniform1i(wp.u.' + name));
    t.ok(line && !line.slice(0, line.indexOf('gl.uniform1i(wp.u.' + name)).includes('//'), name + ': its call is not inside a comment');
  }

  // The switch in the page: on by default, wired, and kept in a profile under its own key.
  t.ok(/<input type="checkbox" id="p_wfoam" checked>/.test(body), 'foam: a switch in the water section, on by default');
  t.ok(/#p_wfoam/.test(events) && /opts\.shoreFoam=e\.checked/.test(events), 'foam: the switch sets the option');
  t.ok(/\['shoreFoam','#p_wfoam','bool'\]/.test(settings), 'foam: saved with the viewer settings');
  t.ok(/\['shore_foam',!!\+o\.shoreFoam\]/.test(settings), 'foam: written to a profile as shore_foam');
  t.ok(/\['shore_foam','#p_wfoam','bool'\]/.test(settings), 'foam: read from a profile as shore_foam');
};
