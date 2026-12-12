import { DAY, STEP, hold, note, person, send } from './sim-motion.js';
import { posts, roster, shiftAt, prepareBreaks, offsiteLife, homeStation } from './staff-roster.js';
import { barSeats } from './sim-behavior.js';
import { advanceStaffDuties } from './sim-staff-duties.js';
import { moodOf, personalityFor } from './human-mind.js';
import { advanceHomeLife, advanceNeeds, initialNeeds, needsSnapshot } from './workday-needs.js';

const standby = {
  front:'Reception · ready for guests', cleaner:'Checking the housekeeping board', chef:'Checking the kitchen tickets',
  server:'Watching the pass and dining room', bar:'Tending the bar', porter:'Checking the receiving ledger',
  maint:'Reviewing the hotel maintenance log',
};
const breakSeats = ['staffEastBench','staffWestBench'];
const staffGate = profile => profile.commute === 'Cycle' ? 'townWest' : 'townEast';

function startShift(a, start) {
  a.shiftStart = start;
  a.breaks = prepareBreaks(a.profile,start);
  a.breakSeat = null;
  a.pause = null;
  a.completedDuties = {};
}

export function initializeStaff(s) {
  s.employees = roster.map(profile => {
    const {id,name,post} = profile, position = posts[post];
    const start = shiftAt(s.now,profile);
    const working = s.now-start < profile.hours;
    const a = person(id,name,position.role,position.model,working?position.home:staffGate(profile),post==='cleaner'?48:65);
    a.profile=profile; a.post=post; a.onSite=working; a.duty=working; a.paid=working;
    a.bikeParked=profile.commute==='Cycle' && working;
    a.lastLeft=null; a.workMinutes=0; a.breakMinutes=0;
    a.needs=initialNeeds(profile,s.now); a.needsAt=s.now;
    startShift(a,working?start:start-DAY);
    if (!working) {
      hold(a,'off','Off duty',0);
      advanceHomeLife(a,s.now,0);
    }
    else {
      // An overnight employee is already part-way through their shift at the opening handover.
      a.breaks=a.breaks.filter(pause=>pause.due>=s.now);
      hold(a,'idle',standby[post],0);
      a.needs.intent=standby[post];
    }
    if (!s.staff[post] || working) s.staff[post]=a;
    return a;
  });
  s.deskCover=null;
}

export function deskWorker(s) {
  const cover=s.deskCover;
  return cover?.state==='coverDesk' && !cover.moving ? cover : s.staff.front;
}

export function deskAvailable(s) {
  const a=deskWorker(s);
  return a.duty && a.station==='reception' && !a.moving &&
    ['idle','coverDesk','deskMeal','onDutyTask'].includes(a.state);
}

function serviceWaiting(s,post) {
  if (post==='front') return s.deskQueue.length>0;
  if (post==='cleaner') return s.rooms.some(r=>r.status==='dirty') || ['Awaiting transfer','Awaiting unload'].includes(s.washer?.stage);
  if (post==='porter') return s.supply && s.supply.eta<s.now+12;
  if (post==='server') return s.orders.some(o=>o.kind!=='Bar' && (['Seated','Taking order','Ordered','Preparing','Ready at pass','Collecting','Out for service'].includes(o.status) || (o.status==='Waiting for companion' && o.meeting!=null && o.meeting<=s.now+8)));
  if (post==='maint') return false;
  return s.orders.some(o=>o.status==='Ordered' && (post==='bar')===(o.kind==='Bar'));
}

function needsOvertime(s,a) {
  if (a.post==='chef'||a.post==='server'||a.post==='bar') {
    const pendingOrder = s.orders.some(o=>!['Eating','Delivered','Complete'].includes(o.status) &&
      (o.kind==='Bar')===(a.post==='bar'));
    if (pendingOrder) return true;
    if (a.post==='server' || a.post==='bar') {
      const pendingClear = Object.entries(s.tableClear||{}).some(([seat,v])=>barSeats.includes(seat)===(a.post==='bar') && v.start!=null);
      if (pendingClear) return true;
    }
    return false;
  }
  if (a.post==='cleaner') return ['Awaiting transfer','Awaiting unload'].includes(s.washer?.stage) || Boolean(a.stayoverRoom);
  return a.post==='porter' && (['At loading dock','In transit','Receiving'].includes(s.supply?.stage) || Boolean(a.bellJob));
}

