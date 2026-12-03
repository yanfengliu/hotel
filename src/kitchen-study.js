import { createSimulation, DEFAULT_SEED } from './sim.js';
import { createWorld } from './world.js';
import { clock } from './lounge-replay.js';
import { kitchenRecording, kitchenMoment, nextKitchenMinute } from './kitchen-recording.js';

const el=id=>document.getElementById(id);

async function open() {
  const film=kitchenRecording();
  const world=await createWorld(el('kitchen-world'),{onSelect:()=>{selected=undefined;draw();}});
  world.setLabels(false);
  const slider=el('kitchen-scrub'),play=el('kitchen-play');
  const buttons=Array.from(document.querySelectorAll('[data-chapter]'));
  const store=film.store==='cold'?'cold store':'dry pantry';
  let sim,snap,minute,subject,selected,view='',playing=false;
  slider.min=String(film.start);slider.max=String(film.end);
  el('kitchen-end').textContent=clock(film.end);

  function setPlaying(value) {
    playing=value;
    play.textContent=value?'Pause':'Play';
    play.setAttribute('aria-pressed',String(value));
  }

  function draw(dt=0) {
    const event=kitchenMoment(film,minute);
    const handler=snap.agents.find(a=>a.name===event.actor && a.role===event.role);
    const diner=snap.agents.find(a=>a.id===film.guestId);
    subject=handler;
    let title=handler?.activity??event.activity;
    let detail=event.actor+' · '+(event.order ? film.dishName : film.supplier);
    switch(event.stage) {
      case 'checking': title='Checking the delivery'; break;
      case 'received':
        title='Case on the receiving bench';subject=null;break;
      case 'stored':
        title='On the shelf in the '+store;detail='Stored by '+event.actor+' · '+film.supplier;
        subject=null;break;
      case 'picked':
        title='Picking ingredients for '+film.guest;
        detail=event.actor+' · '+event.ingredients.map(i=>i.name).join(', ');break;
      case 'plated':
        title='Ready at the pass';detail=film.dishName+' · '+film.guest;subject=null;break;
      case 'collected':
        title='Taking the plate to '+film.guest;break;
      case 'served':
        title='Served to '+film.guest;detail=film.dishName+' · '+event.actor;subject=diner;break;
    }
    const tableView=film.seat.replace('Opposite','');
    const nextView=event.stage==='served' ? tableView : event.stage==='checking' ? 'dock' :
      event.stage==='carrying' ? 'service' : event.stage==='collected' && subject?.z>0 ? 'restaurant' : 'pantry';
    if(view!==nextView) { world.setView(nextView);view=nextView; }
    if(selected!==(subject?.id??null)) {
      selected=subject?.id??null;
      world.setSelection(subject?{type:'agent',id:subject.id}:null);
    }
    world.update(snap,dt);
    el('kitchen-activity').textContent=title;el('kitchen-detail').textContent=detail;
    el('kitchen-clock').textContent=clock(minute);
    slider.value=String(minute);slider.setAttribute('aria-valuetext',clock(minute));
    for(const b of buttons) {
      if(b.dataset.chapter===event.chapter)b.setAttribute('aria-current','step');
      else b.removeAttribute('aria-current');
    }
  }

  function seek(time,dt=0) {
    if(!sim || time<minute)sim=createSimulation(DEFAULT_SEED,{startMinute:time});
    else sim.advance(time-minute);
    minute=time;snap=sim.snapshot();draw(dt);
  }
  for(const button of buttons) {
    const event=button.dataset.chapter==='pass' ? film.moments.find(e=>e.stage==='collected') :
      film.moments.find(e=>e.chapter===button.dataset.chapter);
    button.disabled=!event;
    if(event) {
      button.title=clock(event.minute)+' · '+event.activity;
      button.onclick=()=>{setPlaying(false);view='';seek(event.minute);};
    }
  }
  slider.oninput=()=>{setPlaying(false);seek(Number(slider.value));};
  play.onclick=()=>{
    if(!playing && minute>=film.end)seek(film.start);
    setPlaying(!playing);
  };
  seek(film.start);
  document.querySelector('.replay-transport').hidden=false;
  el('kitchen-loading').hidden=true;
  window.__kitchenReady=true;
  let previous=performance.now();
  function frame(now) {
    const seconds=Math.min(.18,(now-previous)/1000);previous=now;
    if(playing && !document.hidden) {
      seek(nextKitchenMinute(film,minute,seconds,subject?.moving),seconds);
      if(minute>=film.end)setPlaying(false);
    } else world.update(snap,0);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

open().catch(error=>{
  el('kitchen-loading').textContent='The delivery replay could not open. Reload to try again.';
  console.error(error);
});
