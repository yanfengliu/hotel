import { DAY } from './sim-motion.js';

// These are city-side activities. The public route to and from the hotel
// remains visible until the person reaches the edge of the modelled pavement.
const places = {
  'Merchant Exchange':['Walking to the client’s office at the Exchange','Sending follow-up notes to the client'],
  'Convention Hall':['Finding the registration desk at Convention Hall','Exchanging contact details with delegates'],
  'Design District':['Finding the project studio in the Design District','Agreeing the next steps with the design team'],
  'Civic Centre':['Walking to the client reception at the Civic Centre','Writing up the agreed changes to the plans'],
  'Old Town':['Finding the walking tour in Old Town','Picking up a book at the Old Town bookshop'],
  'River Quarter':['Finding the start of the riverside trail','Stopping for photographs near the boat museum'],
  'Museum Quarter':['Walking to the museum entrance and getting a ticket','Looking through postcards at the museum shop'],
  'Harbour Gardens':['Following the waterfront path to the gardens','Stopping for photographs outside the glasshouses'],
  'Market Square':['Walking to the traders’ stalls in Market Square','Collecting purchases from the market stalls'],
  'Old Harbour':['Following the street down to the fishing harbour','Stopping to watch the boats on the quay'],
};

export function townDay(guest,arrival,returnWalk) {
  const trip=guest.routine;
  const personal=(guest.number*17+trip.day*7)%43;
  // Time on the hotel-side pavement was already spent. Only allocate the
  // remaining interval to travel and appointments on the far side.
  const minutes=returnWalk-arrival;
  const walk=Math.min(minutes*.16,(340+personal*7)/guest.speed);
  const start=arrival+walk, back=returnWalk-walk;
  const wrap=!trip.localWalk && back-start>=110 ? 7+personal%8 : 0;
  const end=back-wrap, length=end-start;
  const [approach,wrapUp]=places[trip.destination];
  const [first,middle,last]=trip.stops;
  const agenda=[{at:arrival,activity:trip.localWalk?'Walking into the old town square':approach}];
  const add=(at,activity,meal=false)=>agenda.push({at,activity,meal});
  const base=trip.day*DAY;
  // Leave time at the destination before lunch. A late arrival or a lunch
  // already eaten at the hotel moves on to the remaining appointments.
  const lunchStart=Math.max(base+719+personal,start+Math.min(25,length*.22));
  const lunchMinutes=29+personal%17;
  const alreadyAte=guest.meals.has('Lunch'+trip.day);
  const takeLunch=trip.lunchStop && !alreadyAte && lunchStart<base+810 &&
    length>=95 && lunchStart+lunchMinutes+20<=end;
  const afterMorningSession=start>=base+800 || (trip.purpose==='Business' && alreadyAte && start>=base+720);
  const afternoonArrival=trip.lunchStop && afterMorningSession && !takeLunch;
  add(start,afternoonArrival?last:first);
  if(takeLunch){
    add(lunchStart,middle,true);
    add(lunchStart+lunchMinutes,last);
  } else if(!trip.lunchStop) {
    if(length>=26)add(start+length*.4,middle);
    if(length>=95)add(start+length*.7,last);
  } else if(!afternoonArrival && length>=95) {
    const later=trip.purpose==='Business'?Math.max(base+780,start+length*.56):start+length*.56;
    if(later+15<end)add(later,last);
  }
  if(wrap)add(end,wrapUp);
  add(back,'Walking back through '+trip.destination+' toward the hotel');
  return agenda;
}