function release(s,a) {
  a.paid=false; a.duty=false;
  if (a.profile.commute==='Cycle') {
    send(a,'bikeRack','offShift','Walking to the cycle parking');
  } else {
    send(a,staffGate(a.profile),'offShift','Walking to the '+(a.profile.commute==='Bus'?'bus stop':'neighborhood'));
  }
  note(s,'staff',a.name+' clocked out');
}

function takePost(s,a) {
  s.staff[a.post]=a; a.duty=true; a.paid=true;
  send(a,homeStation(s,a.post),'returnStaff','Taking over the '+a.role.toLowerCase()+' station');
}

function briefing(s,post) {
  if(post==='front')return s.rooms.filter(r=>r.status==='occupied').length+' occupied rooms and expected arrivals';
  if(post==='cleaner')return s.rooms.filter(r=>r.status==='dirty').length+' rooms awaiting cleaning and the laundry';
  if(post==='porter')return s.supply ? 'the incoming delivery' : 'the next shuttle and luggage requests';
  return s.orders.filter(o=>o.kind!=='Bar').length+' open dining tickets and the next service';
}

function handleShiftChange(s,a) {
  const outgoing=s.staff[a.post];
  if (s.now<a.shiftStart || a.moving) return;
  if (!outgoing.duty || a===outgoing) {takePost(s,a); return;}
  if (outgoing.state!=='idle' || outgoing.moving || outgoing.task!=null) return;
  // Close the current transaction before handing over, even if other people queue.
  if (a.post==='front' && s.guests.some(g=>g.state==='desk'||g.state==='toDesk')) return;
  const home=posts[a.post].home;
  if (home!==homeStation(s,a.post)) return;
  if (outgoing.station!==home) {
    send(outgoing,home,'returnStaff','Returning to brief '+a.name);
    return;
  }
  const minutes=1.2;
  outgoing.facing=Math.atan2(a.x-outgoing.x,a.z-outgoing.z);
  a.facing=Math.atan2(outgoing.x-a.x,outgoing.z-a.z);
  const topic=briefing(s,a.post);
  hold(outgoing,'handingOver','Briefing '+a.name+' on '+topic,minutes);
  hold(a,'takingOver','Checking '+topic+' with '+outgoing.name,minutes);
  a.paid=true;
  note(s,'staff',outgoing.name+' began the '+a.role.toLowerCase()+' handover to '+a.name);
}

function breakSeat(s) {
  return breakSeats.find(seat=>!s.employees.some(a=>a.breakSeat===seat));
}

const pastries={croissant:'a butter croissant',muffin:'a chocolate muffin',tart:'a berry tart'};

function serveBreak(a) {
  const atDesk=a.state==='deskMeal';
  const packedFood=a.remaining<=7 ? a.profile.pastry : a.profile.packedDish;
  a.breakItem=a.pause.kind==='rest'?'water':packedFood;
  const eating='Eating '+(pastries[packedFood]??a.profile.meal)+(atDesk?' at the night desk':' from home');
  a.activity=a.breakItem==='water'?(atDesk?'Having water at reception':'Drinking water and resting'):eating;
}

function takeBreak(s,a,pause,seat) {
  a.pause=pause; a.breaks.shift(); a.breakSeat=seat;
  send(a,seat,'toBreak',pause.kind==='meal'?'Taking a packed meal to the garden bench':'Going outside for water and fresh air');
}

