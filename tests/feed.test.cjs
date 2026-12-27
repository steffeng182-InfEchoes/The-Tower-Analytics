const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');const {IDBFactory}=require('fake-indexeddb');const {webcrypto}=require('node:crypto');
const {addReports,readFeed}=require('../scripts/add-report.cjs');
const html=fs.readFileSync('index.html','utf8');
const report=(wave=2632,date='Battle Date\tOct 17, 2026 22:02\n')=>`Battle Report\n${date}Real Time\t4h 51m 17s\nTier\t4\nWave\t${wave}\nCoins Earned\t274,31M\nCells Earned\t1,43K`;
const waitFor=async fn=>{for(let i=0;i<200;i++){if(await fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('UI condition timed out');};
const tempDir=()=>fs.mkdtempSync(path.join(os.tmpdir(),'feed-'));
function serve(entries){return async url=>{const body=url==='reports/index.json'?{format:'tower-analytics-feed',schemaVersion:1,files:['2026-10.json']}:{format:'tower-analytics-feed',schemaVersion:1,reports:entries};return {ok:true,status:200,json:async()=>structuredClone(body)};};}
function boot({fetch,idb=new IDBFactory(),choice}={}){const errors=[],calls=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));const dom=new JSDOM(html,{url:'https://example.test/The-Tower-Analytics/',runScripts:'dangerously',virtualConsole:vc,beforeParse(w){w.indexedDB=idb;w.TextEncoder=TextEncoder;Object.defineProperty(w,'crypto',{value:webcrypto});w.confirm=()=>true;w.fetch=(...a)=>{calls.push(a[0]);return fetch(...a);};if(choice)w.localStorage.setItem('tower-chat-feed',choice);}});return {w:dom.window,d:dom.window.document,errors,calls,idb};}
const entry=(extra={})=>({id:'2026-10-17-t4-w2632',playedAt:'2026-10-17T20:02:00.000Z',mode:'standard',strategy:'day',rawText:report(),...extra});

test('feed stays off until chosen, then imports once and survives reload without duplicates',async()=>{const a=boot({fetch:serve([entry()])});try{
 await waitFor(()=>a.d.querySelector('#feed-offer'));assert.equal(a.calls.length,0);
 await a.d.querySelector('#feed-offer [data-feed="on"]').onclick();
 assert.equal(a.w.eval('state.runs.length'),1);assert.equal(a.w.eval('isFarmingRun(state.runs[0])'),true);assert.equal(a.w.eval('resolveRunMode(state.runs[0]).source'),'chat-feed');assert.match(a.d.querySelector('#view').textContent,/1 neuer Report aus dem Chat/);assert.equal(a.d.querySelector('#feed-offer'),null);
 const b=boot({fetch:serve([entry()]),idb:a.idb,choice:'on:local-player'});try{await waitFor(()=>b.w.eval('state.feed?.total')===1);assert.equal(b.w.eval('state.runs.length'),1);assert.equal(b.w.eval('state.feed.added'),0);}finally{b.w.close();}
 assert.equal(a.errors.length,0);}finally{a.w.close();}});
test('declining hides the offer and never fetches',async()=>{const a=boot({fetch:serve([entry()])});try{await waitFor(()=>a.d.querySelector('#feed-offer'));await a.d.querySelector('[data-feed="off"]').onclick();assert.equal(a.d.querySelector('#feed-offer'),null);assert.equal(await a.w.eval('syncFeed()'),null);assert.equal(a.calls.length,0);}finally{a.w.close();}});
test('a pasted report is completed with chat context but manual choices and notes win',async()=>{const a=boot({fetch:serve([entry({mode:'dissonance',dissonanceType:'utility'}),entry({id:'2026-10-17-t4-w2700',rawText:report(2700)})])});try{
 await waitFor(()=>a.d.querySelector('#feed-offer'));a.w.pasted=report().replaceAll('\t','  ')+'\n\n'+report(2700);await a.w.eval('importMultipleReports(pasted)');
 await a.w.eval("allRuns().then(rows=>{const r=rows.find(x=>x.wave===2700);return putRun({...r,detectedMode:'tournament',modeEvidence:'manual-confirmed',notes:'eigene Notiz'});})");
 await a.d.querySelector('[data-feed="on"]').onclick();assert.equal(a.w.eval('state.runs.length'),2);
 assert.equal(a.w.eval('effectiveRunMode(state.runs.find(r=>r.wave===2632))'),'dissonance');assert.equal(a.w.eval('state.runs.find(r=>r.wave===2632).dissonanceType'),'utility');
 assert.equal(a.w.eval('effectiveRunMode(state.runs.find(r=>r.wave===2700))'),'tournament');assert.equal(a.w.eval('state.runs.find(r=>r.wave===2700).notes'),'eigene Notiz');
 }finally{a.w.close();}});
