/* =====================================================================================
   Wraithguard Editor (50_wg_editor.js): the Object Window's File menu: the Construction Set's text tables
   (File > Export Data and Import Data; editcore's `texttables`, `cs-ghidra/archive/r59_text_tables.md`).

   A table is one kind of record in a tab-separated file, a row a record. Export writes the load order as the
   patch pool leaves it. Import shows what the file would change, and then puts it into the pool as one change.

   Copyright (c) 2026 StaticNation, GPL-2.0 as part of this page.
   ===================================================================================== */
Object.assign(WgEditor, {
  /** The tables in the Construction Set's menu order: `[key, label, the file it writes]`; null is a line. */
  TABLES:[
    ['birthsign-region','BirthSign & Region Text'], ['race-class','Race & Class Text'], null,
    ['cell-interiors','Cell Interiors'], ['cell-exteriors','Cell Exteriors'], ['dialogue','Dialogue'], ['factions','Factions'],
    ['gamesettings','Game Settings'], ['magiceffects','Magic Effects'], ['skills','Skills'], null,
    ['activators','Activators'], ['alchemy','Alchemy'], ['apparatus','Apparatus'], ['armor','Armor'], ['books','Books'], ['clothing','Clothing'],
    ['containers','Containers'], ['creatures','Creatures','creature.txt'], ['doors','Doors'], ['enchanting','Enchanting'],
    ['ingredients','Ingredients','ingredient.txt'], ['lights','Lights'], ['lockpicks','Lockpicks'], ['miscellaneous','Miscellaneous Items'], ['npcs','NPCs'],
    ['probes','Probes'], ['repair items','Repair Items'], ['spellmaking','Spellmaking'], ['weapons','Weapons'],
  ],
  TABLE_FILES:[{name:'Text table', extensions:['txt','tsv','csv']}],
  tablesNew:false,   // Export only what is new or changed

  fileMenu(at){
    const can=this.canEdit(), L=this.links();
    const each=f=>this.TABLES.map(t=>t? f(t) : {sep:true});
    WgUI.menu(at, [
      {label:'Import Data', disabled:!can || !L.editTableImport, title:can? 'A text table read back into the pending changes: what it would change is shown first. Only records that exist are changed' : 'Needs the Editor open on a load order (see Messages)',
       sub:can && L.editTableImport? [
        {label:'Any table…', act:()=>this.importTable('', ''), title:'The file\'s first row tells which table it is'},
        {sep:true},
        ...each(([key, label])=>({label:label+'…', act:()=>this.importTable(key, label)})),
      ] : undefined},
      {label:'Export Data', disabled:!can || !L.editTableExport, title:can? 'A tab-separated text file for one kind of record, as the Construction Set writes it: the load order with the pending changes' : 'Needs the Editor open on a load order (see Messages)',
       sub:can && L.editTableExport? [
        {label:'Only new and changed records', checked:this.tablesNew, act:()=>{ this.tablesNew=!this.tablesNew; this.fileMenu(at); },
         title:'The Construction Set\'s "New": the records of the plugin being edited, and the pending changes'},
        {sep:true},
        ...each(([key, label, file])=>({label:label+'…', act:()=>this.exportTable(key, label, file||key+'.txt')})),
        {sep:true},
        {label:'Export All Data…', act:()=>this.exportTables(), title:'Every table, into a folder you choose, under the Construction Set\'s file names'},
      ] : undefined},
    ]);
  },

  /** What an export says when it is done; its notes go to Messages. */
  exported(r){
    for(const n of r.notes||[]) if(typeof WgLog==='object' && WgLog.add) WgLog.add('Export Data: '+n);
    const files=r.files||[], rows=files.reduce((n, f)=>n+f.rows, 0), s=n=>n===1? '' : 's';
    toast(rows+' row'+s(rows)+' written'+(files.length===1? ' to '+files[0].path : ' in '+files.length+' files')+
      ((r.notes||[]).length? ' (see Messages)' : ''), rows? 'ok' : 'warn', 6000);
    return r;
  },
  /** One table, into the file chosen. */
  async exportTable(table, label, file){
    const path=await Engine.pick('save', {title:'Export '+label, defaultPath:(this.tablesNew? 'new ' : '')+file, filters:this.TABLE_FILES});
    if(!path) return null;
    toast('Writing '+label+'…','info',2000);
    try{ return this.exported(await this.ask('editTableExport', {table, path:String(path), new:!!this.tablesNew})); }
    catch(e){ toast(String(e.message||e),'err',6000); return null; }
  },
  /** Every table, into the folder chosen. */
  async exportTables(){
    const folder=await Engine.pick('open', {title:'A folder for the text tables', directory:true});
    if(!folder) return null;
    if(!await wgConfirm('This writes '+this.TABLES.filter(Boolean).length+' text files into '+folder+', over any that are there under the same names'+
      (this.tablesNew? ' (new armor.txt, new books.txt...)' : ' (armor.txt, books.txt...)')+'. Go on?', 'Export All Data')) return null;
    toast('Writing every table…','info',3000);
    try{ return this.exported(await this.ask('editTableExport', {folder:String(folder), new:!!this.tablesNew})); }
    catch(e){ toast(String(e.message||e),'err',6000); return null; }
  },

  /* ---- Import Data -------------------------------------------------------------------- */

  /** A file read as a table: what it would change, in a window with Import and Cancel. */
  async importTable(table, label){
    const path=await Engine.pick('open', {title:'Import '+(label||'a text table'), filters:this.TABLE_FILES});
    if(!path) return null;
    toast('Reading the table…','info',2000);
    const req=Object.assign({path:String(path)}, table? {table} : {});
    try{ return this.showTable(req, await this.ask('editTablePreview', req)); }
    catch(e){ toast(String(e.message||e),'err',8000); return null; }
  },

  showTable(req, r){
    if(!this.tableEl){
      const d=wgEl('div', {id:'edTablePanel', class:'ori', hidden:true},
        wgEl('div', {class:'orihead'}, wgEl('b', {id:'edTableTitle'}, 'Import Data'), wgEl('span', {style:'flex:1'}),
          wgEl('button', {class:'btn dim ic', id:'edTableX', title:'Close: nothing is changed'}, '\u2715')),
        wgEl('div', {class:'oribody', id:'edTableBody'}));
      WgUI.mount(d);
      d.querySelector('#edTableX').onclick=()=>{ d.hidden=true; };
      this.tableEl=d;
    }
    const d=this.tableEl, body=d.querySelector('#edTableBody'), s=(n, w)=>n+' '+w+(n===1? '' : 's');
    d.hidden=false;
    d.querySelector('#edTableTitle').textContent='Import '+r.label;
    const more=(shown, all)=>all>shown? wgEl('div', {class:'hint'}, 'The first '+shown+' of '+all+'.') : null;
    const name=t=>this.NAMES[t]||t;
    const kids=[wgEl('div', {class:'hint'}, req.path),
      wgEl('div', {class:'hint'}, s(r.rows,'row')+' read: '+(r.fields? s(r.fields,'field')+' of '+s(r.records,'record')+' would change' : 'nothing would change')+
        (r.problemCount? ', '+s(r.problemCount,'thing')+' in it cannot be used' : '')+'.')];
    if(r.fields){
      const go=wgEl('button', {class:'btn sm', id:'edTableGo', title:'Into the pending changes, as one change: Undo takes it back. No plugin is written'}, 'Import');
      const no=wgEl('button', {class:'btn dim sm', id:'edTableNo'}, 'Cancel');
      go.onclick=()=>{ go.disabled=true; return this.runTable(req, r); };
      no.onclick=()=>{ d.hidden=true; };
      kids.push(wgEl('div', {class:'orirow'}, wgEl('span', {class:'v'}, go, ' ', no)),
        wgEl('div', {class:'orisec'}, 'What would change'),
        wgEl('table', {class:'edT', id:'edTableChanges'},
          wgEl('thead', null, wgEl('tr', null, wgEl('th', null, 'Record'), wgEl('th', null, 'Field'), wgEl('th', null, 'Now'), wgEl('th', null, 'In the file'))),
          wgEl('tbody', null, r.changes.map(([tag, id, column, from, to])=>wgEl('tr', null,
            wgEl('td', null, name(tag)+' '+id), wgEl('td', null, column), this.tableCell(from), this.tableCell(to))))),
        more(r.changes.length, r.fields));
    }
    if(r.problemCount) kids.push(wgEl('div', {class:'orisec'}, 'Cannot be used'),
      wgEl('table', {class:'edT', id:'edTableProblems'}, wgEl('tbody', null, r.problems.map(([line, id, message])=>wgEl('tr', null,
        wgEl('td', {class:'num'}, line? 'Row '+line : ''), wgEl('td', null, id), wgEl('td', null, message))))),
      more(r.problems.length, r.problemCount));
    wgSet(body, kids);
    return r;
  },
  /** A value as a cell of the list: a long one cut short, whole in its tooltip. */
  tableCell(v){
    const t=String(v), cut=t.length>120;
    return wgEl('td', cut? {title:t.slice(0,2000)} : null, t===''? '(empty)' : cut? t.slice(0,120)+'…' : t);
  },

  /** The table shown, put into the pending changes. */
  async runTable(req, shown){
    let r;
    try{ r=await this.ask('editTableImport', Object.assign({stamp:shown.stamp}, req)); }
    catch(e){
      const go=this.tableEl.querySelector('#edTableGo'); if(go) go.disabled=false;
      toast(String(e.message||e),'err',8000); return null;
    }
    const lost=r.problemCount-shown.problemCount;
    this.tableEl.hidden=true;
    toast(r.applied+' record'+(r.applied===1? '' : 's')+' changed from the table - in Pending, and Undo takes it back'+(lost>0? '; '+lost+' could not be (see Messages)' : ''), lost>0? 'warn' : 'ok', 6000);
    if(lost>0 && typeof WgLog==='object' && WgLog.add) for(const [, id, message] of r.problems.filter(p=>!p[0])) WgLog.add('Import Data: '+id+': '+message, 'warn');
    await this.refreshPending();
    return r;
  },
});
