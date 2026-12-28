const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');const {IDBFactory}=require('fake-indexeddb');const {webcrypto}=require('node:crypto');
const {initFeed}=require('../scripts/add-report.cjs');const {publishStand}=require('../scripts/publish-stand.cjs');
const html=fs.readFileSync('index.html','utf8');
const waitFor=async fn=>{for(let i=0;i<200;i++){if(await fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('UI condition timed out');};
const root=fs.mkdtempSync(path.join(os.tmpdir(),'stand-')),reportsDir=path.join(root,'reports'),dir=path.join(root,'stand'),SECRET=initFeed(reportsDir);
const read=file=>JSON.parse(fs.readFileSync(file,'utf8')),today=new Date().toISOString().slice(0,10);
const account=(extra={})=>({title:'Account-Stand',kind:'account',updatedAt:today,sections:[
 {title:'Bestände',rows:[{name:'Testwert <b>',value:'12,5 T',asOf:today,next:'3 B'},{name:'Alter Wert',value:'7',asOf:'2020-01-31',status:'gerechnet',note:'Hinweis'}]},
 {title:'Labs',asOf:today,rows:[{name:'Testlab',value:'L9'}]}],...extra});
const loadouts={title:'Loadouts',kind:'loadout',updatedAt:today,sections:[{title:'Farm',asOf:today,cards:['Card A','Card B'],text:'Hinweis',links:[{url:'https://example.test/x',title:'Quelle'}]}]};
const publish=docs=>{publishStand(docs,{dir,reportsDir});return read(path.join(dir,'index.json'));};
const server=files=>async url=>{const value=files()[url];return value?{ok:true,status:200,json:async()=>structuredClone(value)}:{ok:false,status:404};};
const feed=stand=>()=>({'reports/index.json':read(path.join(reportsDir,'index.json')),...(stand?{'stand/index.json':stand}:{})});
function boot({fetch,choice='on:local-player',secret=SECRET,cache}){const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));const dom=new JSDOM(html,{url:'https://example.test/',runScripts:'dangerously',virtualConsole:vc,beforeParse(w){w.indexedDB=new IDBFactory();Object.assign(w,{TextEncoder,TextDecoder,Response,Blob,DecompressionStream});Object.defineProperty(w,'crypto',{value:webcrypto});w.fetch=fetch;if(choice)w.localStorage.setItem('tower-chat-feed',choice);if(secret)w.localStorage.setItem('tower-chat-key',secret);if(cache)w.localStorage.setItem('tower-chat-stand',cache);}});return {w:dom.window,d:dom.window.document,errors};}
const openAccount=a=>a.d.querySelector('#bottomnav [data-tab="account"]').click();

test('the account tab shows dated values, marks old and calculated ones, and switches documents',async()=>{const a=boot({fetch:server(feed(publish({account:account(),loadouts})))});try{
 await waitFor(()=>a.w.eval('state.stand?.documents.length')===2);openAccount(a);const box=a.d.querySelector('#chat-stand');
 assert.match(box.textContent,/Account-Stand/);const review=box.querySelector('[data-stand-section="review"]');assert.match(review.textContent,/Veraltet oder offen \(1\).*Alter Wert.*Bestände/);assert.equal(review.open,false);review.remove();const rows=[...box.querySelectorAll('.stand-row')];assert.equal(rows.length,3);
 assert.match(rows[0].textContent,/Testwert <b>.*12,5 T.*nächste Stufe: 3 B/);assert.equal(rows[0].querySelector('.old'),null);
 assert.match(rows[1].textContent,/31\.01\.2020 · gerechnet · Hinweis/);assert.ok(rows[1].querySelector('.old'));
 box.querySelector('[data-stand="loadouts"]').click();assert.match(box.textContent,/Cards \(2\)/);assert.equal(box.querySelectorAll('.pill').length,2);assert.equal(box.querySelector('a').href,'https://example.test/x');
 a.d.querySelector('#bottomnav [data-tab="dashboard"]').click();openAccount(a);assert.equal(a.d.querySelector('[data-stand="loadouts"]').getAttribute('aria-pressed'),'true');
 assert.equal(a.errors.length,0);}finally{a.w.close();}});
test('an update refreshes the open tab without discarding typed input or opened sections',async()=>{let stand=publish({account:account()});const a=boot({fetch:server(()=>feed(stand)())});try{
 await waitFor(()=>a.w.eval('state.stand?.documents.length&&!feedBusy'));openAccount(a);a.d.querySelector('#entry-name').value='halb getippt';
 const labs=()=>a.d.querySelector('[data-stand-section="account/Labs"]');labs().open=true;await waitFor(()=>a.w.eval('state.standOpen?.["account/Labs"]'));
 const next=account();next.sections[0].rows[0].value='99 T';stand=publish({account:next});await a.w.eval('syncFeed()');
 assert.match(a.d.querySelector('#chat-stand').textContent,/99 T/);assert.equal(a.d.querySelector('#entry-name').value,'halb getippt');assert.equal(labs().open,true);
 }finally{a.w.close();}});
