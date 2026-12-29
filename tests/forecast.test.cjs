// Synthetic runs and checkpoints only. Real ones live in the encrypted stand.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');const {IDBFactory}=require('fake-indexeddb');const {webcrypto}=require('node:crypto');
const {initFeed}=require('../scripts/add-report.cjs');const {publishStand}=require('../scripts/publish-stand.cjs');const F=require('../scenarios/forecast.js');
const HOUR=3600000,NOW=new Date();NOW.setHours(12,0,0,0);const now=NOW.getTime(),ago=h=>now-h*HOUR;
const run=(area,tier,wave,h,extra={})=>({area,tier,wave,hours:wave/620,end:ago(h),stopped:false,coins:1e9,cells:1000,...extra});
const point=(wave,h,attack,regen,extra={})=>({wave,time:ago(h),attack,regen,eased:true,boosted:true,...extra});
const ordered=f=>assert.ok(f.low<=f.mid&&f.mid<=f.high);

test('before the start the last comparable run counts, never a later one',()=>{
 const runs=[run('farm',8,6000,30),run('farm',8,3000,-5)],f=F.forecast({area:'farm',tier:8,start:now},{runs});
 ordered(f);assert.ok(f.low<6000&&f.high>6000);assert.equal(f.source.same,true);
 const up=F.forecast({area:'farm',tier:9,start:now},{runs}),far=F.forecast({area:'farm',tier:11,start:now},{runs});ordered(up);assert.ok(up.mid<f.mid&&far.mid<up.mid);
 assert.equal(F.forecast({area:'defense',tier:8,start:now},{runs}),null);
 // Stopped early by hand: the longer run before it says more.
 assert.equal(F.basis([run('farm',8,6000,30),run('farm',8,1200,5,{stopped:true})],{area:'farm',tier:8,at:now}).wave,6000);
});
test('a checkpoint sharpens the span: stronger enemy ends earlier, stronger regen later',()=>{
 const at=(attack,regen,extra)=>F.forecast({area:'attack',tier:10,start:ago(3),points:[point(1600,.1,attack,regen,extra)]},{},now),mid=at(2e10,1e12);
 ordered(mid);assert.equal(mid.source.kind,'live');assert.ok(at(8e10,1e12).mid<mid.mid&&at(2e10,2e12).mid>mid.mid);
 const open=at(2e10,1e12,{eased:false});assert.ok(open.high-open.low>mid.high-mid.low);
 // Regen x8 taken or not describes the same tower.
 assert.ok(Math.abs(at(2e10,1e12/F.RULE.boosted,{boosted:false}).mid-mid.mid)<1);
 // HP carries a run further, but counts less once Regen x8 cut it.
 const hp=(pool,extra)=>at(2e10,1e12,{pool,...extra});ordered(hp(2e13));assert.ok(hp(2e13).mid>mid.mid&&hp(6e13).mid>hp(2e13).mid);
 const thick=at(2e10,1e12/F.RULE.boosted,{boosted:false,pool:2e13});assert.ok(thick.mid<hp(2e13).mid&&thick.mid>mid.mid);
 assert.ok(at(2e10,1e12,{dome:true}).mid>mid.mid+100);
 // Already broken: never below the wave that was reached.
 assert.equal(at(1e15,1e9).low,1600);
});
test('an older run with checkpoints is shifted to the next tier',()=>{
 const tracks=[{id:'t',area:'ultimate',tier:9,start:ago(50),points:[point(4000,44,5e11,4e12)]}],f=t=>F.forecast({id:'x',area:'ultimate',tier:t,start:now},{tracks});
 for(const t of [8,9,10,11])ordered(f(t));assert.equal(f(10).source.kind,'track');assert.ok(f(8).mid>f(9).mid&&f(9).mid>f(10).mid&&f(10).mid>f(11).mid);
 assert.equal(F.forecast({id:'x',area:'ultimate',tier:10,start:ago(60)},{tracks}),null);
});
test('clock times start at the last checkpoint and follow the own pace',()=>{
 const runs=[run('attack',9,4960,40,{hours:8.33})],r={area:'attack',tier:9,start:now},f=F.forecast(r,{runs}),[early,mid,late]=f.clock(5000);
 assert.ok(early<mid&&mid<late);assert.ok(Math.abs(f.pace-620)<1);assert.ok((mid-now)/HOUR>8.3&&(mid-now)/HOUR<9.2);
 const later=F.forecast({...r,start:ago(4),points:[{wave:2000,time:now}]},{runs},now);assert.equal(later.clock(1500)[1],now);assert.equal(F.chance(later,1500),'erreicht');assert.ok(later.clock(2620)[0]-now>=HOUR*.99);
});
test('reports are matched to the started run and judged fairly',()=>{
 const start=ago(9),r={area:'attack',tier:9,start},done=run('attack',9,5000,.5,{hours:8.2,stopped:true});
 assert.equal(F.report(r,[run('attack',9,5000,20,{hours:8}),run('attack',8,5000,.5,{hours:8}),done]),done);
 const said={low:4000,mid:4500,high:5100};assert.equal(F.verdict(said,done),'voll');assert.equal(F.verdict(said,{wave:4200}),'getroffen');assert.equal(F.verdict(said,{wave:3000}),'kürzer');assert.equal(F.verdict(said,{wave:3000,stopped:true}),'beendet');assert.equal(F.verdict(said,{wave:5600}),'weiter');
});

