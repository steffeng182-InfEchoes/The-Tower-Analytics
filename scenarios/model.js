// What-if model: which wave, coins/h and cells/h follow from a changed account.
// Holds only general game rules. Levers, costs and scenarios belong to one account and come from the encrypted stand (docs/SCENARIOS.md).
// A run ends where enemy attack (and, weighted, enemy health) outgrows the tower. Changing survival or damage by a factor moves that
// point along the enemy curve. Uncertain numbers are [low, middle, high] and every result is the span over all combinations.
(function(root){
'use strict';
const log2=Math.log2;
// Waves until enemy attack / health doubles, by enemy level (T7 and up, normal runs). Tournament: flat between W900 and W2000.
const CURVE={wave:[1000,1500,2000,3000,4000,5000,6000,7000],attack:[182,213,247,312,324,330,370,383],health:[92,105,85,100,97,103,120,144]};
const TOURNAMENT={attack:140,health:40};
// Doublings a tier adds over T7, and its coin multiplier.
const TIERS={7:{attack:0,health:0,coins:5.8},8:{attack:1,health:1,coins:6.6},9:{attack:2.585,health:2.585,coins:7.5},10:{attack:4.21,health:5.51,coins:8.7},11:{attack:7.93,health:11.65,coins:10.3},12:{attack:14.03,health:21.84,coins:12.2}};
const TIER_RANGE=[7,12];
function doubling(kind,level){const x=CURVE.wave,y=CURVE[kind];if(level<=x[0])return y[0];for(let i=1;i<x.length;i++)if(level<=x[i])return y[i-1]+(y[i]-y[i-1])*(level-x[i-1])/(x[i]-x[i-1]);return y.at(-1);}
const sums={attack:[0],health:[0]};
function strength(kind,level,tournament){
 if(tournament)return level/TOURNAMENT[kind];
 const s=sums[kind],n=Math.max(0,Math.floor(level));while(s.length<=n+1)s.push(s.at(-1)+1/doubling(kind,s.length));
 return s[n]+(s[n+1]-s[n])*(Math.max(0,level)-n);
}
// attack/health: weight of each curve. regen: share of survival that is wall regen, the rest is the health pool.
// noise: how far equal runs differ anyway. workshop: how much of a workshop step counts, because stats are maxed within a normal run.
const ARENAS={
 farm:{attack:1,health:[0,.05,.15],regen:[.5,.75,1],noise:200,workshop:[0,0,0]},
 tournament:{attack:1,health:[0,.25,1],regen:[.2,.4,.6],noise:60,workshop:[0,.15,.4]},
 utility:{attack:1,health:[.3,1,3],regen:[.4,.6,.8],noise:120,workshop:[1,1,1]},
 defense:{attack:0,health:[1,1,1],regen:[0,0,0],noise:60,workshop:[0,.1,.3]},
 // Attack: the tower deals no damage, orbs kill, so only survival counts. UW: ultimate weapons are off, projectiles are the only damage left.
 attack:{attack:1,health:[0,0,0],regen:[.4,.7,.9],noise:350,workshop:[0,.1,.3]},
 ultimate:{attack:1,health:[0,.1,.4],regen:[.4,.7,.9],noise:350,workshop:[0,.1,.3],projectilesOnly:true,rendHits:[[50,true],[300,true],[1500,true]]}
};
const RATE={coins:{power:[1,1.44,1.8],tier:[1,1.05,1.15]},cells:{power:[.7,1,1.3],tier:[1,1.1,1.2]}};
const BASIS_SPREAD={belegt:[1,1,1],gerechnet:[.7,1,1.25],angenommen:[.5,1,1.5]};
// Dissonance runs are stopped here, the boost is full.
const FULL=5000;
const PROJECTILE_WEIGHT=[.5,1,4],SKIP=[.01,.016,.024];
const pick=(v,i)=>Array.isArray(v)?v[i]:v;
// base: {wave, tier, skipAttack, skipHealth, shares:{P,C,W}} with P projectiles, C Chain Lightning, W Death Wave.
// change: factors P, C, W, hp, wall, regen, coins, cells, plus added skipAttack / skipHealth and a tier.
function endWave(arena,base,change={},at=[1,1,1]){
 const a=ARENAS[arena],[iw,ie,ir]=at,t=arena==='tournament',wh=pick(a.health,iw),rho=a.regen[ir],g=(k,d=1)=>pick(change[k]??d,ie);
 // Projectiles kill few enemies, but tough ones depend on them more than the count shows.
 const s=base.shares||{P:0,C:1,W:0},p=Math.min(.6,s.P*PROJECTILE_WEIGHT[ie]),rest=s.C+s.W;
 const damage=rest&&!a.projectilesOnly?p*g('P')+(1-p)*(s.C*g('C')+s.W*g('W'))/rest:g('P');
 const survival=rho*log2(g('regen'))+(1-rho)*log2(g('hp')*g('wall')),tier=change.tier??base.tier,shift=k=>t||tier===base.tier?0:TIERS[tier][k]-TIERS[base.tier][k];
 const pressure=(w,sa,sh)=>a.attack*strength('attack',w*(1-sa),t)+wh*strength('health',w*(1-sh),t);
 const sa=base.skipAttack||0,sh=base.skipHealth||0,goal=pressure(base.wave,sa,sh)+a.attack*(survival-shift('attack'))+wh*(log2(damage)-shift('health'));
 const na=Math.min(.8,sa+g('skipAttack',0)),nh=Math.min(.8,sh+g('skipHealth',0));
 let lo=1,hi=30000;for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(pressure(mid,na,nh)<goal)lo=mid;else hi=mid;}
 return lo;
}
const GRID=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)for(let k=0;k<3;k++)GRID.push([i,j,k]);
function span(fn){const all=GRID.map(fn);return {low:Math.min(...all),mid:fn([1,1,1]),high:Math.max(...all)};}
const waveSpan=(arena,base,change)=>span(at=>endWave(arena,base,change,at));
// A run stopped at full boost says nothing about its own tier any more. The open question is the next tier, starting from this run.
const nextTier=base=>base.next&&TIERS[base.next]?base.next:null;
function projected(arena,base,change){
 const tier=nextTier(base);if(!tier)return {now:base.wave,...waveSpan(arena,base,change)};
 const now=endWave(arena,base,{tier}),gain=span(at=>endWave(arena,base,{...change,tier},at)-endWave(arena,base,{tier},at));
 return {now,tier,low:now+gain.low,mid:now+gain.mid,high:now+gain.high};
}
function farmRate(kind,base,change){
 const {power,tier}=RATE[kind],moved=change.tier!==undefined&&change.tier!==base.tier,up=change.tier>base.tier;
 return span(at=>base[kind]*(endWave('farm',base,change,at)/base.wave)**power[at[2]]*pick(change[kind]??1,at[1])*(moved?(kind==='coins'?change.tierCoins:1)*(up?tier[at[1]]:1/tier[2-at[1]]):1));
}