test('offline shows the cached copy; a missing file neither breaks reports nor adds an empty area',async()=>{const stand=publish({account:account()});
 const a=boot({fetch:async()=>{throw Error('offline');},cache:JSON.stringify(stand)});try{await waitFor(()=>a.w.eval('state.stand?.error'));openAccount(a);assert.match(a.d.querySelector('#chat-stand').textContent,/12,5 T/);assert.match(a.d.querySelector('#chat-stand').textContent,/zuletzt geladene Fassung/);}finally{a.w.close();}
 const b=boot({fetch:server(feed(null))});try{await waitFor(()=>b.w.eval('state.feed&&!feedBusy'));assert.equal(b.w.eval('state.feed.error'),undefined);openAccount(b);assert.equal(b.d.querySelectorAll('.stand-row').length,0);assert.ok(b.d.querySelector('#account-entry'));}finally{b.w.close();}});
test('without the matching key, or on another profile, nothing is shown',async()=>{const stand=publish({account:account()});
 const a=boot({fetch:server(feed(stand)),secret:initFeed(path.join(root,'other'))});try{await waitFor(()=>a.w.eval('state.stand?.error'));openAccount(a);assert.doesNotMatch(a.d.querySelector('#view').textContent,/Testwert/);}finally{a.w.close();}
 const b=boot({fetch:server(feed(stand))});try{await waitFor(()=>b.w.eval('state.stand?.documents.length'));b.w.eval("PLAYER='someone-else'");openAccount(b);assert.equal(b.d.querySelector('#chat-stand').textContent,'');}finally{b.w.close();}});
test('publish-stand replaces by id, keeps others, rejects bad input and never writes plain text',()=>{fs.rmSync(dir,{recursive:true,force:true});const first=publish({account:account(),loadouts}),second=publish({account:account()});
 assert.deepEqual(second.documents.map(d=>d.id),['account','loadouts']);assert.notEqual(second.documents[0].data,first.documents[0].data);assert.equal(second.documents[1].data,first.documents[1].data);assert.doesNotMatch(JSON.stringify(second),/Testwert|Bestände|Loadouts|Farm/);
 const section=s=>account({sections:[s]}),bad=[section({title:'X',rows:[{name:'A',value:'1'}]}),section({title:'X',rows:[{name:'A',value:'1',asOf:'28.12.'}]}),section({title:'X',rows:[{name:'A',value:'1',asOf:today,status:'vielleicht'}]}),section({title:'X',cards:['A','A']}),section({title:'X'}),section({title:'X',text:'a',links:[{url:'javascript:alert(1)'}]}),account({updatedAt:'heute'})];
 for(const doc of bad)assert.throws(()=>publish({account:doc}),/nichts geschrieben/);assert.throws(()=>publish({'../x':account()}),/Kennung/);assert.deepEqual(read(path.join(dir,'index.json')),second);
 publishStand({},{dir,reportsDir,remove:['loadouts']});assert.deepEqual(read(path.join(dir,'index.json')).documents.map(d=>d.id),['account']);});
const report=(tier,wave,{coins='100,00B',cells='10,00K',enemies=100000,day=1}={})=>'Battle Report\nBattle Date\tDec '+String(day).padStart(2,'0')+', 2026 06:00\nGame Time\t10h 0m 0s\nReal Time\t5h 0m 0s\nTier\t'+tier+'\nWave\t'+wave+'\nKilled By\tFast\nCoins Earned\t'+coins+'\nCells Earned\t'+cells+'\nTotal Enemies\nTotal Enemies\t'+enemies;
const run=(id,text,extra)=>({id,playedAt:'2026-12-0'+id.slice(-1)+'T06:00:00.000Z',rawText:text,...extra});
const addRuns=(a,entries)=>{a.w.testEntries=entries;return a.w.eval('(async()=>{const x=prepareFeedRuns(testEntries,PLAYER);if(x.invalid)throw Error("invalid");for(const r of x.prepared)await putRun(r);await refresh();})()');};
const never={wave:0},played=(wave,value)=>({wave,...(value?{value}:{}),asOf:today});
const dissonance={title:'Dissonance',kind:'dissonance',updatedAt:today,sections:[{title:'Hinweis',text:'x'}],tiers:[{tier:9,attack:played(5000,5.1),ultimate:never,defense:played(1000),utility:never},{tier:10,attack:played(2000),ultimate:never,defense:never,utility:never}]};

test('the Dissonance table takes better reports over, shows echo and warns about the order',async()=>{const a=boot({fetch:server(feed(publish({dissonance})))});try{
 await waitFor(()=>a.w.eval('state.stand?.documents.length&&!feedBusy'));
 assert.equal(a.w.eval('dissoBoost("attack",5000)'),5);assert.equal(a.w.eval('dissoBoost("utility",9000)'),3);assert.ok(Math.abs(a.w.eval('dissoBoost("defense",1000)')-1.2393)<.001);
 openAccount(a);const stand=()=>a.d.querySelector('#chat-stand'),rows=()=>[...stand().querySelectorAll('.disso tbody tr')].map(r=>r.textContent);
 assert.match(rows()[0],/^T10~x1,82W2000/);assert.match(rows()[1],/^T9x5,10W5000/);assert.match(stand().textContent,/Turnier zählt nur das Echo aller Tiers: Attack x1,02/);
 await addRuns(a,[run('a1',report(10,3000),{mode:'dissonance',dissonanceType:'attack'}),run('a2',report(10,4000),{mode:'standard'})]);
 assert.match(rows()[0],/^T10~x2,66W3000/);
 const area=stand().querySelector('#disso-area');area.value='defense';area.onchange();assert.match(stand().textContent,/zuerst Attack und UW dran/);
 }finally{a.w.close();}});
