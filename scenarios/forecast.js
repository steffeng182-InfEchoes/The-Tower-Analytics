// Run forecast: how far a run gets, when it passes a mark, and how good earlier forecasts were.
// Holds only general rules. Checkpoints of own runs come from the encrypted stand or from this device (docs/FORECAST.md).
(function(root){
'use strict';
const M=root.TowerScenarioModel||(typeof require==='function'?require('./model.js'):null),HOUR=3600000,DAY=24*HOUR,log2=Math.log2;
const AREAS=['farm','attack','ultimate','defense','utility'];
// Attack and UW runs end when wall regen no longer covers the hits, so enemy attack and Health Regen of a checkpoint say how far it goes.
const SURVIVAL=['attack','ultimate'];
// eased: the Enemy Damage perk. boosted: the Health Regen x8 perk. defense: share of damage left at the 98 % cap.
// hits: full hits per second the wall regen still covers when a run breaks. grow: regen follows the wave with this power.
const RULE={eased:.45,boosted:8.8,defense:.02,hits:[22,14,7],grow:[.9,1,1.1],drift:[.3,.22,.14],tier:[1,.83,.72],missing:[.5,0,0]};
// A tier change is less certain than another run on the same tier. Factors on the wave, from own pairs of runs.
const SAME={farm:[.95,1.01,1.07],defense:[.95,1.1,1.25],utility:[.92,1.05,1.25],attack:[.95,1.1,1.3],ultimate:[.95,1.1,1.3]},OTHER={farm:[.92,.98,1.05],defense:[.8,1,1.2],utility:[.85,1.05,1.3],attack:[.9,1.12,1.35],ultimate:[.9,1.12,1.35]};
const RAMP=.33,PAUSE={farm:[.95,1,1.03],other:[.9,.95,1]},AGE=.01;
const spanOf=fn=>({low:fn(0),mid:fn(1),high:fn(2)});
const inTable=t=>t>=M.TIER_RANGE[0]&&t<=M.TIER_RANGE[1];
// runs: [{area,tier,wave,hours,end,stopped}], newest first. Only what was known before `at` counts.
const known=(runs,at)=>runs.filter(r=>r.end<=at&&r.wave>0&&r.hours>0).sort((a,b)=>b.end-a.end);
function basis(runs,{area,tier,at}){
 const own=known(runs,at).filter(r=>r.area===area&&r.wave>=250&&at-r.end<45*DAY);
 // A farming run that was stopped by hand shows less than the tier allows, unless nothing went further.
 const best=t=>{const list=own.filter(r=>r.tier===t).slice(0,3),last=list[0];if(!last)return null;return last.stopped?list.reduce((a,b)=>b.wave>a.wave?b:a):last;};
 const all=[...new Set(own.map(r=>r.tier))].map(best).filter(r=>r.tier===tier||inTable(r.tier)&&inTable(tier));
 const distance=r=>(at-r.end)/DAY+6*Math.abs(r.tier-tier);
 return all.sort((a,b)=>distance(a)-distance(b))[0]||null;
}
function fromRun(run,{area,tier,at}){
 const skip=area==='utility'?0:.3,moved=run.tier!==tier,wave=moved?M.endWave(area,{wave:run.wave,tier:run.tier,skipAttack:skip,skipHealth:skip},{tier}):run.wave,f=(moved?OTHER:SAME)[area],steps=Math.abs(run.tier-tier),age=1+AGE*Math.max(0,(at-run.end)/DAY-1);
 // Far tiers were always overestimated for farming.
 const far=moved&&steps>1?[Math.max(.4,.8-.1*steps),1-.07*steps,1]:[1,1,1];
 return {low:wave*f[0]*far[0],mid:wave*f[1]*far[1],high:wave*f[2]*age*far[2]};
}
const level=(w,i)=>M.strength('attack',w*.72)-RULE.drift[i]*w/1000;
// Checkpoint {wave,attack,regen,eased,boosted}: the wave where regen no longer covers the hits, 0 = low, 1 = middle, 2 = high.
function breakWave(p,{shift=0,wall=1},i){
 const attack=log2(p.attack)+(p.eased?0:log2(RULE.eased))+shift*RULE.tier[i],regen=log2(p.regen*(p.boosted?1:RULE.boosted)*wall/RULE.defense);
 const spare=w=>regen+RULE.grow[i]*log2(w/p.wave)-attack-(level(w,i)-level(p.wave,i))-log2(RULE.hits[i])-(p.eased?0:RULE.missing[i])-(p.boosted?0:RULE.missing[i]);
 let lo=p.wave,hi=30000;if(spare(lo)<=0)return p.wave;for(let k=0;k<40;k++){const m=(lo+hi)/2;if(spare(m)>0)lo=m;else hi=m;}return lo;
}
const usable=p=>p&&p.wave>0&&p.attack>0&&p.regen>0;
// tracks: finished or running runs with checkpoints, newest first.
function lastTrack(tracks,{area,at}){return tracks.filter(t=>t.area===area&&t.start<at&&inTable(t.tier)).sort((a,b)=>b.start-a.start).map(t=>({...t,point:[...t.points].reverse().find(p=>usable(p)&&p.time<at)})).find(t=>t.point)||null;}
function pace(runs,{area,tier,at}){
 const all=known(runs,at).filter(r=>r.wave>=400),near=[r=>r.area===area&&r.tier===tier,r=>r.area===area,()=>true].map(f=>all.filter(f).slice(0,5)).find(l=>l.length)||[];
 const v=near.map(r=>r.wave/Math.max(.2,r.hours-RAMP)).sort((a,b)=>a-b);
 return v.length?v[Math.floor(v.length/2)]:650;
}
// run: {area,tier,start,points}. Uses checkpoints up to `at`, or none for the look before the start.
function forecast(run,{runs=[],tracks=[],wall=1}={},at=Infinity){
 const now=run.points?.filter(p=>p.time<=at).sort((a,b)=>a.time-b.time)||[],last=now.at(-1),q={area:run.area,tier:run.tier,at:run.start},base=basis(runs,q);
 let span=null,source=null;
 const live=SURVIVAL.includes(run.area)&&[...now].reverse().find(usable);
 if(live){span=spanOf(i=>breakWave(live,{wall},i));source={kind:'live',wave:live.wave};}
 else{
  const track=SURVIVAL.includes(run.area)&&inTable(run.tier)&&lastTrack(tracks.filter(t=>t.id!==run.id),q);
  // The enemy of another tier is the same curve, shifted by a fixed number of doublings.
  if(track){const shift=M.TIERS[run.tier].attack-M.TIERS[track.tier].attack,p=track.point;span=spanOf(i=>breakWave({...p,wave:p.wave},{shift:shift/(shift<0?RULE.tier[i]**2:1),wall},i));
   // A harder tier can break before the checkpoint, so walk back along the same curve.
   if(span.low<=p.wave)span=spanOf(i=>back(p,shift*(shift<0?1/RULE.tier[i]:RULE.tier[i]),wall,i));
   source={kind:'track',tier:track.tier};}
  else if(base){span=fromRun(base,q);source={kind:'run',tier:base.tier,wave:base.wave,same:base.tier===run.tier};}
 }
 if(!span)return null;
 if(last)span={low:Math.max(span.low,last.wave),mid:Math.max(span.mid,last.wave),high:Math.max(span.high,last.wave)};
 const v=pace(runs,q),from=last||{time:run.start,wave:0};
 // Clock time of a wave: early (0), expected (1), late (2). Pauses make runs slower than their reports.
 const clock=wave=>[2,1,0].map(i=>from.time+(Math.max(0,wave-from.wave)/(v*(PAUSE[run.area]||PAUSE.other)[i])+(last?0:RAMP))*HOUR);
 return {...span,source,pace:v,clock,passed:last?.wave||0,end:{early:clock(span.low)[0],mid:clock(span.mid)[1],late:clock(span.high)[2]}};
}
function back(p,shift,wall,i){
 const cover=w=>log2(p.regen*(p.boosted?1:RULE.boosted)*wall/RULE.defense)+RULE.grow[i]*log2(w/p.wave)-log2(p.attack)-(p.eased?0:log2(RULE.eased))-shift-(level(w,i)-level(p.wave,i))-log2(RULE.hits[i]);
 let lo=300,hi=30000;for(let k=0;k<40;k++){const m=(lo+hi)/2;if(cover(m)>0)lo=m;else hi=m;}return lo;
}
const chance=(f,wave)=>wave<=f.passed?'erreicht':wave<=f.low?'sehr wahrscheinlich':wave<=f.mid?'wahrscheinlich':wave<=f.high?'möglich':'unwahrscheinlich';
// The report that belongs to a started run: same tier and type, ended after the start.
function report(run,runs){return runs.filter(r=>r.area===run.area&&r.tier===run.tier&&r.end>run.start+HOUR/6&&r.end-r.hours*HOUR<run.start+1.5*HOUR&&r.end<run.start+20*HOUR).sort((a,b)=>a.end-b.end)[0]||null;}
// said: span given at that time. A run stopped by hand below the span proves nothing against it.
function verdict(said,done){return done.stopped&&done.wave>=M.FULL&&said.high>=M.FULL?'voll':done.wave>said.high?'weiter':done.wave<said.low?(done.stopped?'beendet':'kürzer'):'getroffen';}
root.TowerForecast={AREAS,SURVIVAL,RULE,forecast,basis,pace,chance,report,verdict};
if(typeof module!=='undefined')module.exports=root.TowerForecast;
})(globalThis);