/* Levers: data from the stand, read here. */
// Table of [level, value], linear in between or on a power curve (log).
function read(table,level,log){
 if(level<=table[0][0])return table[0][1];
 for(let i=1;i<table.length;i++){const [x0,y0]=table[i-1],[x1,y1]=table[i];if(level<=x1)return log&&y0>0&&x0>0?y0*(level/x0)**(Math.log(y1/y0)/Math.log(x1/x0)):y0+(y1-y0)*(level-x0)/(x1-x0);}
 return table.at(-1)[1];
}
// Mean damage factor of Rend Armor over n projectile hits on one enemy. Havoc Bringer fills the stack at once with 10 % per proc.
function rend(level,hits,havoc){if(level<1)return 1;const chance=.001*(level+1),step=chance;let alive=1,sum=0,stack=0;for(let i=0;i<hits;i++){sum+=alive*Math.min(8,1+stack)+(1-alive)*8;stack+=chance*step;if(havoc)alive*=1-chance*.1;}return sum/hits;}
const REND_HITS=[[15,false],[50,true],[300,true]];
// One effect as [low, middle, high] change of the factors in `on`.
function strengthOf(e,from,to,lever,arena){
 if(e.arenas&&!e.arenas.includes(arena))return null;
 if(e.skip)return SKIP.map(f=>f*e.skip*(to-from));
 let v;
 if(e.rend)v=(ARENAS[arena].rendHits||REND_HITS).map(([n,h])=>rend(to,n,h)/rend(from,n,h));
 else if(e.add)v=[0,1,2].map(i=>(1+pick(e.add,i)*to)/(1+pick(e.add,i)*from));
 else if(e.curve)v=[0,1,2].map(()=>read(e.curve,to)/read(e.curve,from));
 else v=[0,1,2].map(i=>pick(e.factor,i)**((to-from)/(e.per||1)));
 if(e.part)v=v.map((x,i)=>1+(x-1)*e.part[i]);
 // A plain number still carries the uncertainty of where it comes from.
 if(!e.part&&!e.rend&&!Array.isArray(e.add)&&!Array.isArray(e.factor))v=v.map((x,i)=>x**BASIS_SPREAD[lever.basis][i]);
 return e.workshop?v.map((x,i)=>x**ARENAS[arena].workshop[i]):v;
}
function readLevel(lever,account){
 if(lever.kind==='toggle')return 0;
 const row=account?.sections?.find(s=>s.title===lever.row?.[0])?.rows?.find(r=>r.name===lever.row[1]);if(!row)return null;
 const value=String(row.value);
 if(lever.read==='rend')return /gesperrt/i.test(value)?0:Number(value.match(/L\s?(\d+)/)?.[1]??NaN)||null;
 if(lever.read==='plus'){const m=value.match(/x\s*(\d+),(\d\d)/);return m?Number(m[1]+m[2])-100:null;}
 // Some rows show no level, but the price of the next step names it.
 if(lever.read==='price')return lever.prices[String(row.next||'').match(/^(\d+)/)?.[1]]??null;
 const m=value.match(/L\s?(\d+)/)||value.match(/^(\d+(?:,\d+)?)/);return m?Number(m[1].replace(',','.')):null;
}
const COSTS=['days','coins','stones'];
// targets: {leverId: level}. Levels at or below the current one are ignored, so finished steps drop out by themselves.
function plan(model,targets,levels,speed){
 const active=[],cost={days:0,longest:0,coins:0,stones:0};
 for(const [id,target] of Object.entries(targets)){
  const lever=model.levers.find(l=>l.id===id),from=levels[id];if(!lever||from===null||from===undefined)continue;
  const tier=lever.kind==='tier',to=tier?Math.max(TIER_RANGE[0],Math.min(TIER_RANGE[1],target)):Math.min(lever.max,target);if(tier?to===from:to<=from)continue;
  const step={lever,from,to};for(const c of COSTS){step[c]=lever[c]?Math.max(0,read(lever[c],to,lever.log)-read(lever[c],from,lever.log)):0;}
  if(speed)step.days*=model.speed/speed;
  active.push(step);for(const c of COSTS)cost[c]+=step[c];cost.longest=Math.max(cost.longest,step.days);
 }
 return {active,cost};
}
function changes(model,active,arena,utility){
 const out={},merge=(key,v,add)=>{const old=out[key]??(add?0:1);out[key]=v.map((x,i)=>add?pick(old,i)+x:pick(old,i)*x);};
 for(const {lever,from,to} of active){
  for(const e of lever.effects||[]){const v=strengthOf(e,from,to,lever,arena);if(v)for(const key of e.on)merge(key,v,!!e.skip);}
  if(lever.kind==='tier'&&arena==='farm'){out.tier=to;out.tierCoins=TIERS[to].coins/TIERS[from].coins*(utility?utility(to)/utility(from):1);}
 }
 // Two levers that only pay off fully together, such as Golden Tower and Black Hole seconds.
 for(const p of model.pairs||[]){
  const [a,b]=p.levers.map(id=>{const s=active.find(x=>x.lever.id===id);return s?s.to-s.from:0;}),both=Math.min(a,b),alone=Math.max(a,b)-both;
  if(a||b)merge(p.on,BASIS_SPREAD.gerechnet.map(f=>1+f*(p.both*both+p.alone*alone)));
 }
 return out;
}
function evaluate(model,targets,{levels,bases,speed,utility}){
 const p=plan(model,targets,levels,speed),result={},c=Object.fromEntries(Object.keys(ARENAS).map(a=>[a,changes(model,p.active,a,utility)]));
 for(const arena of Object.keys(ARENAS))if(bases[arena])result[arena]={noise:ARENAS[arena].noise,...projected(arena,bases[arena],c[arena])};
 if(bases.farm)for(const kind of ['coins','cells'])result[kind]={now:bases.farm[kind],noise:bases.farm[kind]*.05,...farmRate(kind,bases.farm,c.farm)};
 return {...p,result};
}
root.TowerScenarioModel={ARENAS,TIERS,TIER_RANGE,FULL,strength,endWave,waveSpan,farmRate,read,readLevel,plan,changes,evaluate,rend};
if(typeof module!=='undefined')module.exports=root.TowerScenarioModel;
})(globalThis);