function askForCover(s,front) {
  const porter=s.staff.porter;
  if (!porter.duty || porter.state!=='idle' || porter.moving || porter.task!=null || serviceWaiting(s,'porter')) return;
  if (porter.shiftStart+porter.profile.hours-s.now<30) return;
  s.deskCover=porter;
  send(porter,'receptionBack','relieveDesk','Walking to cover reception for '+front.name);
}

function tryBreak(s,a) {
  // A long, busy stretch may warrant a drink before the next planned pause.
  const remaining=a.shiftStart+a.profile.hours-s.now;
  if(a.needs.thirst>=61 && remaining>18 && (!a.breaks[0] || a.breaks[0].due>s.now+30)) {
    a.breaks.unshift({kind:'rest',due:s.now,minutes:6,drinkOnly:true});
  }
  const pause=a.breaks[0];
  if (!pause || s.now<pause.due || s.now>=a.shiftStart+a.profile.hours-pause.minutes-3) return;
  // Keep one person in food service through both meal breaks.
  if (a.post==='server' || a.post==='chef') {
    const colleague=s.staff[a.post==='server'?'chef':'server'];
    if (colleague?.pause || colleague?.state==='backFromBreak') return;
  }
  if (serviceWaiting(s,a.post) && (a.post==='front' || s.now-pause.due<25)) return;
  if (a.post==='front') {
    if (a.id==='front-night' || pause.drinkOnly || (pause.kind==='rest' && !s.deskCover && s.now-pause.due>=8)) {
      a.pause=pause; a.breaks.shift();
      hold(a,'deskMeal','',pause.minutes);
      serveBreak(a);
      return;
    }
    if (!s.deskCover && breakSeat(s)) askForCover(s,a);
    return;
  }
  const seat=breakSeat(s);
  if (seat) takeBreak(s,a,pause,seat);
}

function returnFromCover(s,a) {
  s.deskCover=null;
  send(a,homeStation(s,'porter'),'returnStaff','Returning to receiving after desk relief');
}

function advanceCover(s,a) {
  const front=s.staff.front;
  if (a.moving) return;
  if (a.state==='relieveDesk') {
    if (front.state!=='idle' || !front.breaks.length || front.shiftStart+front.profile.hours-s.now<25) {
      returnFromCover(s,a); return;
    }
    const seat=breakSeat(s);
    if (!seat || s.deskQueue.length>0) return;
    takeBreak(s,front,front.breaks[0],seat);
    send(a,'reception','coverDesk','Covering reception for '+front.name);
    note(s,'staff',a.name+' covered reception for '+front.name);
  } else if (a.state==='coverDesk') {
    if (front.state==='backFromBreak' && !front.moving && !s.guests.some(g=>g.state==='desk'||g.state==='toDesk')) {
      send(front,posts.front.home,'returnStaff','Resuming reception after the break');
      returnFromCover(s,a);
    } else if (!s.deskQueue.length) {
      hold(a,'coverDesk','Covering reception for '+front.name,0);
    }
  }
}

function advanceBreak(s,a) {
  if (a.moving) return;
  if (a.state==='toBreak') {
    const meal=a.pause.kind==='meal';
    a.paid=!meal;
    hold(a,'onBreak','',a.pause.minutes,'sit');
    serveBreak(a);
  } else if (a.state==='onBreak' || a.state==='deskMeal') {
    if (a.state==='deskMeal') {
      if (s.deskQueue.length) {
        if(a.breakItem) a.activity='Waiting for the next guest at reception';
        a.breakItem=null; return;
      }
      a.pose='idle';
    }
    serveBreak(a);
    a.remaining-=STEP; a.breakMinutes+=STEP;
    if (a.remaining>1e-6) return;
    a.breakSeat=null; a.pause=null; a.breakItem=null; a.paid=true;
    const covered=a.post==='front' && a.state==='onBreak' && s.deskCover;
    send(a,covered?'receptionBack':homeStation(s,a.post),covered?'backFromBreak':'returnStaff','Returning from break');
  }
}

