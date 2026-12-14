const assert=require('node:assert/strict');
const reservations=require('../lib/repro-reservations'),consultations=require('../lib/consultations');
let rules={hourlyLimit:3,blocks:[],hours:[{hour:'08',booked:3}]};
process.env.SUPABASE_URL='https://calendar-test.supabase.co';process.env.SUPABASE_SERVICE_ROLE_KEY='test';
const original=global.fetch;
global.fetch=async url=>new Response(JSON.stringify(String(url).endsWith('/fl_online_calendar_rules')?rules:[]),{status:200});
(async()=>{try{
 let date=new Date(Date.now()+10*86400000);while([0,6].includes(date.getUTCDay()))date=new Date(+date+86400000);const day=date.toISOString().slice(0,10);
 for(const load of [()=>reservations.availability(day,false,'live'),()=>consultations.availability(day,'german','live'),()=>consultations.availability(day,'joaquin','live')]){
   const result=await load();assert.equal(result.slots.find(s=>s.start==='08:00').available,false);
   assert.equal(result.slots.find(s=>s.start==='09:00').available,true);
 }
 rules={hourlyLimit:3,hours:[],blocks:[{starts_at:reservations.instant(day,'08:30').toISOString(),ends_at:reservations.instant(day,'09:00').toISOString()}]};
 assert.equal((await reservations.availability(day,false,'live')).slots.find(s=>s.start==='08:00').available,false);
 assert.equal((await consultations.availability(day,'german','live')).slots.find(s=>s.start==='08:00').available,true);
 assert.equal((await consultations.availability(day,'german','live')).slots.find(s=>s.start==='08:30').available,false);
 rules=null;await assert.rejects(()=>reservations.availability(day,false,'live'),e=>e.status===503);
 console.log('PASS public repro and consultation availability: shared hourly capacity, full-duration manual blocks, boundaries and fail-closed RPC');
}finally{global.fetch=original;}})().catch(e=>{console.error(e);process.exitCode=1;});
