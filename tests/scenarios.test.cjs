// Synthetic levels and costs only. Real ones live in the encrypted stand.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {JSDOM,VirtualConsole}=require('jsdom');const {IDBFactory}=require('fake-indexeddb');const {webcrypto}=require('node:crypto');
const {initFeed}=require('../scripts/add-report.cjs');const {publishStand}=require('../scripts/publish-stand.cjs');const M=require('../scenarios/model.js');
const today=new Date().toISOString().slice(0,10);
const model=(extra={})=>({speed:2,lanes:2,stonesPerWeek:100,levers:[
 {id:'lab',group:'Labs',name:'Testlab',row:['Labs','Testlab'],max:20,goal:10,basis:'belegt',days:[[0,0],[20,40]],effects:[{on:['P','C','W'],add:.1}]},
 {id:'regen',group:'Stones',name:'Testregen',row:['Labs','Testregen'],max:20,goal:10,basis:'gerechnet',stones:[[0,0],[20,400]],effects:[{on:['regen'],curve:[[1,1],[20,20]]}]},
 {id:'gt',group:'Labs',name:'Tower',row:['Labs','Tower'],max:9,goal:5,basis:'gerechnet'},{id:'bh',group:'Stones',name:'Hole',row:['Labs','Hole'],max:9,goal:5,basis:'gerechnet'},
 {id:'rend',group:'Coins',name:'Testrend',row:['Labs','Testrend'],read:'rend',max:100,goal:50,basis:'gerechnet',coins:[[0,0],[100,1e12]],effects:[{on:['P'],rend:true}]},
 {id:'tier',group:'Spielweise',name:'Nacht-Tier',kind:'tier',max:12,goal:9,basis:'gerechnet'}],
 pairs:[{levers:['gt','bh'],on:'coins',both:.02,alone:.002}],scenarios:[{id:'a',title:'Schaden <b>',set:{lab:10}},{id:'b',title:'Überleben',set:{regen:10}},{id:'c',title:'Rend',set:{rend:50}},{id:'done',title:'Schon fertig',set:{lab:1}}],...extra});
const account={title:'Account-Stand',kind:'account',updatedAt:today,sections:[{title:'Labs',asOf:today,rows:[['Testlab','L2, x1,2'],['Testregen','L5'],['Tower','L3'],['Hole','3'],['Testrend','gesperrt'],['Stones','50']].map(([name,value])=>({name,value}))}]};
const levels={lab:2,regen:5,gt:3,bh:3,rend:0,tier:8};
const base={wave:6000,tier:8,skipAttack:.3,skipHealth:.3,shares:{P:.05,C:.8,W:.15},coins:1e11,cells:5000},bases={farm:base,tournament:{...base,wave:1200},utility:{...base,wave:3000},defense:{...base,wave:1500}};
const run=set=>M.evaluate(model(),set,{levels,bases,speed:2});