test('the swap list compares two loadouts and keeps its ticks',async()=>{
 const sets={...loadouts,sections:[{title:'Farm',asOf:today,cards:['Coins','Health'],rows:[{name:'Armor',value:'A'},{name:'Core',value:'C'}]},{title:'Turnier',asOf:today,cards:['Health','Damage'],rows:[{name:'Armor',value:'B'},{name:'Core',value:'C'},{name:'Range',value:'Maximum'}]}]};
 const a=boot({fetch:server(feed(publish({loadouts:sets})))});try{await waitFor(()=>a.w.eval('state.stand?.documents.length&&!feedBusy'));openAccount(a);a.d.querySelector('[data-stand="loadouts"]').click();
 const steps=()=>[...a.d.querySelectorAll('.stand-check')].map(x=>x.textContent);
 assert.deepEqual(steps(),['Armor: A (bisher B)','Range: für „Farm“ ist nichts hinterlegt (bisher Maximum)','Card Damage gegen Coins tauschen']);
 const tick=a.d.querySelector('[data-swap]');tick.checked=true;tick.onchange();a.w.eval('render()');assert.equal(a.d.querySelectorAll('[data-swap]:checked').length,1);assert.match(a.d.querySelector('#chat-stand').textContent,/1 von 3 erledigt/);
 a.d.querySelector('#swap-reset').click();assert.equal(a.d.querySelectorAll('[data-swap]:checked').length,0);}finally{a.w.close();}});
test('the dashboard shows the next dated plans and compares farm runs by their parts',async()=>{
 const plan={title:'Pläne',kind:'plan',updatedAt:today,sections:[{title:'Runs',asOf:today,rows:[{name:'Gestern',value:'x',on:'2020-01-01'},{name:'Bald',value:'T11',on:'2099-01-02',status:'Vorschlag'},{name:'Regel',value:'y',status:'beschlossen'}]}]};
 const a=boot({fetch:server(feed(publish({plaene:plan})))});try{await waitFor(()=>a.w.eval('state.stand?.documents.length&&!feedBusy'));
 const next=()=>a.d.querySelector('#chat-today').textContent;assert.match(next(),/Bald.*Vorschlag/);assert.doesNotMatch(next(),/Gestern|Regel/);
 a.w.eval('state.compareDays=0');await addRuns(a,[run('b1',report(9,1000),{mode:'standard',strategy:'overnight-afk'}),run('b2',report(9,1000,{coins:'200,00B',enemies:200000,day:2}),{mode:'standard',strategy:'overnight-afk'}),run('b3',report(8,1000),{mode:'dissonance',dissonanceType:'attack',strategy:'day'})]);
 const text=a.d.querySelector('#run-compare').textContent;assert.match(text,/T9 · Nacht-AFK/);assert.doesNotMatch(text,/T8/);assert.match(text,/Coins\/h \+100 % gegenüber dem Run davor\. Davon Coins pro Gegner ±0 %, Gegner pro Wave \+100 %, Waves pro Stunde ±0 %/);assert.match(text,/150 Gegner pro Wave/);
 a.d.querySelector('#open-plan').click();assert.match(a.d.querySelector('#chat-stand h1').textContent,/Pläne/);assert.match(a.d.querySelector('#chat-stand').textContent,/vorbei/);}finally{a.w.close();}});
test('publish-stand rejects broken plan dates and Dissonance tables',()=>{
 const tier=dissonance.tiers[0],bad=[{...dissonance,tiers:[]},{...dissonance,tiers:[tier,tier]},{...dissonance,tiers:[{...tier,attack:{wave:5000}}]},{...dissonance,tiers:[{tier:9,attack:never}]},account({sections:[{title:'X',asOf:today,rows:[{name:'A',value:'1',on:'morgen'}]}]})];
 for(const doc of bad)assert.throws(()=>publish({x:doc}),/nichts geschrieben/);});
test('the published stand contains sealed entries only',()=>{const file=read('stand/index.json');assert.deepEqual(fs.readdirSync('stand'),['index.json']);assert.deepEqual(Object.keys(file).sort(),['documents','format','publicKey','schemaVersion']);assert.deepEqual(file.publicKey,read('reports/index.json').publicKey);assert.deepEqual(Object.keys(file.publicKey).sort(),['x','y']);assert.ok(file.documents.length>0);
 for(const d of file.documents)assert.deepEqual(Object.keys(d).sort(),['data','id','iv','key']);});