const root=fs.mkdtempSync(path.join(os.tmpdir(),'fore-')),reportsDir=path.join(root,'reports'),dir=path.join(root,'stand'),SECRET=initFeed(reportsDir),json=f=>JSON.parse(fs.readFileSync(f,'utf8')),iso=t=>new Date(t).toISOString();
const real=Date.now(),doc=()=>({title:'Prognose',kind:'forecast',updatedAt:'2026-01-02',sections:[{title:'Info',text:'x'}],model:{wall:1,night:'20:30',tracks:[{id:'live',area:'attack',tier:10,start:iso(real-3*HOUR),said:{low:3000,mid:4000,high:5000},points:[{time:iso(real-HOUR),wave:1000,attack:5e9,regen:1e12,eased:true,boosted:true}]}],tests:[{id:'card',title:'Neue Card <b>',since:iso(real-30*HOUR),area:'farm',tier:8}]}});
test('publishing rejects broken checkpoints and tests',()=>{
 const bad=(change,message)=>{const d=doc();change(d.model);assert.throws(()=>publishStand({prognose:d},{dir,reportsDir}),message);};
 bad(m=>{m.tracks[0].points[0].regen=undefined;delete m.tracks[0].points[0].regen;},/Zwischenstand/);bad(m=>{m.tracks[0].points[0].pool=-1;},/Zwischenstand/);bad(m=>{m.tracks[0].start='2026-01-02T08:00';},/Zeitzone/);bad(m=>{m.tests[0].id='live';},/doppelt/);bad(m=>{m.tests[0].area='tournament';},/Typ/);bad(m=>{delete m.night;},/night/);
});
const waitFor=async fn=>{for(let i=0;i<200;i++){if(await fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('UI condition timed out');};
test('the forecast area plans, takes checkpoints, and compares with reports and tests',async()=>{
 publishStand({prognose:doc()},{dir,reportsDir});const files={'reports/index.json':json(path.join(reportsDir,'index.json')),'stand/index.json':json(path.join(dir,'index.json'))};
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://example.test/',runScripts:'dangerously',virtualConsole:vc,beforeParse(w){w.indexedDB=new IDBFactory();Object.assign(w,{TextEncoder,TextDecoder,Response,Blob,DecompressionStream});Object.defineProperty(w,'crypto',{value:webcrypto});w.scrollTo=()=>{};w.fetch=async url=>files[url]?{ok:true,status:200,json:async()=>structuredClone(files[url])}:{ok:false,status:404};w.localStorage.setItem('tower-chat-feed','on:local-player');w.localStorage.setItem('tower-chat-key',SECRET);}});
 const w=dom.window,$=s=>{const el=w.document.querySelector(s);assert.ok(el,s);return el;},text=()=>$('#view').textContent;
 try{
  for(const f of ['model','view','forecast','forecast-view'])w.eval(fs.readFileSync('scenarios/'+f+'.js','utf8'));
  await waitFor(()=>w.eval('state.stand?.documents.length&&!feedBusy'));
  const night=(id,h,wave)=>({id,tier:8,wave,realSeconds:36000,coinsEarned:'1000000000000',cellsEarned:'60000',killedBy:'Fast',detectedMode:'standard',modeEvidence:'manual-confirmed',runType:'overnight-afk',playedAt:iso(real-h*HOUR),stats:[]});
  w.eval(`state.runs=${JSON.stringify([night('a',72,6000),night('b',48,6050),night('c',5,7000)])};render()`);
  assert.match($('#forecast-line').textContent,/T10 Attack: W/);$('#forecast-line [data-tab="forecast"]').click();
  assert.match(text(),/T10 Attack läuft seit/);assert.match(text(),/aus deinem Zwischenstand bei W1000/);assert.match(text(),/Vor dem Start: W3000 bis W5000/);assert.match(text(),/T8 Farm/);assert.match(text(),/Rückrechnung: \d von 2 getroffen/);
  $('#point-wave').value='900';$('[data-point]').click();assert.match(text(),/war schon weiter/);
  $('#point-wave').value='1500';$('#point-attack').value='12,5 B';$('#point-regen').value='';$('[data-point]').click();assert.match(text(),/brauchen beide/);assert.equal($('#point-wave').value,'1500');
  $('#point-regen').value='1.6 T';$('#point-wall').value='x';$('[data-point]').click();assert.match(text(),/bleiben leer/);$('#point-wall').value='6 T';$('#point-tower').value='9,5 T';$('[data-point]').click();assert.match(text(),/bei W1500/);const saved=JSON.parse(w.localStorage.getItem('tower-forecast'));assert.equal(saved.runs[0].points[0].attack,12.5e9);assert.equal(saved.runs[0].points[0].pool,15.5e12);assert.ok(saved.runs[0].points[0].said.mid>1500);
  w.confirm=()=>true;$('[data-drop-run]').click();assert.doesNotMatch(text(),/läuft seit/);
  const pick=(s,v)=>{$(s).value=v;$(s).onchange();};pick('#plan-area','farm');pick('#plan-tier','8');assert.match(text(),/aus deinem letzten Run auf T8 \(W7000\)/);$('[data-start]').click();assert.match(text(),/T8 Farm läuft seit/);assert.equal(w.document.querySelector('#point-attack'),null);
  w.document.querySelector('#view [data-tab="tests"]').click();assert.match(text(),/Neue Card <b>/);assert.match(text(),/Waves \+16 %/);assert.match(text(),/2 Runs vorher, 1 nachher, noch wenig Daten/);
  $('#test-title').value='Eigener <i>';$('[data-save-test]').click();assert.match(text(),/Eigener <i>.*Wartet auf den ersten Run danach/);$('[data-drop-test]').click();assert.doesNotMatch(text(),/Eigener/);
  w.document.querySelector('#bottomnav [data-tab="account"]').click();assert.equal(w.document.querySelector('[data-stand="prognose"]'),null);assert.equal(errors.length,0);
 }finally{w.close();fs.rmSync(root,{recursive:true});}
});