test('nothing changed means nothing gained; spans are ordered and contain the middle',()=>{
 for(const r of Object.values(run({}).result))for(const k of ['low','mid','high'])assert.ok(Math.abs(r[k]/r.now-1)<1e-4);
 for(const set of [{lab:10},{regen:10},{rend:100},{tier:10},{gt:5,bh:5}])for(const r of Object.values(run(set).result)){assert.ok(r.low<=r.mid+1e-6&&r.mid<=r.high+1e-6);}
});
test('damage carries Defense, survival carries farming, and a harder tier shortens the run',()=>{
 const damage=run({lab:10}).result,survive=run({regen:10}).result;
 assert.ok(damage.defense.mid-damage.defense.now>50);assert.ok(damage.farm.mid-damage.farm.now<survive.farm.mid-survive.farm.now);
 assert.ok(Math.abs(survive.defense.high-survive.defense.now)<1);assert.ok(survive.cells.low>survive.cells.now);
 assert.ok(run({tier:9}).result.farm.high<6000);assert.ok(run({tier:7}).result.farm.low>6000);
});
test('Rend Armor touches projectiles only and needs many hits',()=>{
 assert.equal(M.rend(0,300,true),1);assert.ok(M.rend(50,15,false)<1.05);assert.ok(M.rend(50,300,true)>1.5);assert.ok(M.rend(299,1e5,true)<=8);
 const noShots=M.evaluate(model(),{rend:100},{levels,bases:{defense:{...bases.defense,shares:{P:0,C:.5,W:.5}}}}).result.defense;assert.ok(Math.abs(noShots.high-noShots.now)<1);
});
test('costs start at the current level, follow lab speed, and finished steps drop out',()=>{
 const p=run({lab:10,regen:10,rend:50});assert.equal(p.cost.days,16);assert.equal(p.cost.stones,100);assert.equal(p.cost.coins,5e11);
 assert.equal(M.evaluate(model(),{lab:10},{levels,bases,speed:4}).cost.days,8);assert.equal(run({lab:1,regen:5}).active.length,0);
 assert.equal(M.evaluate(model(),{lab:10},{levels:{...levels,lab:null},bases}).active.length,0);
 const both=run({gt:5,bh:5}).result.coins.mid,alone=run({gt:5}).result.coins.mid;assert.ok(Math.abs(both/1e11-1.04)<.001&&alone/1e11<1.005);
});
test('levels are read from the wording of the account document',()=>{
 const a=(value,next)=>({sections:[{title:'S',rows:[{name:'R',value,next}]}]}),l=x=>({row:['S','R'],...x});
 assert.equal(M.readLevel(l(),a('L36, x1,72')),36);assert.equal(M.readLevel(l(),a('12,5 %')),12.5);assert.equal(M.readLevel(l({read:'plus'}),a('x1,24')),24);
 assert.equal(M.readLevel(l({read:'price',prices:{84:7}}),a('x99','84 Stones')),7);assert.equal(M.readLevel(l({read:'price',prices:{}}),a('x99','84 Stones')),null);
 assert.equal(M.readLevel(l({read:'rend'}),a('gesperrt')),0);assert.equal(M.readLevel(l(),{sections:[]}),null);
});

test('a finished dissonance run is projected to the next tier, levers count from there',()=>{
 const full={...base,tier:10,wave:M.FULL,next:11,shares:{P:.1,C:.9,W:0}},go=(set,b=full)=>M.evaluate(model(),set,{levels,bases:{attack:b,ultimate:b}}).result;
 const none=go({});for(const k of ['attack','ultimate']){assert.ok(none[k].now<M.FULL-500);assert.equal(none[k].tier,11);assert.ok(Math.abs(none[k].high-none[k].low)<1e-6);}
 const damage=go({lab:10});assert.ok(Math.abs(damage.attack.high-damage.attack.now)<1e-6);assert.ok(damage.ultimate.high>damage.ultimate.now+20);
 const survive=go({regen:10});assert.ok(survive.attack.low>survive.attack.now&&survive.ultimate.low>survive.ultimate.now);
 assert.ok(Math.abs(go({rend:100}).attack.high-none.attack.now)<1e-6);assert.ok(go({rend:100}).ultimate.high>none.ultimate.now);
 const open=go({},{...full,wave:3000,next:undefined});assert.ok(Math.abs(open.attack.now-3000)<1&&open.attack.tier===undefined);
});

