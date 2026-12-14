const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const pkg=path.join(__dirname,'../work/pglite/package'),{PGlite}=require(path.join(pkg,'dist/index.cjs')),{btree_gist}=require(path.join(pkg,'dist/contrib/btree_gist.cjs'));
const {available}=require('../lib/online-calendar');
(async()=>{const db=new PGlite({extensions:{btree_gist}});try{
 await db.exec('create schema extensions;create role anon;create role authenticated;create role service_role;');
 for(const name of ['repro-quotes','direct-repro-bookings','admin-booking-actions','consultation-bookings','private-calendar','mechanics-calendar','calendar-closures','online-calendar-capacity','calendar-shared-places','calendar-shared-places'])await db.exec(fs.readFileSync('database/'+name+'.sql','utf8'));
 const day='2028-01-10',iso=t=>day+'T'+t+':00+01:00';
 async function add(start,end,manual=false,resource='consult-german',title='Mantenimiento'){
  const id=randomUUID();await db.query('insert into fl_quote_requests(id,customer,vehicle,config,stripe_mode) values($1,$2,$3,$4,$5)',[id,{}, {},{flow:manual?'admin-v1':'direct-v1',serviceKind:'consultation',manualAppointment:manual,title},'live']);
  await db.query('insert into fl_repro_bookings(quote_id,stripe_mode,starts_at,ends_at,state,resource) values($1,$2,$3,$4,$5,$6)',[id,'live',iso(start),iso(end),manual?'confirmed':'held',resource]);return id;
 }
 const rules=async()=> (await db.query('select fl_online_calendar_rules($1,$2) r',[day,'live'])).rows[0].r;
 const free=async(s,e)=>available({time:s,start:iso(s),end:iso(e)},await rules());
 await add('08:00','17:00',true,'mechanics');await add('08:00','13:00',true,'mechanics');
 assert.equal(await free('08:00','08:30'),true);
 const third=await add('08:00','08:30');assert.equal(await free('08:00','08:30'),false);
 await assert.rejects(()=>add('08:00','08:30'),e=>e.code==='23P01');
 assert.equal(await free('08:30','09:00'),true);
 await db.query("update fl_repro_bookings set state='released' where quote_id=$1",[third]);
 assert.equal(await free('08:00','08:30'),true);
 // Sequential appointments do not add up as simultaneous occupancy.
 await add('10:00','10:15');await add('10:15','10:30');
 assert.equal(await free('10:30','11:00'),true);
 assert.equal(await free('10:00','10:30'),false);
 // Same consultation resource can accept up to the shared capacity.
 await add('14:00','14:30');await add('14:00','14:30');
 assert.equal(await free('14:00','14:30'),false);
 // Staff may exceed capacity manually; online availability then closes.
 await add('15:00','16:00',true,'mechanics');await add('15:00','16:00',true,'mechanics');
 assert.equal(await free('15:00','15:30'),false);
 await add('16:00','16:30',true,'mechanics','Festivo local');
 assert.equal(await free('09:00','09:30'),false);
 await db.exec('set role anon');await assert.rejects(()=>db.query("select * from fl_calendar_full_intervals('live')"));await db.exec('reset role');
 console.log('PASS two long manual bookings allow third; fourth blocked atomically; release and exact boundaries; sequential versus concurrent; shared consultation resource; manual freedom; full-day holiday; repeat migration');
}finally{await db.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
