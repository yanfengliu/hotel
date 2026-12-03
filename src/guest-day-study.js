import { createSimulation, DEFAULT_SEED } from './sim.js';
import { createWorld } from './world.js';
import { clock } from './lounge-replay.js';
import { guestDayTrips, nextGuestMinute } from './guest-day-recording.js';

const byId = id=>document.getElementById(id);
const moments = ['leaving','away','return','evening'];
const phaseTitles = {outbound:'Leaving the hotel',away:'In town',returning:'Returning to the hotel',complete:'Back at the hotel'};

async function open() {
  const trips = guestDayTrips();
  if (!trips.length) throw new Error('The opening day contains no completed guest outing');
  let trip,sim,snap,minute,playing=false,lastFrame=0,view='',selection='';
  const guestSelect=byId('day-guest'),slider=byId('day-scrub'),play=byId('day-play');
  const world = await createWorld(byId('day-world'),{onSelect:()=>{selection=''; draw();}});
  world.setLabels(false);
  for (const t of trips) guestSelect.add(new Option(t.name+' · '+t.purpose,t.id));

  function pauseOrPlay(value) {
    playing=value; play.textContent=value?'Pause':'Play';
    play.setAttribute('aria-pressed',String(value));
  }

  function draw(dt=0) {
    const room=snap.rooms.find(r=>r.guestId===trip.id);
    const phase=room.routine.phase, guest=snap.agents.find(a=>a.id===trip.id);
    const offsite=phase==='away';
    let nextView='overview';
    if (offsite || (guest?.station?.startsWith('room'+trip.room) && !guest.moving)) nextView='room'+trip.room;
    else if (guest?.station?.startsWith('table') || guest?.station==='barSeat') nextView='restaurant';
    else if (guest?.z<-.8) nextView='rooms';
    else if (guest && Math.abs(guest.x)<6 && guest.z<9.4) nextView='lobby';
    if (view!==nextView) {
      world.setView(nextView);
      if (nextView==='overview') world.zoom(.85);
      view=nextView;
    }
    const selected=offsite?'room':'agent';
    if(selection!==selected){
      world.setSelection({type:selected,id:offsite?room.id:trip.id});
      selection=selected;
    }
    world.update(snap,dt);
    byId('day-phase').textContent=trip.purpose+' · '+(phaseTitles[phase]??'At the hotel');
    byId('day-activity').textContent=room.activity;
    let detail='Room '+room.id+' · Expected back '+clock(room.routine.returnAt);
    if (offsite) detail=room.routine.destination+' · Room '+room.id+' held until return';
    if (phase==='returning') detail='Room '+room.id+' · Left at '+clock(trip.start);
    if (phase==='complete') detail='Room '+room.id+' · Returned '+clock(trip.back);
    byId('day-detail').textContent=detail;
    byId('day-clock').textContent=clock(minute);
    slider.value=String(minute); slider.setAttribute('aria-valuetext',clock(minute));
    const current={outbound:'leaving',away:'away',returning:'return',complete:'evening'}[phase];
    for(const m of moments) {
      const button=byId('day-'+m);
      if(m===current) button.setAttribute('aria-current','step'); else button.removeAttribute('aria-current');
    }
  }

  function seek(time,dt=0) {
    if (!sim || time<minute) sim=createSimulation(DEFAULT_SEED,{startMinute:time});
    else sim.advance(time-minute);
    minute=time; snap=sim.snapshot(); draw(dt);
  }
  function choose() {
    trip=trips.find(t=>t.id===guestSelect.value);
    slider.min=String(trip.start); slider.max=String(trip.evening);
    byId('day-end').textContent=clock(trip.evening);
    pauseOrPlay(false); view=''; selection=''; seek(trip.leaving);
  }
  guestSelect.onchange=choose;
  for (const m of moments) byId('day-'+m).onclick=()=>{
    pauseOrPlay(false); view=''; seek(trip[m==='return'?'returning':m]);
  };
  slider.oninput=()=>{pauseOrPlay(false);seek(Number(slider.value));};
  play.onclick=()=>{
    if(!playing && minute>=trip.evening) seek(trip.start);
    pauseOrPlay(!playing);
  };
  choose();
  guestSelect.disabled=false;
  document.querySelector('.day-card').hidden=false; byId('day-loading').hidden=true;
  window.__guestDayReady=true;
  function frame(now) {
    const dt=Math.min(.18,(now-lastFrame)/1000); lastFrame=now;
    if (playing && !document.hidden) {
      seek(nextGuestMinute(minute,dt,trip),dt);
      if (minute>=trip.evening) pauseOrPlay(false);
    } else world.update(snap,0);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

open().catch(error=>{
  byId('day-loading').textContent='The travel-day replay could not open. Reload to try again.';
  console.error(error);
});
