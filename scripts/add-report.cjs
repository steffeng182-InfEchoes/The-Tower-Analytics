// Trägt Battle Reports in reports/ ein. Prüft sie vorher mit dem Parser der App selbst.
// Einzeln: node scripts/add-report.cjs --mode dissonance --dissonance utility --strategy day report.txt
// Mehrere: node scripts/add-report.cjs --batch eintraege.json   ([{rawText,mode,strategy,dissonanceType,playedAt,notes}])
process.env.TZ='Europe/Berlin'; // Battle Dates stehen ohne Zeitzone im Report.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ROOT=path.join(__dirname,'..'),HEAD={format:'tower-analytics-feed',schemaVersion:1};
function loadApp(){
 const source=fs.readFileSync(path.join(ROOT,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1].replace(/start\(\);\s*$/,'');
 const context=vm.createContext({console,Date,Intl,BigInt,Set,Map,TextEncoder,performance,localStorage:{getItem:()=>null},document:{}});
 vm.runInContext(source,context);
 return vm.runInContext('({parseReport,deriveRunInfo,isDuplicateReport,normalizeRunMode,splitBattleReports,validReportText,localDay,STRATEGY_LABELS,DISSONANCE_TYPES})',context);
}
function readFeed(dir){
 const reports=[];if(!fs.existsSync(path.join(dir,'index.json')))return reports;
 for(const file of JSON.parse(fs.readFileSync(path.join(dir,'index.json'),'utf8')).files)reports.push(...JSON.parse(fs.readFileSync(path.join(dir,file),'utf8')).reports);
 return reports;
}
function writeFeed(dir,reports){
 fs.mkdirSync(dir,{recursive:true});const months=new Map();
 for(const r of [...reports].sort((a,b)=>a.playedAt.localeCompare(b.playedAt)||a.id.localeCompare(b.id))){const key=r.id.slice(0,7);if(!months.has(key))months.set(key,[]);months.get(key).push(r);}
 const files=[...months.keys()].sort().map(m=>m+'.json');
 for(const [month,list] of months)fs.writeFileSync(path.join(dir,month+'.json'),JSON.stringify({...HEAD,reports:list},null,1)+'\n');
 fs.writeFileSync(path.join(dir,'index.json'),JSON.stringify({...HEAD,files},null,1)+'\n');
}
function addReports(entries,dir=path.join(ROOT,'reports')){
 const app=loadApp(),feed=readFeed(dir),known=feed.map(r=>({...app.parseReport(r.rawText).data,rawText:r.rawText})),ids=new Set(feed.map(r=>r.id)),added=[],duplicates=[];
 for(const [i,entry] of entries.entries()){
  const fail=message=>{throw Error('Report '+(i+1)+': '+message+' Es wurde nichts geschrieben.');};
  const rawText=String(entry.rawText||'').replace(/\r\n?/g,'\n').trim();
  if(!app.validReportText(rawText)||app.splitBattleReports(rawText).length!==1)fail('Genau ein vollständiger Battle Report erwartet.');
  const parsed=app.parseReport(rawText);if(!parsed.acceptable)fail(parsed.issues.filter(x=>x.severity==='error').map(x=>x.message).join('; '));
  const mode=app.normalizeRunMode(entry.mode)||fail('Unbekannter Modus „'+entry.mode+'“.');
  if(entry.strategy&&!Object.hasOwn(app.STRATEGY_LABELS,entry.strategy))fail('Unbekannte Strategie „'+entry.strategy+'“.');
  if(entry.dissonanceType&&(mode!=='dissonance'||!Object.hasOwn(app.DISSONANCE_TYPES,entry.dissonanceType)))fail('Unpassende Dissonanz-Art „'+entry.dissonanceType+'“.');
  const ended=app.deriveRunInfo({...parsed.data,rawText}).battleEndedAt,playedAt=ended||(entry.playedAt?new Date(entry.playedAt).toISOString():fail('Kein Battle Date im Report; --played-at angeben.'));
  if(app.isDuplicateReport(parsed.data,rawText,known)){duplicates.push(i);continue;}
  const base=app.localDay(playedAt)+'-t'+parsed.data.tier+'-w'+parsed.data.wave;let id=base;for(let n=2;ids.has(id);n++)id=base+'-'+n;
  const report={id,playedAt,mode,strategy:entry.strategy||'unknown',...(entry.dissonanceType?{dissonanceType:entry.dissonanceType}:{}),...(entry.notes?{notes:entry.notes}:{}),rawText};
  ids.add(id);known.push({...parsed.data,rawText});added.push(report);
 }
 if(added.length)writeFeed(dir,[...feed,...added]);
 return {added,duplicates};
}
if(require.main===module){
 const args=process.argv.slice(2),take=name=>{const i=args.indexOf('--'+name);return i<0?undefined:args.splice(i,2)[1];};
 const batch=take('batch'),options={mode:take('mode'),strategy:take('strategy'),dissonanceType:take('dissonance'),playedAt:take('played-at'),notes:take('notes')};
 try{
  const result=addReports(batch?JSON.parse(fs.readFileSync(batch,'utf8')):[{...options,rawText:fs.readFileSync(args[0]||0,'utf8')}]);
  for(const r of result.added)console.log('neu       '+r.id+'  '+r.mode+(r.dissonanceType?'/'+r.dissonanceType:'')+'  '+r.strategy);
  console.log(result.added.length+' neu, '+result.duplicates.length+' schon vorhanden');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={addReports,readFeed};