test('later feed corrections update feed runs; failed requests leave stored runs alone',async()=>{let fetch=serve([entry()]);const a=boot({fetch:(...x)=>fetch(...x),choice:'on:local-player'});try{
 await waitFor(()=>a.w.eval('state.runs.length')===1);fetch=serve([entry({mode:'dissonance',dissonanceType:'attack'})]);await a.w.eval('syncFeed()');assert.equal(a.w.eval('effectiveRunMode(state.runs[0])'),'dissonance');
 fetch=async()=>({ok:false,status:404});const result=await a.w.eval('syncFeed()');assert.match(result.error,/404/);assert.equal((await a.w.eval('allRuns()')).length,1);
 }finally{a.w.close();}});
test('a sync during typing never replaces the import form',async()=>{const a=boot({fetch:serve([entry()])});try{await waitFor(()=>a.d.querySelector('#feed-offer'));a.d.querySelector('#bottomnav [data-tab="import"]').click();a.d.querySelector('#raw').value='halb getippt';a.w.localStorage.setItem('tower-chat-feed','on:local-player');await a.w.eval('syncFeed()');assert.equal(a.d.querySelector('#raw').value,'halb getippt');assert.equal(a.w.eval('state.runs.length'),1);}finally{a.w.close();}});
test('unreadable feed entries are skipped, valid ones still arrive',async()=>{const a=boot({fetch:serve([entry(),{id:'kaputt',rawText:'Battle Report\nTier 4'},{id:'<img>',rawText:report(9)}]),choice:'on:local-player'});try{await waitFor(()=>a.w.eval('state.feed?.total')===1);assert.equal(a.w.eval('state.feed.invalid'),2);assert.equal(a.w.eval('state.runs.length'),1);}finally{a.w.close();}});
test('add-report validates with the app parser, deduplicates and sorts into monthly files',()=>{const dir=tempDir();
 const first=addReports([{rawText:report(),mode:'standard',strategy:'day'},{rawText:report(50,''),mode:'dissonance',dissonanceType:'defense',playedAt:'2026-11-02T10:00:00Z'}],dir);assert.deepEqual(first.added.map(r=>r.id),['2026-10-17-t4-w2632','2026-11-02-t4-w50']);
 assert.equal(addReports([{rawText:report().replace('274,31M','274.31M'),mode:'standard'}],dir).duplicates.length,1);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'index.json'))).files,['2026-10.json','2026-11.json']);
 for(const bad of [{rawText:'Battle Report\nTier\t4',mode:'standard'},{rawText:report(3),mode:'quatsch'},{rawText:report(3,''),mode:'standard'},{rawText:report(3),mode:'standard',dissonanceType:'attack'}])assert.throws(()=>addReports([bad],dir),/nichts geschrieben/);
 assert.equal(readFeed(dir).length,2);});
test('published reports are complete, unique and readable by the app',()=>{const all=readFeed('reports');assert.ok(all.length>0);assert.equal(new Set(all.map(r=>r.id)).size,all.length);const dir=tempDir(),again=addReports(all,dir);assert.equal(again.added.length,all.length);assert.equal(again.duplicates.length,0);});
