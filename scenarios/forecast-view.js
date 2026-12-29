// "Prognose" area: look before the start, sharpen during a run, compare with the report, and evaluate changes ("Tests").
(function(root){
'use strict';
const F=root.TowerForecast,RUN_KEY='tower-forecast',TEST_KEY='tower-tests',HOUR=3600000,DAY=24*HOUR,FULL=5000;
const NAMES={farm:'Farm',attack:'Attack',ultimate:'UW',defense:'Defense',utility:'Utility'};
const UNITS={'':1,K:1e3,M:1e6,B:1e9,T:1e12,q:1e15,Q:1e18};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(n,digits=0)=>n.toLocaleString('de-DE',{maximumFractionDigits:digits});
const ui={plan:{},draft:{},error:''};
const read=(key,fallback)=>{try{const v=JSON.parse(root.localStorage.getItem(key));return v&&typeof v==='object'?v:fallback;}catch{return fallback;}};
const write=(key,value)=>{try{root.localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}};
// {runs:[{id,area,tier,start,points,said}],dropped:[id],night}
const local=()=>{const v=read(RUN_KEY,{});return {runs:Array.isArray(v.runs)?v.runs.filter(r=>r&&F.AREAS.includes(r.area)&&r.tier>0&&r.start>0&&Array.isArray(r.points)):[],dropped:Array.isArray(v.dropped)?v.dropped:[],night:v.night};};
const localTests=()=>{const v=read(TEST_KEY,[]);return Array.isArray(v)?v.filter(t=>t&&typeof t.id==='string'&&typeof t.title==='string'&&t.since>0&&F.AREAS.includes(t.area)):[];};
// Accepts "16,12 B", "16.12B" or a plain number. Upper and lower case differ only for q and Q.
function amount(text){const m=String(text??'').trim().match(/^(\d+(?:[.,]\d+)?)\s*([kKmMbBtTqQ]?)$/);if(!m)return null;const u=/q/i.test(m[2])?m[2]:m[2].toUpperCase();return Number(m[1].replace(',','.'))*UNITS[u];}
const clock=t=>new Date(t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
const day=t=>new Date(t).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'});
const wave=(w,step=10)=>'W'+Math.round(w/step)*step;
// The point in time with this clock closest to `ref`.
function near(text,ref){const m=String(text||'').match(/^(\d{1,2}):(\d{2})$/);if(!m||m[1]>23||m[2]>59)return null;return [-1,0,1].map(d=>{const t=new Date(ref);t.setDate(t.getDate()+d);t.setHours(+m[1],+m[2],0,0);return t.getTime();}).sort((a,b)=>Math.abs(a-ref)-Math.abs(b-ref))[0];}
function nextNight(text,start){let t=near(text,start);if(t===null)return null;if(t<=start){const d=new Date(t);d.setDate(d.getDate()+1);t=d.getTime();}return t;}
const span=f=>wave(f.low,50)+' bis '+wave(f.high,50);
const duration=ms=>{const m=Math.round(ms/60000);return Math.floor(m/60)+' h '+String(m%60).padStart(2,'0');};
// Started runs from the stand and from this device. Same tier, type and nearly the same start is one run.
function tracks(ctx){
 const own=local(),all=(ctx.tracks||[]).map(t=>({...t,points:[...t.points]}));
 for(const r of own.runs){const same=all.find(t=>t.area===r.area&&t.tier===r.tier&&Math.abs(t.start-r.start)<1.5*HOUR);if(!same){all.push({...r,points:[...r.points],own:true});continue;}for(const p of r.points)if(!same.points.some(q=>q.wave===p.wave))same.points.push(p);}
 for(const t of all)t.points.sort((a,b)=>a.time-b.time);
 return all.filter(t=>!own.dropped.includes(t.id)).sort((a,b)=>b.start-a.start);
}
function current(ctx,now=Date.now()){const t=tracks(ctx)[0];return t&&now-t.start<20*HOUR&&!F.report(t,ctx.runs)&&!ctx.runs.some(r=>r.end>t.start+HOUR&&r.end-r.hours*HOUR>t.start+HOUR/2)?t:null;}
const calc=(run,ctx,at)=>F.forecast(run,{runs:ctx.runs,tracks:tracks(ctx),wall:ctx.wall||1},at);
const said=f=>({low:Math.round(f.low),mid:Math.round(f.mid),high:Math.round(f.high)});
function why(f){const s=f.source;return s.kind==='live'?'aus deinem Zwischenstand bei W'+s.wave:s.kind==='track'?'aus deinem letzten Run dieser Art auf T'+s.tier:s.same?'aus deinem letzten Run auf T'+s.tier+' (W'+s.wave+')':'aus T'+s.tier+' (W'+s.wave+') auf dieses Tier umgerechnet';}
function result(run,f,ctx,night){
 if(!f)return '<p class="small muted">Dafür fehlt noch ein vergleichbarer Run.</p>';
 const full=run.area!=='farm',best=ctx.best(run.area,run.tier),marks=[...(best&&best<FULL||best&&!full?[['Bestwert '+wave(best,1),best+1]]:[]),...(full?[['W'+FULL,FULL]]:[])],stop=w=>full?Math.min(w,FULL):w;
 const early=f.clock(stop(f.low))[0],late=f.clock(stop(f.high))[2],over=full&&f.high>=FULL;
 const rows=marks.map(([name,w])=>{const c=f.clock(w),state=F.chance(f,w);return [name,state==='erreicht'?'':state==='unwahrscheinlich'?'':'gegen '+clock(c[1]),state];});
 const free=night&&night-late;
 return '<p class="fore-span"><b>'+(full&&f.low>=FULL?'W5000 oder mehr':span(f))+'</b><span class="small muted">'+(full&&f.low>=FULL?'':'am ehesten '+wave(f.mid,50)+', ')+why(f)+'</span></p>'
 +rows.map(([name,time,state])=>'<div class="stand-row"><div><b>'+name+'</b></div><div>'+(time?'<b>'+time+'</b> · ':'')+state+'</div></div>').join('')
 +'<div class="stand-row"><div><b>Ende</b></div><div><b>'+clock(early)+' bis '+clock(late)+'</b>'+(over?'<div class="small muted">spätestens mit W5000</div>':'')+'</div></div>'
 +(night?'<div class="stand-row"><div><b>Nachtrun '+clock(night)+'</b></div><div class="'+(free>=0?'best':'scen-down')+'">'+(free>=0?'passt, mindestens '+duration(free)+' frei':early>night?'passt nicht':'kann eng werden, bis '+duration(-free)+' zu lang')+'</div></div>':'');
}
const select=(id,label,items,chosen)=>'<div><label for="'+id+'">'+label+'</label><select id="'+id+'">'+items.map(([v,name])=>'<option value="'+v+'" '+(String(v)===String(chosen)?'selected':'')+'>'+name+'</option>').join('')+'</select></div>';
const field=(id,label,value,extra)=>'<div><label for="'+id+'">'+label+'</label><input id="'+id+'" value="'+esc(value)+'" '+extra+'></div>';
const areaItems=F.AREAS.map(a=>[a,NAMES[a]]),tierItems=Array.from({length:21},(_,i)=>[i+1,'T'+(i+1)]);
function activeCard(run,ctx,night,now){
 const f=calc(run,ctx,now),last=run.points.at(-1),d=ui.draft,deep=F.SURVIVAL.includes(run.area),old=[...run.points].reverse();
 const check=(id,label,on)=>'<label class="stand-check"><input type="checkbox" id="'+id+'" '+(on?'checked':'')+'><span>'+label+'</span></label>';
 return '<div class="card" id="fore-active"><h2>T'+run.tier+' '+NAMES[run.area]+' läuft seit '+clock(run.start)+'</h2>'+result(run,f,ctx,run.area==='farm'&&run.start>night-3*HOUR?null:night)
 +'<details id="fore-point"><summary>Zwischenstand eintragen</summary><div class="formrow">'+field('point-time','Uhrzeit',d.time??clock(now),'type="time"')+field('point-wave','Wave',d.wave??'','type="number" inputmode="numeric" min="1"')+'</div>'
 +(deep?'<div class="formrow">'+field('point-attack','Gegner-Attack',d.attack??'','placeholder="z. B. 5,2 B" autocapitalize="off"')+field('point-regen','Health Regen/s',d.regen??'','placeholder="z. B. 80 B" autocapitalize="off"')+'</div><div class="formrow">'+field('point-wall','Wall-HP',d.wall??'','placeholder="z. B. 6 T" autocapitalize="off"')+field('point-tower','Tower-HP',d.tower??'','placeholder="z. B. 9 T" autocapitalize="off"')+'</div>'+check('point-eased','Enemy Damage schon genommen',d.eased??old.some(p=>p.eased))+check('point-boosted','Regen x8 schon genommen',d.boosted??old.some(p=>p.boosted))+(run.area==='attack'?check('point-dome','The Dome aktiv',d.dome??old.some(p=>p.dome)):''):'')
 +(ui.error?'<p class="notice warn">'+esc(ui.error)+'</p>':'')+'<div class="buttonrow"><button class="button primary" type="button" data-point>Nachschärfen</button><button class="button" type="button" data-drop-run>Run verwerfen</button></div></details>'
 +(run.points.length?'<p class="small muted">Letzter Zwischenstand: W'+last.wave+' um '+clock(last.time)+(run.said?'. Vor dem Start: '+span(run.said):'')+'</p>':'')+'</div>';
}
function planCard(ctx,active,night,now){
 const last=ctx.runs[0],p=ui.plan,area=p.area||'attack',tier=p.tier||last?.tier||10,start=near(p.start||clock(now),now),run={id:'plan',area,tier,start,points:[]},f=calc(run,ctx,start),n=nextNight(night,start),isNight=area==='farm'&&n-start>20*HOUR||area==='farm'&&n-start<3*HOUR;
 const body='<div class="formrow">'+select('plan-tier','Tier',tierItems,tier)+select('plan-area','Run-Typ',areaItems,area)+'</div><div class="formrow">'+field('plan-start','Start',clock(start),'type="time"')+field('plan-night','Nachtrun ab',night,'type="time"')+'</div>'+result(run,f,ctx,isNight?null:n)+(f?'<div class="buttonrow"><button class="button primary" type="button" data-start>Run gestartet</button></div>':'');
 return active?'<details class="card" id="fore-plan"><summary>Nächsten Run planen</summary>'+body+'</details>':'<div class="card" id="fore-plan"><h2>Nächster Run</h2>'+body+'</div>';
}
const MARK={getroffen:['getroffen','best'],weiter:['weiter als gedacht','best'],'kürzer':['kürzer als gedacht','scen-down'],beendet:['vorher beendet','muted'],voll:['wie erwartet bis W5000','best']};
// Every finished run with a comparable earlier one. Without a stored forecast it is calculated from what was known before the start.
function review(ctx,limit=30){
 const list=tracks(ctx);
 return ctx.runs.filter(r=>r.wave>=250).slice(0,limit).map(r=>{const t=list.find(x=>F.report(x,[r])===r),run=t||{id:'past',area:r.area,tier:r.tier,start:r.end-r.hours*HOUR,points:[]},early=t?.said,f=early||calc({...run,points:[]},ctx);
  if(!f)return null;const live=[...(t?.points||[])].reverse().find(p=>p.said)?.said;
  return {r,f,live,stored:!!early,verdict:F.verdict(f,r)};}).filter(Boolean);
}
function reviewCard(ctx){
 const rows=review(ctx);if(!rows.length)return '';
 const count=list=>{const f=list.filter(x=>x.verdict!=='beendet');return '<b>'+f.filter(x=>['getroffen','voll'].includes(x.verdict)).length+' von '+f.length+'</b>';},real=rows.filter(x=>x.stored),past=rows.filter(x=>!x.stored),score=(real.length?'<p class="small">Prognosen vor dem Start: '+count(real)+' getroffen.</p>':'')+(past.length?'<p class="small muted">Rückrechnung: '+count(past)+' getroffen. Die Spannen sind an diesen Runs eingestellt, das ist noch kein Beweis.</p>':'');
 const row=x=>{const [text,cls]=MARK[x.verdict];return '<div class="stand-row"><div><b>T'+x.r.tier+' '+NAMES[x.r.area]+'</b><div class="small muted">'+day(x.r.end)+(x.stored?'':' · nachgerechnet')+'</div></div><div><b>W'+x.r.wave+'</b> <span class="'+cls+'">'+text+'</span><div class="small muted">erwartet '+span(x.f)+(x.live?', im Run '+span(x.live):'')+'</div></div></div>';};
 return '<div class="card section"><h2>So gut waren die Prognosen</h2>'+score+rows.slice(0,4).map(row).join('')+(rows.length>4?'<details id="fore-more"><summary>Weitere</summary>'+rows.slice(4).map(row).join('')+'</details>':'')+'</div>';
}
function render(box,ctx){
 if(!box)return;const now=Date.now(),own=local(),night=own.night||ctx.night||'20:30',active=current(ctx,now),nightTime=active&&nextNight(night,active.start);
 const open=[...box.querySelectorAll('details[id][open]')].map(d=>d.id);
 box.innerHTML='<h1 class="sr">Prognose</h1>'+(active?activeCard(active,ctx,nightTime,now):'')+planCard(ctx,active,night,now)+reviewCard(ctx);
 for(const id of open){const d=box.querySelector('#'+id);if(d)d.open=true;}
 const redraw=()=>render(box,ctx),el=s=>box.querySelector(s),on=(s,event,fn)=>{const e=el(s);if(e)e[event]=()=>fn(e.value);};
 const save=change=>{const v=local();change(v);if(!write(RUN_KEY,v))root.alert('Konnte nicht gespeichert werden.');redraw();};
 on('#plan-tier','onchange',v=>{ui.plan.tier=Number(v);redraw();});on('#plan-area','onchange',v=>{ui.plan.area=v;redraw();});
 on('#plan-start','onchange',v=>{ui.plan.start=v;redraw();});on('#plan-night','onchange',v=>{if(v)save(s=>{s.night=v;});});
 on('[data-start]','onclick',()=>{const area=el('#plan-area').value,tier=Number(el('#plan-tier').value),start=near(el('#plan-start').value,now),run={id:'own-'+start+'-'+area+tier,area,tier,start,points:[]},f=calc(run,ctx,start);run.said=said(f);ui.plan={};ui.draft={};save(v=>{v.runs=[run,...v.runs.filter(r=>r.id!==run.id)].slice(0,40);v.dropped=v.dropped.filter(id=>id!==run.id);});root.scrollTo?.(0,0);});
 on('[data-drop-run]','onclick',()=>{if(!root.confirm('Prognose für diesen Run verwerfen?'))return;ui.draft={};save(v=>{v.runs=v.runs.filter(r=>r.id!==active.id);v.dropped=[active.id,...v.dropped].slice(0,40);});});
 on('[data-point]','onclick',()=>{
  const get=id=>el('#point-'+id),d=ui.draft={time:get('time').value,wave:get('wave').value,attack:get('attack')?.value,regen:get('regen')?.value,wall:get('wall')?.value,tower:get('tower')?.value,eased:get('eased')?.checked,boosted:get('boosted')?.checked,dome:get('dome')?.checked},time=near(d.time,now),w=Number(d.wave),last=active.points.at(-1),deep=F.SURVIVAL.includes(active.area)&&(d.attack||d.regen||d.wall||d.tower),hp=[d.wall,d.tower].filter(Boolean).map(amount);
  const p={time,wave:w};if(deep)Object.assign(p,{attack:amount(d.attack),regen:amount(d.regen),eased:!!d.eased,boosted:!!d.boosted,...(d.dome?{dome:true}:{}),...(hp.length?{pool:hp.reduce((a,b)=>a+b,0)}:{})});
  ui.error=!time||!Number.isInteger(w)||w<1?'Uhrzeit und Wave fehlen.':time<=active.start||time>now+5*60000?'Die Uhrzeit liegt nicht in diesem Run.':last&&(w<=last.wave||time<=last.time)?'Der letzte Zwischenstand war schon weiter (W'+last.wave+').':deep&&!(p.attack>0&&p.regen>0)?'Gegner-Attack und Health Regen brauchen beide einen Wert wie „5,2 B“.':deep&&hp.some(v=>!(v>0))?'Wall-HP und Tower-HP brauchen einen Wert wie „6 T“ oder bleiben leer.':'';
  if(ui.error)return redraw();
  const f=calc({...active,points:[...active.points,p]},ctx,time);if(f)p.said=said(f);ui.draft={};
  save(v=>{let r=v.runs.find(x=>x.area===active.area&&x.tier===active.tier&&Math.abs(x.start-active.start)<1.5*HOUR);if(!r)v.runs.unshift(r={id:active.id,area:active.area,tier:active.tier,start:active.start,points:[],said:active.said});r.points.push(p);});const box2=el('#fore-point');if(box2)box2.open=false;root.scrollTo?.(0,0);
 });
}
// One line for "Heute".
function line(ctx){const run=current(ctx);if(!run)return '';const f=calc(run,ctx,Date.now());if(!f)return '';const full=run.area!=='farm',c=f.clock(FULL);return '<div class="card section"><div class="spaced"><div><b>T'+run.tier+' '+NAMES[run.area]+': '+(full&&f.low>=FULL?'W5000 oder mehr':span(f))+'</b>'+(full?'<div class="small muted">W5000 '+(F.chance(f,FULL)==='unwahrscheinlich'?'unwahrscheinlich':'gegen '+clock(c[1])+', '+F.chance(f,FULL))+'</div>':'')+'</div><button class="button" type="button" data-tab="forecast">Prognose</button></div></div>';}

/* Tests: what was changed, what came out. */
// Normal difference between equal runs. Below it, a change shows nothing.
const METRICS=[['wave','Waves',.05],['cells','Cells/h',.08],['coins','Coins/h',.2]];
const mean=(list,key)=>list.reduce((s,r)=>s+r[key],0)/list.length;
function compare(test,runs){
 const same=runs.filter(r=>r.area===test.area&&r.tier===test.tier&&!r.stopped&&r.wave>=250),start=r=>r.end-r.hours*HOUR,until=test.until||Infinity,count=test.area==='farm'?3:1;
 const before=same.filter(r=>r.end<=test.since+HOUR&&test.since-r.end<10*DAY).slice(0,count),after=same.filter(r=>start(r)>=test.since-HOUR&&start(r)<until).slice(-count);
 if(!before.length||!after.length)return {before,after};
 return {before,after,rows:METRICS.filter(([key])=>key==='wave'||test.area==='farm').map(([key,name,noise])=>{const from=mean(before,key),to=mean(after,key),change=to/from-1,limit=noise*Math.sqrt((1/before.length+1/after.length)/2)*(before.length+after.length<4?1.4:1);return {key,name,from,to,change,seen:Math.abs(change)>limit};})};
}
function sentence(c){
 if(!c.rows)return c.before.length?'Wartet auf den ersten Run danach.':'Vorher gibt es keinen vergleichbaren Run.';
 const seen=c.rows.filter(r=>r.seen);if(!seen.length)return 'Kein messbarer Unterschied.';
 return seen.map(r=>r.name+' '+(r.change>0?'+':'−')+num(Math.abs(r.change)*100)+' %').join(', ')+'.'+(seen.length<c.rows.length?' Sonst kein messbarer Unterschied.':'');
}
function renderTests(box,ctx){
 if(!box)return;const list=[...(ctx.tests||[]),...localTests().map(t=>({...t,own:true}))].sort((a,b)=>b.since-a.since),last=ctx.runs[0],A=ctx.amount;
 const card=t=>{const c=compare(t,ctx.runs),few=c.rows&&c.before.length+c.after.length<4&&t.area==='farm';return '<div class="card"><h2>'+esc(t.title)+'</h2><p><b>'+sentence(c)+'</b></p>'+(c.rows?'<table><thead><tr><th></th><th>vorher</th><th>nachher</th></tr></thead><tbody>'+c.rows.map(r=>'<tr><td>'+r.name+'</td><td>'+(r.key==='wave'?'W'+Math.round(r.from):A(r.from))+'</td><td>'+(r.key==='wave'?'W'+Math.round(r.to):A(r.to))+'</td></tr>').join('')+'</tbody></table>':'')+'<p class="small muted">T'+t.tier+' '+NAMES[t.area]+' ab '+day(t.since)+(c.rows?' · '+c.before.length+' Runs vorher, '+c.after.length+' nachher'+(few?', noch wenig Daten':''):'')+(t.note?'<br>'+esc(t.note):'')+'</p>'+(t.own?'<button class="linklike" type="button" data-drop-test="'+esc(t.id)+'">Löschen</button>':'')+'</div>';};
 const today=new Date(),iso=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-');
 box.innerHTML='<h1 class="sr">Tests</h1>'+list.map(card).join('')+'<details class="card" id="test-new"><summary>Neuer Test</summary>'+'<label for="test-title">Was hast du geändert?</label><input id="test-title" maxlength="80">'+'<div class="formrow">'+select('test-tier','Tier',tierItems,last?.tier||10)+select('test-area','Run-Typ',areaItems,'farm')+'</div><label for="test-since">Geändert am</label><input id="test-since" type="datetime-local" value="'+iso+'T'+clock(today)+'"><div class="buttonrow"><button class="button primary" type="button" data-save-test>Speichern</button></div></details>'
 +(list.length?'<p class="small muted">Verglichen werden bis zu drei Runs davor und danach. In dieser Zeit ändert sich meist noch mehr, ein Test ist also ein Hinweis und kein Beweis.</p>':'');
 const el=s=>box.querySelector(s);
 el('[data-save-test]').onclick=()=>{const title=el('#test-title').value.trim(),since=new Date(el('#test-since').value).getTime();if(!title||!since)return root.alert('Bitte Änderung und Datum angeben.');if(write(TEST_KEY,[...localTests(),{id:'own-'+Date.now(),title,since,area:el('#test-area').value,tier:Number(el('#test-tier').value)}]))renderTests(box,ctx);else root.alert('Konnte nicht gespeichert werden.');};
 box.querySelectorAll('[data-drop-test]').forEach(b=>b.onclick=()=>{if(root.confirm('Test löschen?')){write(TEST_KEY,localTests().filter(t=>t.id!==b.dataset.dropTest));renderTests(box,ctx);}});
}
root.TowerForecastView={render,renderTests,line,ui,amount,near,nextNight,compare,sentence,review};
})(globalThis);