const root=fs.mkdtempSync(path.join(os.tmpdir(),'scen-')),reportsDir=path.join(root,'reports'),dir=path.join(root,'stand'),SECRET=initFeed(reportsDir),json=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const scenarioDoc=m=>({title:'Szenarien',kind:'scenario',updatedAt:today,sections:[{title:'Info',text:'x'}],model:m});
test('publishing rejects broken levers and scenarios',()=>{
 const bad=(change,message)=>{const m=model();change(m);assert.throws(()=>publishStand({szenarien:scenarioDoc(m)},{dir,reportsDir}),message);};
 bad(m=>{m.scenarios[0].set={nope:3};},/unbekannten Hebel/);bad(m=>{m.levers[1].id='lab';},/doppelt/);bad(m=>{m.levers[0].days=[[5,1],[5,2]];},/Tabelle/);bad(m=>{delete m.levers[0].row;},/row/);bad(m=>{delete m.speed;},/speed/);
});
const waitFor=async fn=>{for(let i=0;i<200;i++){if(await fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('UI condition timed out');};
test('the scenario area ranks, opens, changes and stores scenarios',async()=>{
 publishStand({account,szenarien:scenarioDoc(model())},{dir,reportsDir});const files={'reports/index.json':json(path.join(reportsDir,'index.json')),'stand/index.json':json(path.join(dir,'index.json'))};
 const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
 const dom=new JSDOM(fs.readFileSync('index.html','utf8'),{url:'https://example.test/',runScripts:'dangerously',virtualConsole:vc,beforeParse(w){w.indexedDB=new IDBFactory();Object.assign(w,{TextEncoder,TextDecoder,Response,Blob,DecompressionStream});Object.defineProperty(w,'crypto',{value:webcrypto});w.scrollTo=()=>{};w.fetch=async url=>files[url]?{ok:true,status:200,json:async()=>structuredClone(files[url])}:{ok:false,status:404};w.localStorage.setItem('tower-chat-feed','on:local-player');w.localStorage.setItem('tower-chat-key',SECRET);}});
 const w=dom.window,box=()=>w.document.querySelector('#scenarios'),click=s=>{const el=box().querySelector(s);assert.ok(el,s);el.click();},choose=(s,v)=>{const el=box().querySelector(s);el.value=v;el.onchange();};
 try{
  for(const f of ['model','view'])w.eval(fs.readFileSync('scenarios/'+f+'.js','utf8'));
  await waitFor(()=>w.eval('state.stand?.documents.length&&!feedBusy'));w.document.querySelector('#bottomnav [data-tab="forecast"]').click();w.document.querySelector('#view [data-tab="scenarios"]').click();assert.match(box().textContent,/fehlt noch ein Run/);
  w.eval(`state.runs=[{id:'n',tier:8,wave:6000,realSeconds:36000,coinsEarned:'1000000000000',cellsEarned:'60000',detectedMode:'standard',modeEvidence:'manual-confirmed',runType:'overnight-afk',playedAt:'2026-01-02T06:00:00Z',stats:[{section:'Enemies Destroyed By',label:'Chain Lightning',integer:'900'}]}];render()`);
  w.eval(`state.runs=state.runs.concat({id:'x',tier:10,wave:5003,realSeconds:30000,coinsEarned:'1',cellsEarned:'1',detectedMode:'dissonance',dissonanceType:'attack',modeEvidence:'manual-confirmed',playedAt:'2026-01-01T12:00:00Z',stats:[]},...['defense','utility'].map((type,i)=>({id:type,tier:8,wave:1500+i*2000,realSeconds:9000,coinsEarned:'1',cellsEarned:'1',detectedMode:'dissonance',dissonanceType:type,modeEvidence:'manual-confirmed',playedAt:'2026-01-01T10:00:00Z',stats:[]})));render()`);
  const titles=[...box().querySelectorAll('.scen-item b')].map(b=>b.textContent);assert.equal(titles[0],'Schaden <b>');assert.ok(titles.includes('Überleben'));assert.ok(!titles.includes('Schon fertig'));assert.equal(box().querySelector('.scen-item b b'),null);
  assert.match(box().querySelector('[data-scenario="a"]').textContent,/Bringt in Defense etwa \+\d+ Waves/);
  const step=[...box().querySelectorAll('[data-step]')].map(b=>b.dataset.step);assert.equal(step[0],'lab');assert.ok(!step.includes('regen'));
  click('[data-step="lab"]');assert.match(box().textContent,/T11 ab ~W\d+00 \(gerechnet\)/);assert.match(box().textContent,/möglich \+\d+ bis/);click('[data-back]');
  click('[data-scenario="b"]');assert.match(box().textContent,/100 Stones \(noch ~1 Wo\. sparen\)/);assert.equal(box().querySelector('[data-save]'),null);
  choose('[data-lever="regen"]','20');assert.match(box().textContent,/300 Stones/);choose('#lever-add','lab');assert.match(box().textContent,/16 Tage in 2 Labs/);
  w.prompt=()=>'Mein Plan <i>';click('[data-save]');const own=()=>[...box().querySelectorAll('[data-scenario^="own-"]')];assert.equal(own().length,1);assert.match(own()[0].textContent,/Mein Plan <i>/);
  own()[0].click();w.confirm=()=>true;click('[data-delete]');assert.equal(own().length,0);
  w.document.querySelector('#bottomnav [data-tab="account"]').click();assert.equal(w.document.querySelector('[data-stand="szenarien"]'),null);assert.ok(w.document.querySelector('[data-stand="account"]'));
  assert.equal(errors.length,0);
 }finally{w.close();fs.rmSync(root,{recursive:true});}
});