function advanceEmployee(s,a) {
  const profile=a.profile;
  if (a.state==='off') {
    const next=shiftAt(s.now+profile.early,profile);
    if (next<=a.shiftStart || s.now>next+profile.hours) return;
    startShift(a,next); a.onSite=true;
    if (profile.commute==='Cycle') {
      a.bikeParked=false;
      send(a,'bikeRack','arrivingStaff','Walking the bicycle to the staff rack');
    } else {
      send(a,posts[a.post].handover,'arrivingStaff','Walking in for the '+a.role.toLowerCase()+' shift');
    }
    return;
  }
  if (a.state==='offShift') {
    if (a.moving) return;
    if (profile.commute==='Cycle' && a.station==='bikeRack' && a.bikeParked) {
      if (a.pose!=='work') {
        hold(a,'offShift','Unlocking bicycle at the rack',0.25,'work');
        return;
      }
      a.remaining-=STEP;
      if (a.remaining>1e-6) return;
      a.bikeParked=false;
      send(a,'townWest','offShift','Walking the bicycle out to the west road');
      return;
    }
    a.onSite=false; a.lastLeft=s.now; hold(a,'off','Off duty',0);
    return;
  }
  if (a.state==='arrivingStaff' && !a.moving) {
    if (profile.commute==='Cycle' && a.station==='bikeRack') {
      if (!a.bikeParked) {
        a.bikeParked=true;
        hold(a,'arrivingStaff','Parking and locking bicycle at the rack',0.25,'work');
        return;
      }
      a.remaining-=STEP;
      if (a.remaining>1e-6) return;
      send(a,posts[a.post].handover,'arrivingStaff','Walking in for the '+a.role.toLowerCase()+' shift');
      return;
    }
    a.paid=true;
    hold(a,'readyStaff','Checking in and reading the shift notes',0);
  }
  if (a.state==='readyStaff') { handleShiftChange(s,a); return; }
  if (a.state==='takingOver') {
    a.remaining-=STEP;
    if (a.remaining<=1e-6) { release(s,s.staff[a.post]); takePost(s,a); }
    return;
  }
  if (a.state==='handingOver') return;
  if (s.deskCover===a) { advanceCover(s,a); return; }
  if (['toBreak','onBreak','deskMeal','backFromBreak'].includes(a.state)) { advanceBreak(s,a); return; }
  if (a.state==='returnStaff' && !a.moving) hold(a,'idle',standby[a.post],0);
  if (a.state==='toDuty' || a.state==='onDutyTask') { advanceStaffDuties(s,a); return; }
  if (a.state!=='idle' || a.moving || a.task!=null) return;
  if (s.now>=a.shiftStart+profile.hours) {
    // A scheduled successor physically claims the post before the old employee leaves.
    const next=s.employees.some(e=>e!==a && e.post===a.post && e.profile.start===(profile.end%DAY));
    if (!next && !needsOvertime(s,a)) release(s,a);
    return;
  }
  tryBreak(s,a);
  if (a.state==='idle' && !a.moving && s.deskCover!==a) advanceStaffDuties(s,a);
}

export function advanceStaff(s) {
  for (const a of s.employees) {
    advanceEmployee(s,a);
    const elapsed=s.now-a.needsAt;
    if (a.onSite) {
      const paused=Boolean(a.pause && a.breakItem);
      const intent=paused ? (a.breakItem==='water'?'Rehydrate and rest':'Finish the packed meal')
        : a.state==='offShift'?'Get home after work'
        : a.needs.thirst>=61?'Find a moment for water'
        : a.needs.hunger>=53?'Take a meal break after service'
        : a.needs.fatigue>=70?'Finish the shift and rest'
        : a.activity;
      advanceNeeds(a.needs,elapsed,{meal:paused && a.breakItem!=='water',water:paused && a.breakItem==='water',
        rest:paused,active:a.moving || a.pose==='carry',intent});
      a.needsAt=s.now;
    } else if (elapsed>=1 || a.lastLeft===s.now) {
      advanceHomeLife(a,s.now,elapsed);
      a.needsAt=s.now;
    }
    if (a.paid) {s.wages+=posts[a.post].wage*STEP/60; a.workMinutes+=STEP;}
  }
}

