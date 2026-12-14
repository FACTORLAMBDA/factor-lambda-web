function validate(rules){
  if(!rules||rules.hourlyLimit!==3||!Array.isArray(rules.blocks)||!Array.isArray(rules.hours)){
    const error=new Error('No se pudo comprobar la disponibilidad del calendario. Inténtalo de nuevo.');error.status=503;throw error;
  }
  return rules;
}
function available(appointment,rules){
  validate(rules);
  const hour=appointment.time.slice(0,2);
  if(rules.hours.some(row=>String(row.hour).padStart(2,'0')===hour&&Number(row.booked)>=rules.hourlyLimit))return false;
  return !rules.blocks.some(row=>Date.parse(appointment.start)<Date.parse(row.ends_at)&&Date.parse(appointment.end)>Date.parse(row.starts_at));
}
module.exports={available,validate};
