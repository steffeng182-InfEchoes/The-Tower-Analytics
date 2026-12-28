// Trägt Battle Reports in reports/ ein. Prüft sie vorher mit dem Parser der App selbst.
// Einzeln: node scripts/add-report.cjs --mode dissonance --dissonance utility --strategy day report.txt
// Jeder Report wird für den öffentlichen Schlüssel in reports/index.json verschlüsselt. Lesen kann ihn nur die App
// mit dem privaten Schlüssel. Der steht nie im Repo, dieses Skript braucht ihn nicht.
// --replace überschreibt den Eintrag zum selben Reporttext, --init <ordner> legt ein neues Schlüsselpaar an.
// Mehrere: node scripts/add-report.cjs --batch eintraege.json   ([{rawText,mode,strategy,dissonanceType,playedAt,notes}])
process.env.TZ='Europe/Berlin'; // Battle Dates stehen ohne Zeitzone im Report.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),crypto=require('node:crypto');
const ROOT=path.join(__dirname,'..'),HEAD={format:'tower-analytics-feed',schemaVersion:2};
function loadApp(){
 const source=fs.readFileSync(path.join(ROOT,'index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1].replace(/start\(\);\s*$/,'');
 const context=vm.createContext({console,Date,Intl,BigInt,Set,Map,TextEncoder,performance,localStorage:{getItem:()=>null},document:{}});
 vm.runInContext(source,context);
 return vm.runInContext('({parseReport,deriveRunInfo,isDuplicateReport,normalizeRunMode,splitBattleReports,canonicalReport,validReportText,localDay,STRATEGY_LABELS,DISSONANCE_TYPES})',context);
}
const readJSON=file=>JSON.parse(fs.readFileSync(file,'utf8')),writeJSON=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,1)+'\n');
function initFeed(dir){
 if(fs.existsSync(path.join(dir,'index.json')))throw Error('Dort gibt es schon einen Schlüssel.');
 const jwk=crypto.generateKeyPairSync('ec',{namedCurve:'P-256'}).privateKey.export({format:'jwk'});
 fs.mkdirSync(dir,{recursive:true});writeJSON(path.join(dir,'index.json'),{...HEAD,publicKey:{x:jwk.x,y:jwk.y},files:[]});return jwk.d;
}
function seal(id,report,publicKey){
 const recipient=crypto.createPublicKey({key:{kty:'EC',crv:'P-256',...publicKey},format:'jwk'}),own=crypto.generateKeyPairSync('ec',{namedCurve:'P-256'}),jwk=own.publicKey.export({format:'jwk'});
 const aes=Buffer.from(crypto.hkdfSync('sha256',crypto.diffieHellman({privateKey:own.privateKey,publicKey:recipient}),'','tower-analytics-feed-v2',32)),iv=crypto.randomBytes(12);
 const cipher=crypto.createCipheriv('aes-256-gcm',aes,iv).setAAD(Buffer.from(id)),data=Buffer.concat([cipher.update(zlib.gzipSync(JSON.stringify(report))),cipher.final(),cipher.getAuthTag()]);
 return {id,key:Buffer.concat([Buffer.from([4]),Buffer.from(jwk.x,'base64url'),Buffer.from(jwk.y,'base64url')]).toString('base64'),iv:iv.toString('base64'),data:data.toString('base64')};
}
function addReports(entries,dir=path.join(ROOT,'reports'),{replace=false}={}){
 const app=loadApp(),index=readJSON(path.join(dir,'index.json')),months=new Map(index.files.map(f=>[f,readJSON(path.join(dir,f)).reports])),added=[],duplicates=[];
 for(const [i,entry] of entries.entries()){
  const fail=message=>{throw Error('Report '+(i+1)+': '+message+' Es wurde nichts geschrieben.');};
  const rawText=String(entry.rawText||'').replace(/\r\n?/g,'\n').trim();
  if(!app.validReportText(rawText)||app.splitBattleReports(rawText).length!==1)fail('Genau ein vollständiger Battle Report erwartet.');
  const parsed=app.parseReport(rawText);if(!parsed.acceptable)fail(parsed.issues.filter(x=>x.severity==='error').map(x=>x.message).join('; '));
  const mode=app.normalizeRunMode(entry.mode)||fail('Unbekannter Modus „'+entry.mode+'“.');
  if(entry.strategy&&!Object.hasOwn(app.STRATEGY_LABELS,entry.strategy))fail('Unbekannte Strategie „'+entry.strategy+'“.');
  if(entry.dissonanceType&&(mode!=='dissonance'||!Object.hasOwn(app.DISSONANCE_TYPES,entry.dissonanceType)))fail('Unpassende Dissonanz-Art „'+entry.dissonanceType+'“.');
  const ended=app.deriveRunInfo({...parsed.data,rawText}).battleEndedAt,playedAt=ended||(entry.playedAt?new Date(entry.playedAt).toISOString():fail('Kein Battle Date im Report; --played-at angeben.'));
  // Der Hash des ganzen Reports verrät nichts über den Inhalt, erkennt aber denselben Text wieder.
  const id=crypto.createHash('sha256').update(app.canonicalReport(rawText)).digest('hex').slice(0,24);
  const old=[...months.values()].find(list=>list.some(r=>r.id===id));
  if(old&&!replace){duplicates.push(i);continue;}
  const sealed=seal(id,{playedAt,mode,strategy:entry.strategy||'unknown',...(entry.dissonanceType?{dissonanceType:entry.dissonanceType}:{}),...(entry.notes?{notes:entry.notes}:{}),rawText},index.publicKey);
  if(old)old[old.findIndex(r=>r.id===id)]=sealed;
  else{const file=app.localDay(playedAt).slice(0,7)+'.json';if(!months.has(file))months.set(file,[]);months.get(file).push(sealed);}
  added.push({id,label:app.localDay(playedAt)+' T'+parsed.data.tier+' W'+parsed.data.wave+'  '+mode+(entry.dissonanceType?'/'+entry.dissonanceType:'')+'  '+(entry.strategy||'unknown')});
 }
 if(added.length){for(const [file,reports] of months)writeJSON(path.join(dir,file),{...HEAD,reports});writeJSON(path.join(dir,'index.json'),{...index,files:[...months.keys()].sort()});}
 return {added,duplicates};
}
if(require.main===module){
 const args=process.argv.slice(2),take=name=>{const i=args.indexOf('--'+name);return i<0?undefined:args.splice(i,2)[1];};
 const init=take('init');if(init){console.log('Privater Schlüssel (nicht ins Repo): '+initFeed(init));process.exit();}
 const replace=args.includes('--replace');if(replace)args.splice(args.indexOf('--replace'),1);
 const batch=take('batch'),options={mode:take('mode'),strategy:take('strategy'),dissonanceType:take('dissonance'),playedAt:take('played-at'),notes:take('notes')};
 try{
  const result=addReports(batch?JSON.parse(fs.readFileSync(batch,'utf8')):[{...options,rawText:fs.readFileSync(args[0]||0,'utf8')}],undefined,{replace});
  for(const r of result.added)console.log('neu  '+r.label);
  console.log(result.added.length+' neu, '+result.duplicates.length+' schon vorhanden');
 }catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={addReports,initFeed,seal,readJSON,writeJSON,HEAD};
