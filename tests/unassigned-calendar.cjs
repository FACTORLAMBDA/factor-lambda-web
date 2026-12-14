const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const pkg=path.join(__dirname,'../work/pglite/package'),{PGlite}=require(path.join(pkg,'dist/index.cjs')),{btree_gist}=require(path.join(pkg,'dist/contrib/btree_gist.cjs'));
const calendar=require('../lib/admin-calendar');
(async()=>{const db=new PGlite({extensions:{btree_gist}}),fetch=global.fetch;try{
 await db.exec('create schema extensions;create role anon;create role authenticated;create role service_role;');
 for(const name of ['repro-quotes','direct-repro-bookings','admin-booking-actions','consultation-bookings','private-calendar','mechanics-calendar','calendar-closures','online-calendar-capacity','calendar-shared-places','unassigned-calendar','unassigned-calendar'])await db.exec(fs.readFileSync('database/'+name+'.sql','utf8'));
 const a={...calendar.appointment('2028-01-10T08:00','2028-01-10T10:00'),mechanic:'',billedHours:null};
 async function save(resource){return (await db.query('select fl_private_calendar_save($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) result',[null,null,a,'Trabajo sin asignar',{},'','',''+resource,'live','Alta manual','taller@factorlambda.com'])).rows[0].result;}
 await save('consult-joaquin');await save('consult-german');const u=await save('unassigned');await save('unassigned');
 const rows=(await db.query('select fl_private_calendar_list($1,$2) rows',[a.start,a.end])).rows[0].rows;
 assert.equal(rows.length,4);assert.equal(rows.filter(r=>r.resource==='unassigned').length,2);
 const created=rows.find(r=>r.id===u.id);assert.equal(created.config.appointment.mechanic,'');assert.equal(created.total_cents,null);assert.equal(created.config.manualAppointment,true);
 process.env.SUPABASE_URL='https://calendar-test.supabase.co';process.env.SUPABASE_SERVICE_ROLE_KEY='test';let body;
 global.fetch=async(url,options)=>{body=JSON.parse(options.body);return new Response('{}');};
 await calendar.save({title:'Sin responsable',resource:'unassigned',mode:'live',start:'2028-01-10T08:00',end:'2028-01-10T09:00',confirmed:true});
 assert.equal(body.p_resource,'unassigned');assert.equal(body.p_customer.name,'');assert.equal(body.p_appointment.mechanic,'');
 console.log('PASS unassigned calendar: same time as Joaquin and German, multiple overlaps, optional customer/mechanic, API validation, no payment and repeat migration');
}finally{global.fetch=fetch;await db.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
