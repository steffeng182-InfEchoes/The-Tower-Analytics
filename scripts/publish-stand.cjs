// Veröffentlicht Stände aus dem Projekt-Chat (Account, Loadouts, Pläne, Dissonance, Recherchen, Szenarien, Prognose) verschlüsselt in stand/index.json.
// node scripts/publish-stand.cjs account=/pfad/account.json loadouts=/pfad/loadouts.json
// Die Kennung vor dem = ist öffentlich sichtbar, also neutral wählen. Eine vorhandene Kennung wird ersetzt, andere bleiben stehen.
// Die Klartext-Quellen gehören nie ins Repo. Format: docs/CHAT_STAND.md. --remove <kennung> entfernt einen Eintrag.
const path=require('node:path'),fs=require('node:fs');
const {seal,readJSON,writeJSON,HEAD}=require('./add-report.cjs');
const ROOT=path.join(__dirname,'..'),STATUS=['bestätigt','gerechnet','offen','beschlossen','Vorschlag'],AREAS=['attack','ultimate','defense','utility'];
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
   if(r.on!==undefined&&!day(r.on))fail('„'+r.name+'“ hat einen ungültigen Termin.');
  }
  if(!s.rows?.length&&!s.cards?.length&&!text(s.text))fail('„'+s.title+'“ ist leer.');
 }
 if(doc.kind==='forecast')checkForecast(doc.model,fail);
 else if(doc.kind==='scenario'||doc.model!==undefined)checkModel(doc.model,fail);
 if(doc.tiers===undefined)return;
 // Dissonance: je Tier und Typ die beste Wave (0 = nie gespielt), optional der im Spiel angezeigte Boost.
 if(!Array.isArray(doc.tiers)||!doc.tiers.length||new Set(doc.tiers.map(t=>t?.tier)).size!==doc.tiers.length)fail('tiers ist leer oder enthält ein Tier doppelt.');
 for(const t of doc.tiers){
  if(!Number.isInteger(t.tier)||t.tier<1)fail('Ungültiges Tier.');
  for(const area of AREAS){const c=t[area];if(!Number.isInteger(c?.wave)||c.wave<0||c.value!==undefined&&!(c.value>=1)||c.asOf!==undefined&&!day(c.asOf)||(c.wave||c.value)&&!c.asOf)fail('T'+t.tier+' '+area+' braucht Wave und Datum.');}
 }
}
// Prognose: Zwischenstände eigener Runs und ausgewertete Tests. Beschreibung: docs/FORECAST.md
function checkForecast(model,fail){
 const types=['farm',...AREAS],time=v=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(v||'')&&!Number.isNaN(Date.parse(v)),ids=new Set(),said=s=>s===undefined||['low','mid','high'].every(k=>s?.[k]>0);
 if(!Array.isArray(model?.tracks)||!Array.isArray(model.tests)||!(model.wall>0)||!/^\d{2}:\d{2}$/.test(model.night||''))fail('model braucht wall, night, tracks und tests.');
 for(const t of [...model.tracks,...model.tests]){if(!text(t?.id)||ids.has(t.id)||!types.includes(t.area)||!Number.isInteger(t.tier))fail('Eintrag ohne Kennung, doppelt oder ohne Tier und Typ: „'+t?.id+'“.');ids.add(t.id);}
 for(const t of model.tests)if(!text(t.title)||!time(t.since)||t.until!==undefined&&!time(t.until))fail('Test „'+t.id+'“ braucht Titel und Zeit mit Zeitzone.');
 for(const t of model.tracks){
  if(!time(t.start)||!Array.isArray(t.points)||!said(t.said))fail('Run „'+t.id+'“ braucht start mit Zeitzone und points.');
  let last={time:t.start,wave:0};for(const p of t.points){if(!time(p.time)||Date.parse(p.time)<=Date.parse(last.time)||!(p.wave>last.wave)||!said(p.said)||(p.attack===undefined)!==(p.regen===undefined)||p.attack!==undefined&&!(p.attack>0&&p.regen>0)||p.pool!==undefined&&!(p.pool>0&&p.attack>0))fail('Run „'+t.id+'“ hat einen ungültigen Zwischenstand bei W'+p.wave+'.');last=p;}
 }
}
// Szenarien: Hebel mit Kosten und Wirkung, dazu Szenarien aus Hebel und Ziel-Level. Beschreibung: docs/SCENARIOS.md
function checkModel(model,fail){
 const table=t=>Array.isArray(t)&&t.length>0&&t.every((p,i)=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&(!i||p[0]>t[i-1][0]));
 if(!Array.isArray(model?.levers)||!model.levers.length||!Array.isArray(model.scenarios)||!(model.speed>0))fail('model braucht speed, levers und scenarios.');
 const ids=new Set();
 for(const l of model.levers){
  if(!/^[a-z][a-z0-9-]*$/.test(l?.id||'')||ids.has(l.id))fail('Hebel ohne Kennung oder doppelt: „'+l?.id+'“.');ids.add(l.id);
  if(!text(l.name)||!['Labs','Stones','Coins','Spielweise'].includes(l.group)||!['belegt','gerechnet','angenommen'].includes(l.basis)||!Number.isFinite(l.max)||!Number.isFinite(l.goal))fail('Hebel „'+l.id+'“ ist unvollständig.');
  if(l.kind===undefined&&!(Array.isArray(l.row)&&l.row.length===2&&l.row.every(text)))fail('Hebel „'+l.id+'“ braucht row für das heutige Level.');
  for(const cost of ['days','coins','stones'])if(l[cost]!==undefined&&!table(l[cost]))fail('Hebel „'+l.id+'“ hat eine ungültige Tabelle „'+cost+'“.');
  for(const e of l.effects||[])if(!Array.isArray(e.on)||!e.on.length||!(e.add||e.factor||e.skip||e.rend||table(e.curve)))fail('Hebel „'+l.id+'“ hat eine ungültige Wirkung.');
 }
 const seen=new Set();
 for(const s of model.scenarios){
  if(!text(s?.id)||seen.has(s.id)||!text(s.title)||!s.set||!Object.keys(s.set).length)fail('Szenario unvollständig oder doppelt: „'+(s?.title||s?.id)+'“.');seen.add(s.id);
  for(const [id,level] of Object.entries(s.set))if(!ids.has(id)||!Number.isFinite(level))fail('Szenario „'+s.title+'“ nennt den unbekannten Hebel „'+id+'“.');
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