function phaseOf(a) {
  if (a.state==='offShift') return 'Commuting';
  if (a.state==='deskMeal' && !a.breakItem) return 'On shift';
  if (a.state==='onBreak' || a.state==='deskMeal') return a.pause.kind==='meal'?'Meal break':'Rest break';
  if (a.state==='toBreak' || a.state==='backFromBreak') return 'Break';
  if (a.state==='arrivingStaff') return 'Arriving';
  if (['takingOver','handingOver','readyStaff'].includes(a.state)) return 'Handover';
  if (['coverDesk','relieveDesk'].includes(a.state)) return 'Covering reception';
  return 'On shift';
}

const placeNames = {
  serverBriefing:'Dining room handover',porterBriefing:'Receiving handover',laundryBriefing:'Laundry handover',
  reception:'Reception',receptionBack:'Behind reception',receptionKeys:'Key cabinet',laundry:'Laundry',laundryDoor:'Laundry entrance',
  kitchen:'Kitchen range',kitchenAisle:'Kitchen aisle',kitchenExit:'Kitchen entrance',
  service:'Kitchen pass',kitchenPass:'Kitchen pass',passShelf:'Plating counter',passPickup:'Service pass',
  receiving:'Receiving bay',receivingLedger:'Receiving desk',loading:'Loading dock',coldStore:'Cold store',dryStore:'Dry pantry',prepBench:'Prep bench',
  washer:'Washer',dryer:'Dryer',linenCart:'Linen cart',linenHamper:'Linen hamper',bar:'Bar',barNorth:'North bar',barSouth:'South bar',barServe:'Bar counter',
  wineCabinet:'Wine cabinet',buffetStation:'Buffet counter',dining:'Dining room stand',diningCross:'Dining room',loungeAisle:'Reading lounge',lobbyFront:'Hotel lobby',lobbyPalm:'Lobby palm planter',
  bellCart:'Bellman cart',lobbyEast:'East lobby',lobbyGreet:'Hotel entrance',
  utilityBench:'Utility room',bridgeApex:'Creek footbridge',gardenBend:'East garden path',
  staffEastBench:'East garden bench',staffWestBench:'West garden bench',
  bikeRack:'Staff cycle parking',westCycleCorner:'West service path',townEast:'Town pavement',townWest:'West town pavement',
};

function workLocation(a) {
  const id=a.moving?a.dest:a.station;
  const room=/^room(\d+)/.exec(id),table=/^table(\d+)/.exec(id);
  const place=placeNames[id] ?? (room?'Room '+room[1]:table?'Dining table '+table[1]:'Hotel');
  return a.moving?'On the way to '+place:place;
}

export function staffSnapshot(s) {
  return s.employees.map(a=>{
    const off=a.onSite?null:offsiteLife(a.profile,s.now,a.lastLeft);
    const nextStart=a.onSite?a.shiftStart:shiftAt(s.now,a.profile)+DAY;
    const due=a.breaks[0];
    const location=off?.location ?? workLocation(a);
    return {
      id:a.id,name:a.name,role:a.role,post:a.post,onSite:a.onSite,paid:a.paid,
      phase:off?.phase??phaseOf(a),activity:off?.activity??a.activity,location,
      needs:needsSnapshot(a.needs),
      shiftStart:nextStart,shiftEnd:nextStart+a.profile.hours,
      nextBreak:a.onSite&&a.state!=='offShift'&&due?{kind:due.kind,minute:due.due}:null,
      paidMinutes:Math.round(a.workMinutes*10)/10,breakMinutes:Math.round(a.breakMinutes*10)/10,
      mood: a.onSite ? moodOf(a) : off?.phase,
      likes: personalityFor(a).likes,
      dislikes: personalityFor(a).dislikes,
    };
  });
}
