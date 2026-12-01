/* The Object Window's rows as bytes: the page's unpackRows reads the fixture's `hex`
   (what pack_rows in commands.rs makes - its Rust test checks that side) back to the
   fixture's plugins and rows; and a cut-short answer is an error, not an empty list. */
'use strict';
const fs = require('fs');
const path = require('path');
const { page, EDITOR } = require('./harness');

module.exports = async (t) => {
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'wgor_rows.json'), 'utf8'));
  const p = page({ modules: EDITOR, engine: (c) => c === 'editor_tags' ? [] : {} });
  const E = p.w.WgEditor;
  const bytes = Uint8Array.from(Buffer.from(fx.hex, 'hex'));
  const got = E.unpackRows(bytes.buffer);
  t.ok(JSON.stringify(got.plugins) === JSON.stringify(fx.plugins), 'the plugins read back: ' + JSON.stringify(got.plugins));
  t.ok(JSON.stringify(got.rows) === JSON.stringify(fx.rows), 'the rows read back: ' + JSON.stringify(got.rows));
  t.ok(JSON.stringify(got.masters) === JSON.stringify(fx.masters), 'the master flags read back: ' + JSON.stringify(got.masters));
  // isMaster: the header flag when sent, else the extension; a disagreement has a note.
  E.plugins = ['A.esm', 'B.esm', 'C.esp', 'D.esp']; E.masterFlags = [true, false, true, null];
  t.ok(E.isMaster('A.esm') && !E.isMaster('B.esm') && E.isMaster('C.esp') && !E.isMaster('D.esp'), 'isMaster goes by the flag, else the name');
  t.ok(E.isMaster('X.esm') && E.isMaster('X.omwgame') && !E.isMaster('X.esp'), 'a plugin the list lacks goes by its name');
  t.ok(E.masterFlagNote('A.esm') === '' && /not flagged/.test(E.masterFlagNote('B.esm')) && /flagged as a master/.test(E.masterFlagNote('C.esp')) && E.masterFlagNote('D.esp') === '', 'a note only where flag and name disagree');
  let threw = null;
  try { E.unpackRows(bytes.slice(0, bytes.length - 3).buffer); } catch (e) { threw = e; }
  t.ok(threw && /ended early/.test(threw.message), 'a cut-short answer is an error: ' + (threw && threw.message));
};
