import { DAY, minuteOfDay } from './sim-motion.js';
import { advancePressures, needsView } from './guest-needs.js';

// One-time travellers leave the rendered district. Keep their onward trip
// for a day. No off-property meal or bed is a sale for Juniper House.
function advance(needs,minutes,phase){
  const meal=phase==='Eating';
  advancePressures(needs,minutes,{
    walking:phase==='Walking',asleep:phase==='Sleeping',wash:phase==='Washing'?9:0,
    food:meal?4:0,water:meal?4:phase==='Drinking'?24:0,social:phase==='Visiting'?-1.5:.025,
  });
}

export function journeyAfter(a,now){
  const {id,name,role}=a, motor=role==='Motorist';
  const start=now, stops=[];
  const needs={...a.needs};
  const meals=new Set(a.meals);
  function mealTime(time){
    const t=minuteOfDay(time),day=Math.floor(time/DAY);
    const name=t>=390 && t<590?'Breakfast':t>=690 && t<925?'Lunch':t>=1050 && t<1335?'Dinner':null;
    if(!name || meals.has(name+day))return null;
    meals.add(name+day);
    return name.toLowerCase();
  }
  function leg(duration,phase,location,activity,intent){
    stops.push({minute:now,phase,location,activity,intent,needs:{...needs}});
    advance(needs,duration,phase);
    now+=duration;
  }
  const station='Central station', home='Home';
  let destination=home;
  if(motor){
    leg(9,'Driving','In town','Driving on to '+a.destination,'Reach '+a.destination);
    leg(3,'Arriving',a.destination,'Parking and walking from the car','Finish the journey');
    if(a.purpose==='Morning commute'){
      destination=a.origin;
      leg(5,'At work',a.destination,'Checking in at work','Start the workday');
    }else if(a.purpose==='Daytime errands'){
      destination=a.origin;
      leg(35,'Shopping',a.destination,'Picking up shopping','Finish errands');
      leg(18,'Driving','In town','Driving home to '+destination,'Put the shopping away');
    }else if(a.purpose==='Evening visit'){
      destination=a.origin;
      leg(46,'Visiting',a.destination,'Visiting friends','Catch up with friends');
      leg(16,'Driving','In town','Driving home to '+destination,'Get home for the night');
    }else destination=a.destination;
  }else if(a.purpose==='out'){
    if(a.state==='boardingShuttle')leg(17,'Travelling','Hotel shuttle','Taking the shuttle to Central station','Reach the station');
    else leg(26,'Walking','In town','Walking to Central station with luggage','Reach the station');
    leg(8,'Travelling',station,'Checking the departure board and finding the platform','Catch the train home');
    if(needs.hunger>50){
      const meal=mealTime(now);
      leg(19,'Eating',station,'Having '+(meal??'a snack')+' at the station café','Eat before the train');
    }
    leg(74,'Travelling','On the train','Travelling home by train','Get home');
    leg(17,'Walking','Home district','Walking home with luggage','Unpack');
    leg(12,'At home',home,'Unpacking after the trip','Settle in');
  }else{
    destination='Nearby hotel';
    leg(12,'Walking','In town','Walking to another hotel','Find a room');
    leg(12,'Arriving',destination,'Arranging a room and leaving bags','Settle in');
  }
  // Walk a small set of activity boundaries once, then sample the current
  // activity analytically. A vehicle passing the frontage adds no per-tick work.
  let atWork=motor && a.purpose==='Morning commute';
  const homeBase=()=>destination==='Nearby hotel'?'At hotel':'At home';
  while(now<start+DAY){
    const t=minuteOfDay(now);
    const location=atWork?a.destination:destination;
    if(t>=1335 || t<390){
      leg((390-t+DAY)%DAY,'Sleeping',destination,'Sleeping through the night','Rest until morning');
      leg(12,'Washing',destination,'Washing and getting dressed','Get ready for the day');
      continue;
    }
    if(atWork && t>=1020){
      atWork=false;
      leg(23,'Driving','In town','Returning home to '+destination,'Finish the commute');
      continue;
    }
    const meal=needs.hunger>=32 ? mealTime(now) : null;
    if(meal){
      leg(23,'Eating',location,'Having '+meal+' '+(atWork?'on a work break':destination==='Nearby hotel'?'at the hotel':'at home'),'Have a meal');
    }else if(needs.hunger>65){
      leg(9,'Eating',location,'Having a snack','Eat something between meals');
    }else if(needs.thirst>43){
      leg(2,'Drinking',location,'Taking a water break','Have a drink');
    }else if(needs.hygiene>76){
      leg(10,'Washing',location,'Taking time to freshen up','Freshen up');
    }else if(t>=1290){
      leg(1335-t,homeBase(),location,'Getting ready for bed','Settle down for the night');
    }else{
      const next=atWork?1020:t<600?600:t<930?930:t<1110?1110:1290;
      const activity=atWork?(t<720?'Working through the morning':'Finishing the afternoon shift'):
        t<600?'Making plans for the morning':t<930?'Catching up on errands':t<1110?'Reading and answering messages':'Relaxing for the evening';
      leg(Math.min(65,next-t),atWork?'At work':homeBase(),location,activity,atWork?'Finish the shift':'Take time for personal plans');
    }
  }
  function current(time){
    const stop=stops.findLast(e=>e.minute<=time);
    const n={...stop.needs};
    advance(n,time-stop.minute,stop.phase);
    return {id,name,role,phase:stop.phase,location:stop.location,activity:stop.activity,onSite:false,needs:needsView(n,stop.intent)};
  }
  return {start,role,current,stops:stops.filter((e,i)=>e.activity!==stops[i-1]?.activity)};
}
