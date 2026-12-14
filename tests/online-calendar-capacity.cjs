const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const pkg=path.join(__dirname,'../work/pglite/package'),{PGlite}=require(path.join(pkg,'dist/index.cjs')),{btree_gist}=require(path.join(pkg,'dist/contrib/btree_gist.cjs'));
const {available}=require('../lib/online-calendar');
(async()=>{const db=new PGlite({extensions:{btree_gist}});try{
 await db.exec('create schema extensions;create role anon;create role authenticated;create role service_role;');
 for(const name of ['repro-quotes','direct-repro-bookings','admin-booking-actions','consultation-bookings','private-calendar','mechanics-calendar','calendar-closures','online-calendar-capacity','online-calendar-capacity'])await db.exec(fs.readFileSync('database/'+name+'.sql','utf8'));
 const day='2028-01-10',iso=(time,date=day)=>date+'T'+time+':00+01:00';
 async function booking(start,end,resource='repro',extra={},state='held',mode='live'){
   const id=randomUUID(),config={flow:'direct-v1',serviceKind:'consultation',...extra};
   await db.query('insert into fl_quote_requests(id,customer,vehicle,config,stripe_mode) values($1,$2,$3,$4,$5)',[id,{}, {},config,mode]);
   await db.query('insert into fl_repro_bookings(quote_id,stripe_mode,starts_at,ends_at,state,resource) values($1,$2,$3,$4,$5,$6)',[id,mode,iso(start),iso(end),state,resource]);return id;
 }
 const a=await booking('08:00','08:30','consult-german');
 await booking('08:00','08:30','consult-joaquin');
 await booking('08:30','10:00','repro',{serviceKind:'repro'});
 await assert.rejects(()=>booking('08:30','09:00','consult-german'),e=>e.code==='23P01');
 const rules=async()=> (await db.query('select fl_online_calendar_rules($1,$2) as r',[day,'live'])).rows[0].r;
 const selection=(start,end)=>({time:start,start:iso(start),end:iso(end)});
 assert.equal(available(selection('08:00','08:30'),await rules()),false);
 assert.equal(available(selection('09:00','09:30'),await rules()),true);
 const held=await booking('09:00','09:30','consult-german');
 await booking('08:30','09:00','consult-german',{},'held','test');
 await db.query("update fl_repro_bookings set state='released' where quote_id=$1",[a]);
 assert.equal(available(selection('08:00','08:30'),await rules()),true);
 await booking('08:30','09:00','consult-german');
 const manual=await booking('11:00','12:00','mechanics',{flow:'admin-v1',manualAppointment:true,title:'Mantenimiento'},'confirmed');
 assert.equal(available(selection('10:30','11:30'),await rules()),false);
 assert.equal(available(selection('12:00','12:30'),await rules()),true);
 await assert.rejects(()=>booking('11:30','12:00','consult-joaquin'),e=>e.code==='23P01');
 // Manual work remains unrestricted and is not included in the online count.
 await booking('11:00','12:00','mechanics',{flow:'admin-v1',manualAppointment:true,title:'Trabajo paralelo'},'confirmed');
 assert.equal((await rules()).hours.some(h=>h.hour==='11'),false);
 await db.query("update fl_quote_requests set config=config||'{\"adminCancelled\":true}'::jsonb where id=$1",[manual]);
 const holiday=await booking('15:00','15:30','mechanics',{flow:'admin-v1',manualAppointment:true,title:'Festivo local'},'confirmed');
 assert.equal(available(selection('14:00','14:30'),await rules()),false);
 await assert.rejects(()=>booking('14:00','14:30','consult-german'),e=>e.code==='23P01');
 await db.query("update fl_quote_requests set config=config||'{\"adminArchived\":true}'::jsonb where id=$1",[holiday]);
 assert.equal(available(selection('14:00','14:30'),await rules()),true);
 await db.query('select fl_calendar_closure_save(null,$1,$2,$3,$4)',['Festivo','',iso('15:00'),iso('16:00')]);
 assert.equal(available(selection('08:00','08:30'),await rules()),false);
 // A valid held reservation still confirms after a subsequent closure.
 await db.query("update fl_repro_bookings set state='confirmed' where quote_id=$1",[held]);
 await db.exec('set role anon');await assert.rejects(()=>db.query('select fl_online_calendar_rules($1,$2)',[day,'live']));await db.exec('reset role');
 assert.throws(()=>available(selection('08:00','08:30'),null));
 console.log('PASS global 3/hour, mixed services, mode isolation, release, manual overlaps, full-day holidays, closures, existing payment confirmation, private RPC and repeat migration');
}finally{await db.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
