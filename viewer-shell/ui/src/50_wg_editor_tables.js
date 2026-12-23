/* =====================================================================================
   Wraithguard Editor (50_wg_editor.js): the Object Window's File menu: the Construction Set's text tables
   (File > Export Data and Import Data; editcore's `texttables`, `cs-ghidra/r59_text_tables.md`).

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
});
