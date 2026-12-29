// "Szenarien": what to do first for Defense and Utility, larger packages with one plain sentence, and a detail page with every lever. Numbers come from scenarios/model.js.
(function(root){
'use strict';
const M=root.TowerScenarioModel,OWN_KEY='tower-scenarios';
const GOALS=[['cells','Cells/h'],['coins','Coins/h'],['tournament','Turnier'],['attack','Attack'],['ultimate','UW'],['defense','Defense'],['utility','Utility']],RATES=['cells','coins'];
const GROUPS=['Labs','Stones','Coins','Spielweise'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=(n,digits=0)=>n.toLocaleString('de-DE',{maximumFractionDigits:digits});
function amount(n){for(const [size,unit] of [[1e12,'T'],[1e9,'B'],[1e6,'M'],[1e3,'K']])if(Math.abs(n)>=size){const v=n/size;return num(v,v<10?2:v<100?1:0)+' '+unit;}return num(n);}
const ui={draft:null};
function loadOwn(){try{const v=JSON.parse(localStorage.getItem(OWN_KEY));return Array.isArray(v)?v.filter(s=>s&&typeof s.id==='string'&&typeof s.title==='string'&&s.set&&typeof s.set==='object'):[];}catch{return [];}}
function saveOwn(list){try{localStorage.setItem(OWN_KEY,JSON.stringify(list));return true;}catch{return false;}}
const signed=(n,digits=0)=>(n>0?'+':n<0?'−':'')+num(Math.abs(n),digits);
const isWave=goal=>!RATES.includes(goal);
const delta=(goal,r)=>{const f=v=>isWave(goal)?Math.round((v-r.now)/10)*10:Math.round((v/r.now-1)*100);return {low:f(r.low),mid:f(r.mid),high:f(r.high)};};
function gain(goal,r){const d=delta(goal,r),unit=isWave(goal)?' Waves':' %';return !d.low&&!d.high?'keine Wirkung':(d.low===d.high?signed(d.low):signed(d.low)+' bis '+signed(d.high))+unit;}
// Even the best case disappears in the normal difference between two runs.
const hidden=r=>Math.max(Math.abs(r.high-r.now),Math.abs(r.low-r.now))<r.noise;
const value=(goal,v)=>isWave(goal)?'W'+Math.round(v/10)*10:amount(v);
// A projection to the next tier is only a rough lower bound, so it is rounded and says so.
const today=(goal,r)=>r.tier?'T'+r.tier+' ab ~W'+Math.round(r.now/100)*100+' (gerechnet)':'heute '+value(goal,r.now);
function costs(e,ctx){
 const c=e.cost,parts=[];
 if(c.days>=.1){const lanes=ctx.model.lanes||1;const days=Math.max(1,Math.ceil(Math.max(c.days/lanes,c.longest)));parts.push(num(days)+(days===1?' Tag':' Tage')+' in '+(lanes===1?'einem Lab':lanes+' Labs')+' (x3)');}
 if(c.stones){const missing=c.stones-(ctx.stones||0);parts.push(num(c.stones)+' Stones'+(missing>0&&ctx.model.stonesPerWeek?' (noch ~'+num(Math.ceil(missing/ctx.model.stonesPerWeek))+' Wo. sparen)':''));}
 if(c.coins>=1e9)parts.push(amount(c.coins)+' Coins');
 return parts.join(' · ')||'ohne Kosten';
}
function scenarios(ctx){return [...ctx.model.scenarios,...loadOwn().map(s=>({...s,own:true}))];}
const FIRST=['defense','utility'],REST=['attack','ultimate','cells','coins'],NAME=Object.fromEntries(GOALS);
// One rounded middle value per goal. The span stays in the detail page.
const about=(goal,r)=>{const mid=delta(goal,r).mid;return isWave(goal)&&Math.abs(mid)<10||!mid?'':'etwa '+signed(mid)+(isWave(goal)?' Waves':' %');};
const effects=(goals,result)=>goals.filter(g=>result[g]&&about(g,result[g])).map(g=>NAME[g]+' '+about(g,result[g]));
const worth=result=>FIRST.reduce((sum,g)=>sum+(result[g]?result[g].mid-result[g].now:0),0);
function meaning(e){
 const first=effects(FIRST,e.result),rest=effects(REST,e.result);
 return first.length?'Bringt in '+first.join(' und in ')+'.':'Hilft in Defense und Utility kaum.'+(rest.length?' Dafür '+rest.slice(0,2).join(' und ')+'.':'');
}
// Single steps that raise damage, ranked by what they bring for one unit of their resource.
const RESOURCES=[['days','Labs',1,.5],['stones','Stones',100,1],['coins','Coins',1e12,1e9]];
function steps(ctx){
 return ctx.model.levers.filter(l=>!l.kind&&ctx.levels[l.id]!==null&&l.goal>ctx.levels[l.id]&&(l.effects||[]).some(e=>e.on.some(k=>'PCW'.includes(k)))).map(l=>{
  const e=M.evaluate(ctx.model,{[l.id]:l.goal},ctx),kind=e.cost.stones?'stones':e.cost.coins>=1e9?'coins':'days',gain=worth(e.result);return {l,e,kind,gain,rate:gain/Math.max(e.cost[kind],RESOURCES.find(r=>r[0]===kind)[3])};
 }).filter(x=>x.gain>=5).sort((a,b)=>b.rate-a.rate);
}
function hold(ctx){
 const h=ctx.model.hold,base=ctx.bases.tournament,line=h&&ctx.model.brackets?.find(b=>b.rank===h.rank)?.wave;if(!line||!base)return '';
 const safe=base.wave>=line;return '<div class="card"><b class="'+(safe?'best':'scen-down')+'">'+esc(h.name)+' '+(safe?'gehalten':'in Gefahr')+': W'+base.wave+'</b><div class="small muted">Platz '+h.rank+' lag im letzten Bracket bei W'+line+(h.worst?', im schwersten bisher bei W'+h.worst:'')+'.</div></div>';
}
function listPage(ctx){
 const all=scenarios(ctx).map(s=>({s,e:M.evaluate(ctx.model,s.set,ctx)})).filter(x=>x.e.active.length||x.s.own).sort((a,b)=>worth(b.e.result)-worth(a.e.result)),helps=all.filter(x=>worth(x.e.result)>=10),rest=all.filter(x=>worth(x.e.result)<10),path=steps(ctx);
 const item=({s,e})=>'<button class="card scen-item" type="button" data-scenario="'+esc(s.id)+'"><b>'+esc(s.title)+'</b><span>'+meaning(e)+'</span><span class="small muted">'+esc(costs(e,ctx))+'</span></button>';
 const group=([kind,name])=>{const list=path.filter(x=>x.kind===kind);return list.length?'<h3>'+name+'</h3>'+list.slice(0,3).map((x,i)=>{const got=effects(FIRST,x.e.result);return '<button class="scen-step" type="button" data-step="'+esc(x.l.id)+'"><b>'+(i+1)+'. '+esc(x.l.name)+' '+esc(show(x.l,x.l.goal))+'</b><span>'+(got.length?got.join(', '):'zusammen etwa +'+num(x.gain)+' Waves')+'</span><span class="small muted">'+esc(costs(x.e,{...ctx,model:{...ctx.model,lanes:1}}))+'</span></button>';}).join(''):'';};
 return '<h1 class="sr">Szenarien</h1>'+(path.length?'<div class="card"><h2>Attack-Weg: was zuerst?</h2>'+RESOURCES.map(group).join('')+'<p class="small muted">Oben steht, was für Defense und Utility je Lab-Tag, Stone oder Coin am meisten bringt.</p></div>':'')+hold(ctx)
 +(helps.length?'<h2 class="scen-title">Größere Pakete</h2>'+helps.map(item).join(''):'')
 +(rest.length?'<details class="card" id="scen-rest"><summary>Hilft in Defense und Utility kaum ('+rest.length+')</summary>'+rest.map(item).join('')+'</details>':'')
 +'<div class="buttonrow"><button class="button" type="button" data-new>Eigenes Szenario</button></div>';
}
function bracket(ctx,r){
 const table=ctx.model.brackets;if(!table?.length)return '';
 const rank=w=>table.find(b=>w>=b.wave)?.rank,best=rank(r.high),worst=rank(r.low);if(!best)return '';
 return best===worst?'im letzten Bracket etwa Rang '+best:'im letzten Bracket etwa Rang '+best+(worst?' bis '+worst:' oder schlechter');
}
function show(lever,level){return lever.kind==='toggle'?(level?'ja':'nein'):lever.kind==='tier'?'T'+level:lever.read==='plus'?'x'+(1+level/100).toFixed(2).replace('.',','):lever.unit!==undefined?num(level,1)+lever.unit:'L'+level;}
function options(lever,from,to){
 const all=[];if(lever.kind==='tier')for(let t=M.TIER_RANGE[0];t<=M.TIER_RANGE[1];t++)all.push(t);
 else{for(let v=from;v<lever.max+1e-6;v=Math.round((v+(lever.step||1))*10)/10)all.push(v);if(!all.includes(to))all.push(to);}
 return all.sort((a,b)=>a-b).map(v=>'<option value="'+v+'" '+(v===to?'selected':'')+'>'+esc(v===from?'heute '+show(lever,v):show(lever,v))+'</option>').join('');
}
function detailPage(ctx){
 const s=ui.draft,e=M.evaluate(ctx.model,s.set,ctx),used=ctx.model.levers.filter(l=>l.id in s.set&&ctx.levels[l.id]!==null),free=ctx.model.levers.filter(l=>!(l.id in s.set)&&ctx.levels[l.id]!==null&&(l.kind==='tier'||ctx.levels[l.id]<l.max));
 const results=[...FIRST,'tournament',...REST].map(g=>[g,NAME[g]]).filter(([g])=>e.result[g]).map(([g,name])=>{const r=e.result[g],none=gain(g,r)==='keine Wirkung',extra=g==='tournament'&&!none?bracket(ctx,r):'';
  return '<div class="stand-row"><div><b>'+name+'</b><div class="small muted">'+today(g,r)+(extra?' · '+extra:'')+'</div></div><div><b class="'+(none||hidden(r)?'muted':r.mid<r.now?'scen-down':'best')+'">'+(none?'keine Wirkung':about(g,r)||'kaum Wirkung')+'</b><div class="small muted">'+(none?'':'möglich '+gain(g,r)+(hidden(r)?', kaum messbar':''))+'</div></div></div>';}).join('');
 const levers=used.map(l=>{const from=ctx.levels[l.id],to=l.kind==='tier'?s.set[l.id]:Math.max(from,Math.min(l.max,s.set[l.id]));
  return '<div class="scen-lever"><label for="lever-'+l.id+'"><b>'+esc(l.name)+'</b><span class="small muted">'+esc([l.group,l.basis].join(' · '))+(l.note?'<br>'+esc(l.note):'')+'</span></label><select id="lever-'+l.id+'" data-lever="'+l.id+'">'+options(l,from,to)+'</select><button class="button" type="button" data-drop="'+l.id+'" aria-label="'+esc(l.name)+' entfernen">✕</button></div>';}).join('');
 const add='<label class="sr" for="lever-add">Hebel hinzufügen</label><select id="lever-add"><option value="">Hebel hinzufügen …</option>'+GROUPS.map(g=>{const items=free.filter(l=>l.group===g);return items.length?'<optgroup label="'+g+'">'+items.map(l=>'<option value="'+l.id+'">'+esc(l.name)+' ('+show(l,ctx.levels[l.id])+')</option>').join('')+'</optgroup>':'';}).join('')+'</select>';
 return '<button class="linklike back" type="button" data-back>← Alle Szenarien</button><div class="card"><h2>'+esc(s.title)+'</h2>'+(e.active.length?'<p><b>'+meaning(e)+'</b></p>':'')+(s.text&&!s.changed?'<p class="small muted">'+esc(s.text)+'</p>':'')+'<p class="small">'+esc(costs(e,ctx))+'</p>'+results+(s.check&&!s.changed?'<div class="notice">'+esc(s.check)+'</div>':'')+'</div>'
 +'<div class="card section"><h2>Hebel</h2>'+(levers||'<p class="small muted">Noch nichts gewählt.</p>')+add+'<div class="buttonrow">'+(s.changed||s.own?'<button class="button primary" type="button" data-save>'+(s.own&&!s.fresh?'Speichern':'Als eigenes speichern')+'</button>':'')+(s.own&&!s.fresh?'<button class="button" type="button" data-delete>Löschen</button>':'')+'</div></div>'
 +'<details class="card"><summary>So wird gerechnet</summary><p class="small">Ein Run endet dort, wo der Gegner-Angriff dein Überleben übersteigt. Die Gegner-Kurven sind an deinen Screens geprüft. Wie stark Schaden dabei mithilft, ist unsicher, daher die Spanne.</p><p class="small muted">belegt = Werte aus Spiel oder Wiki, gerechnet = daraus abgeleitet, angenommen = grobe Schätzung. Verglichen wird mit: '+esc(GOALS.filter(([g])=>!RATES.includes(g)||g==='cells').map(([g])=>ctx.bases[g==='cells'?'farm':g]?.label).filter(Boolean).join(', '))+'.</p></details>';
}
function render(box,ctx){
 if(!box)return;
 if(ctx.message){box.innerHTML='<h1 class="sr">Szenarien</h1><div class="card empty">'+esc(ctx.message)+'</div>';return;}
 const redraw=()=>render(box,ctx),top=()=>{redraw();root.scrollTo?.(0,0);},on=(selector,event,fn)=>box.querySelectorAll(selector).forEach(el=>el[event]=()=>fn(el));
 box.innerHTML=ui.draft?detailPage(ctx):listPage(ctx);
 const open=s=>{ui.draft=JSON.parse(JSON.stringify(s));top();};
 on('[data-scenario]','onclick',b=>open(scenarios(ctx).find(s=>s.id===b.dataset.scenario)));
 on('[data-step]','onclick',b=>{const l=ctx.model.levers.find(x=>x.id===b.dataset.step);open({title:l.name+' '+show(l,l.goal),set:{[l.id]:l.goal}});});
 on('[data-new]','onclick',()=>open({title:'Eigenes Szenario',set:{},own:true,fresh:true}));
 on('[data-back]','onclick',()=>{ui.draft=null;top();});
 const change=fn=>{fn(ui.draft.set);ui.draft.changed=true;redraw();};
 on('[data-lever]','onchange',el=>{change(set=>{set[el.dataset.lever]=Number(el.value);});});
 on('[data-drop]','onclick',b=>change(set=>{delete set[b.dataset.drop];}));
 on('#lever-add','onchange',el=>{const l=ctx.model.levers.find(x=>x.id===el.value);if(l)change(set=>{const now=ctx.levels[l.id];set[l.id]=l.goal>now||l.kind==='tier'?l.goal:Math.min(l.max,now+(l.step||1));});});
 on('[data-save]','onclick',()=>{
  const d=ui.draft,list=loadOwn(),keep=d.own&&!d.fresh,title=(root.prompt('Name des Szenarios',d.title)||'').trim().slice(0,60);if(!title)return;
  const s={id:keep?d.id:'own-'+Date.now(),title,set:d.set},i=list.findIndex(x=>x.id===s.id);if(i<0)list.push(s);else list[i]=s;
  if(saveOwn(list)){ui.draft=null;top();}else root.alert('Konnte nicht gespeichert werden.');
 });
 on('[data-delete]','onclick',()=>{if(!root.confirm('„'+ui.draft.title+'“ löschen?'))return;saveOwn(loadOwn().filter(s=>s.id!==ui.draft.id));ui.draft=null;top();});
}
root.TowerScenarios={render,ui,amount};
})(globalThis);
