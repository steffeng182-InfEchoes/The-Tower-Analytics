// Veröffentlicht Stände aus dem Projekt-Chat (Account, Loadouts, später Pläne und Recherchen) verschlüsselt in stand/index.json.
// node scripts/publish-stand.cjs account=/pfad/account.json loadouts=/pfad/loadouts.json
// Die Kennung vor dem = ist öffentlich sichtbar, also neutral wählen. Eine vorhandene Kennung wird ersetzt, andere bleiben stehen.
// Die Klartext-Quellen gehören nie ins Repo. Format: docs/CHAT_STAND.md. --remove <kennung> entfernt einen Eintrag.
const path=require('node:path'),fs=require('node:fs');
const {seal,readJSON,writeJSON,HEAD}=require('./add-report.cjs');
const ROOT=path.join(__dirname,'..'),STATUS=['bestätigt','gerechnet','offen'];
const text=value=>typeof value==='string'&&value.trim()!=='';
const day=value=>/^\d{4}-\d{2}-\d{2}$/.test(value||'')&&!Number.isNaN(Date.parse(value));
function check(id,doc){
 const fail=message=>{throw Error(id+': '+message+' Es wurde nichts geschrieben.');};
 if(!/^[a-z][a-z0-9-]{0,39}$/.test(id))fail('Ungültige Kennung.');
 if(!text(doc?.title))fail('Titel fehlt.');
 if(!day(doc.updatedAt))fail('updatedAt braucht ein Datum (JJJJ-MM-TT).');
 if(!Array.isArray(doc.sections)||!doc.sections.length)fail('Abschnitte fehlen.');
 const titles=new Set();
 for(const s of doc.sections){
  if(!text(s.title)||titles.has(s.title))fail('Abschnitt ohne Titel oder doppelter Titel „'+s.title+'“.');titles.add(s.title);
  if(s.asOf!==undefined&&!day(s.asOf))fail('„'+s.title+'“ hat ein ungültiges Datum.');
  if(s.cards!==undefined&&(!Array.isArray(s.cards)||!s.cards.every(text)||new Set(s.cards).size!==s.cards.length))fail('„'+s.title+'“ hat ungültige oder doppelte Cards.');
  if(s.links!==undefined&&(!Array.isArray(s.links)||!s.links.every(l=>/^https:\/\//.test(l?.url||''))))fail('„'+s.title+'“ hat einen ungültigen Link.');
  if(s.rows!==undefined&&!Array.isArray(s.rows))fail('„'+s.title+'“ hat ungültige Zeilen.');
  for(const r of s.rows||[]){
   if(!text(r.name)||!text(r.value))fail('Zeile ohne Name oder Wert in „'+s.title+'“.');
   // Jeder Wert braucht ein Datum, eigenes oder das des Abschnitts.
   if(r.asOf===undefined?!s.asOf:!day(r.asOf))fail('„'+r.name+'“ braucht ein Datum.');
   if(r.status!==undefined&&!STATUS.includes(r.status))fail('„'+r.name+'“ hat einen unbekannten Status.');
  }
  if(!s.rows?.length&&!s.cards?.length&&!text(s.text))fail('„'+s.title+'“ ist leer.');
 }
}
function publishStand(documents,{dir=path.join(ROOT,'stand'),reportsDir=path.join(ROOT,'reports'),remove=[]}={}){
 for(const [id,doc] of Object.entries(documents))check(id,doc);
 const {publicKey}=readJSON(path.join(reportsDir,'index.json')),file=path.join(dir,'index.json');
 const sealed=fs.existsSync(file)?readJSON(file).documents.filter(d=>!remove.includes(d.id)):[];
 for(const [id,doc] of Object.entries(documents)){
  const entry=seal(id,doc,publicKey),i=sealed.findIndex(d=>d.id===id);
  if(i<0)sealed.push(entry);else sealed[i]=entry;
 }
 fs.mkdirSync(dir,{recursive:true});writeJSON(file,{...HEAD,publicKey,documents:sealed});
 return sealed.map(d=>d.id);
}
if(require.main===module){
 const args=process.argv.slice(2),remove=[];
 for(let i;(i=args.indexOf('--remove'))>=0;)remove.push(args.splice(i,2)[1]);
 try{
  if(!args.length&&!remove.length)throw Error('Aufruf: npm run publish-stand -- kennung=datei.json');
  const documents=Object.fromEntries(args.map(a=>{const i=a.indexOf('=');if(i<1)throw Error('Erwartet kennung=datei.json, nicht „'+a+'“.');return [a.slice(0,i),readJSON(a.slice(i+1))];}));
  console.log('stand/index.json enthält: '+publishStand(documents,{remove}).join(', '));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={publishStand};
