const withGuest=new Set([
  'fromCurb','queue','deskOverflow','toDesk','desk','waitRoom','toCurb',
  'waitShuttle','toShuttleDoor','boardingShuttle','leftOnFoot',
]);

// A physical case has one custodian. The front desk keeps it until the
// porter finishes loading it or the guest returns to claim it personally.
export function caseLocation(guest,cartOwner){
  if(!guest)return 'suite'; // occupied, traveller out on a day trip
  if(guest.role!=='Guest')return null;
  if(guest.id===cartOwner)return 'cart';
  if(['waiting','self','delivery'].includes(guest.luggage))return 'desk';
  if(guest.state==='toRoom' && guest.luggage==='collected')return 'guest';
  return withGuest.has(guest.state)?'guest':'suite';
}
