'use strict';
// This checks the dedicated public, RLS-restricted Tower database health RPC.
// The embedded sb_publishable key is intentionally public; NEVER put service_role or secret keys here.
const url='https://tzgbsiwchzrkvntcnikx.supabase.co/rest/v1/rpc/tower_public_health';
const key="sb_publishable_zuZiLd3vzAal0wQcTQ-iXg_fT5CvvtG";
async function main(fetcher=fetch){
 const response=await fetcher(url,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('Tower database health check HTTP '+response.status);
 const value=await response.json();
 if(value?.database!==true||value?.schema!=='guild-v1'||value?.public!==true)throw Error('Unexpected Tower database health payload');
 return value;
}
module.exports={main};
if(require.main===module){main().then(()=>console.log('Tower database reachable; guild-v1 verified')).catch(e=>{console.error('::error::'+e.message);process.exitCode=1;});}
