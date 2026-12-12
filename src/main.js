import './game.css';
import { createPeoplePanel } from './people-panel.js';
import { suiteDesigns } from './suite-design.js';
import { bindFullscreen } from './display-mode.js';
import { createSimulation } from './sim.js';
import { createWorld } from './world.js';

const byId = id => document.getElementById(id);
const money = n => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n);
const time = minutes => {
  const m = Math.floor(minutes + 1e-7) % 1440;
  return String(Math.floor(m/60)).padStart(2,'0') + ':' + String(m%60).padStart(2,'0');
};
const day = minutes => 'Day ' + String(Math.floor(minutes/1440)+1).padStart(2,'0');
const upper = word => word[0].toUpperCase()+word.slice(1);
const el = (tag, value, css) => {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (css) node.className = css;
  return node;
};
const set = (id, value) => {
  const node = byId(id);
  if (node.textContent !== String(value)) node.textContent = value;
};
const lists = new Map();
function replace(id, key, build) {
  if (lists.get(id) === key) return;
  lists.set(id,key);
  byId(id).replaceChildren(...build());
}
// Keep a visit to a behavior study from discarding the shift and its management decisions.
const visitKey='juniper-house.study-return.v1';
let visit=null;
try {
  visit=JSON.parse(sessionStorage.getItem(visitKey));
  sessionStorage.removeItem(visitKey);
} catch { /* Storage can be disabled in a private browser. */ }
let sim=createSimulation(), decisions=[];
if(visit){
  try {
    let t=sim.snapshot().minute;
    const commands={setRate:sim.setRate,prioritizeRoom:sim.prioritizeRoom,orderSupplies:sim.orderSupplies,requestRoomService:sim.requestRoomService};
    for(const step of visit.decisions){
      sim.advance(step.minute-t);commands[step.name](step.value);t=step.minute;
    }
    sim.advance(visit.minute-t);decisions=visit.decisions;
  } catch { visit=null;sim=createSimulation(); }
}
let data = sim.snapshot(), world, picked = null, panel = null, paused = false, labels = false, hudVisible = true;
const suiteOptions = byId('suite-views');
for (const room of data.rooms) {
  suiteOptions.append(new Option(room.id+' · '+suiteDesigns[room.id].name, 'room'+room.id));
}
const speedControl=byId('speed');
const speedShortcuts={'1':'1','2':'2','3':'4'};
const cashAmount = n => Math.abs(n-Math.round(n))<0.004 ? money(n) : n.toLocaleString('en-US',{style:'currency',currency:'USD'});
const whereabouts = {
  planned:'At hotel', outbound:'Heading out', away:'In town', returning:'Returning',
  complete:'Back at hotel', checkout:'At hotel', settling:'At hotel',
};
function tripLine(room) {
  const trip=room.routine;
  if (!trip) return '';
  switch (trip.phase) {
    case 'planned': return 'Leaves '+time(trip.departAt)+' · '+trip.destination;
    case 'outbound':
    case 'away': return trip.destination+' · due back '+time(trip.returnAt);
    case 'returning': return 'Returning from '+trip.destination;
    case 'complete': return 'Visited '+trip.destination;
    case 'checkout': return 'Check-out '+time(room.departure);
    default: return '';
  }
}
function roomButton(room, compact, btn=el('button')) {
  const suite=suiteDesigns[room.id].name, status=upper(room.status);
  const presence=whereabouts[room.routine?.phase];
  const route=compact?'':tripLine(room);
  const prioTag=room.priority?'Priority':'';
  const title=['Room '+room.id,suite,room.tier,'$'+room.rate,status,prioTag,room.guest,
    !compact && room.routine?.purpose,!compact && presence,route].filter(Boolean).join(' · ');
  if (btn.title===title) return btn;
  btn.dataset.room=room.id;
  btn.title=title;
  btn.setAttribute('aria-label',title);
  if (compact) { btn.textContent=room.id; btn.className=room.status; }
  else {
    const details=el('span',undefined,'room-details');
    details.append(el('span',suite,'room-name'));
    details.append(el('small',room.guest ? room.guest : (room.tier+' · $'+room.rate),'room-guest'));
    const marker=el('small',room.priority?'Priority':(presence??status),'room-status '+(room.priority?'priority':(room.routine?.phase??room.status)));
    btn.replaceChildren(el('strong',room.id,'room-key'),details,marker);
    if (route) btn.append(el('span',route,'room-itinerary'));
    else if (room.status==='dirty') {
      const actionLine=el('span',undefined,'room-itinerary room-priority-line');
      const link=el('span',room.priority?'Next for housekeeping (click to clear)':'Prioritize next for housekeeping','room-priority-action');
      link.dataset.prioritize=room.id;
      actionLine.append(link);
      btn.append(actionLine);
    }
  }
  return btn;
}
const renderPeople=createPeoplePanel(hit=>{
  pick(hit);world?.trackPerson(hit?.id??null);world?.update(data,0);
},time,sim.life,sim.away);
function selection() {
  const box=byId('picked');
  if (!picked) { box.hidden=true; return; }
  const roomPick=picked.type==='room';
  const room=data.rooms.find(r=>roomPick?r.id===picked.id:r.guestId===picked.id);
  const local=!roomPick && data.locals.find(a=>a.id===picked.id);
  const traveller=!roomPick && sim.away(picked.id);
  const person=!roomPick && (data.agents.find(a=>a.id===picked.id || a.localId===picked.id)??local??traveller);
  const staff=!roomPick && data.staff.find(a=>a.id===picked.id);
  const driver=!roomPick && data.drivers.find(a=>a.id===picked.id);
  if (!room && !person && !staff && !driver) { box.hidden=true; return; }
  const suite=room && 'Room '+room.id+' · '+suiteDesigns[room.id].name;
  const title=roomPick ? suite+' · '+upper(room.status) : (person?.name??staff?.name??driver?.name??room.guest)+' · '+(person?.role??staff?.role??driver?.role??'Guest');
  const stay=room?.routine;
  const guestLine=room?.guest && [roomPick?room.guest:suite,stay?.purpose && stay.purpose+' stay'].filter(Boolean).join(' · ');
  const activity=room?.activity??staff?.activity??person?.activity??driver?.activity;
  const route=stay && tripLine(room);
  const folio=room?.guest && 'Folio '+cashAmount(room.folio);
  const mindSource = person || staff;
  const mindLine = !roomPick && mindSource?.likes
    ? [mindSource.mood, 'Likes ' + mindSource.likes.slice(0, 2).join(', '), mindSource.dislikes?.[0] && 'Dislikes ' + mindSource.dislikes[0]].filter(Boolean).join(' · ')
    : null;
  const history=!roomPick ? sim.life(person?.localId??picked.id).filter(e=>e.activity!==activity).slice(0,2) : [];
  const intent=(person?.needs??room?.needs??staff?.needs??driver?.needs)?.intent;
  const trip=driver && data.vehicles.find(v=>v.driver.id===picked.id)?.driver;
  const driverLine=driver && (trip ? trip.origin+' → '+trip.destination : driver.phase+' · '+driver.location);
  const lines=[guestLine,staff && staff.phase+' · '+staff.location,driverLine,local && !local.onSite && local.phase+' · '+local.location,
    traveller && traveller.phase+' · '+traveller.location,
    person?.visitReason,activity, intent && intent!==activity && intent!==person?.visitReason && 'Goal · '+intent,
    mindLine,route!==activity && route,folio,...history.map(e=>time(e.minute)+' · '+e.activity)].filter(Boolean);
  replace('picked',JSON.stringify([title,...lines]),()=>[
    el('strong',title),...lines.map(line=>el('span',line,line===route?'picked-itinerary':undefined)),
  ]);
  box.hidden=false;
}
function render() {
  const {metrics:m,finance:f,service,stock} = data;
  set('clock',time(data.minute));
  set('day',day(data.minute));
  set('occupancy',Number(m.occupancy.toFixed(1))+'%');
  set('ready',m.available);set('ready-label',m.available===1?'room ready':'rooms ready');set('turnover',m.dirty+' dirty · '+m.cleaning+' being cleaned');
  set('covers',m.meals-m.drinks);set('drinks',m.drinks+' drinks served separately');set('cash',cashAmount(f.cash));set('orders-count',service.orders.length);
  set('free-tables',service.freeTables+' / '+service.tables);
  const now = data.minute%1440;
  const open=service.windows.filter(w=>now>=w.start && now<w.end);
  const period=open.map(w=>w.name).join(' + ');
  set('current-service',period ? period+(open.length===1 && period!=='Bar'?' service':'') : 'Between services');
  const next=service.windows.filter(w=>w.start>now).sort((a,b)=>a.start-b.start)[0] || service.windows[0];
  replace('service-period',open.map(w=>w.name).join()+next.name,()=>{
    const name=open.map(w=>w.name).join(' + ') || 'Between services';
    const hours=open.length===1 ? time(open[0].start)+'–'+time(open[0].end) : open.length ? 'Kitchen to '+time(open[0].end) : next.name+' '+time(next.start);
    return [el('strong',name),el('span',hours,'service-clock')];
  });
  const orders=service.orders.filter(o=>!['Eating','Complete'].includes(o.status)).slice(0,3);
  replace('orders',JSON.stringify(orders),()=> orders.map(o=>{
    const row=el('div',undefined,'order-detail');
    row.append(el('strong',o.dishName || o.kind),el('small',(o.room?'Rm '+o.room:o.guest)+' · '+o.status));
    return row;
  }));
  set('housekeeping-state',m.roomsCleaned+' turned over');set('stock-food',stock.food);set('stock-linen',stock.linen);
  set('supply-state',stock.onOrder?(stock.deliveryStatus+' · '+stock.onOrder+' portions'):'');
  const roomsKey=data.rooms.map(r=>r.status+r.guest).join();
  replace('room-strip',roomsKey,()=>data.rooms.map(r=>roomButton(r,true)));
  if (panel==='operations')renderPeople(data,picked);
  if (panel==='rooms') {
    const away=data.rooms.filter(r=>r.routine?.phase==='away').length;
    set('occupied-count',m.occupied+' of '+data.rooms.length+' rooms occupied · '+away+(away===1?' guest':' guests')+' in town');
    const list=byId('room-list');
    data.rooms.forEach((room,index)=>{
      const existing=list.children[index];
      const row=roomButton(room,false,existing);
      const selected=picked && (picked.type==='room' ? picked.id===room.id : picked.id===room.guestId);
      if (selected) row.setAttribute('aria-current','true'); else row.removeAttribute('aria-current');
      if (!existing) list.append(row);
    });
    set('arrivals',m.checkIns);set('departures',m.checkOuts);set('desk-wait',m.waiting+' waiting');
  }
  if (panel==='finance') {
    set('reputation',f.reputation.toFixed(1)+' ★');
    set('adr',money(f.adr));
    set('revpar',money(f.revpar));
    set('tier-rates','Classic '+money(f.tiers.classic)+' · Deluxe King '+money(f.tiers.deluxe)+' · Garden Suite '+money(f.tiers.suite));
    set('overdraft',f.overdraft ? 'Overdrawn by '+cashAmount(f.overdraft)+'. Interest accrues at '+f.overdraftRate+'% per year, charged at midnight.' : '');
    const accounts=[['Room revenue',f.roomRevenue],['Food & beverage',f.foodRevenue],['Total expenses',f.expenses],['Net profit',f.profit],['Open guest folios',f.receivables],['Supplier payable',f.supplierPayable]];
    replace('account-rows',JSON.stringify(accounts),()=> accounts.map(([label,amount])=>{
      const row=el('div',undefined,'account-row'); row.append(el('span',label),el('strong',cashAmount(amount))); return row;
    }));
    const b=f.breakdown;
    const funds=[
      ['Wages earned, unpaid',cashAmount(f.accruedWages)],
      ['Orders awaiting delivery',cashAmount(f.committedPurchases)],
      ['Available cash',cashAmount(f.freeCash)],
      ['Kitchen stock at cost',cashAmount(f.foodStockValue)],
      ['Food and drink purchases',cashAmount(f.foodPurchases)],
      ['Food and drink margin',f.foodRevenue ? f.foodMargin.toFixed(1)+'%' : '—'],
    ];
    replace('cash-breakdown',JSON.stringify(funds),()=>funds.map(([label,value])=>{
      const row=el('div',undefined,'store-row');row.append(el('span',label),el('strong',value));return row;
    }));
    const expRows=[
      ['Staff payroll (incl. accrued)',b.payroll+f.accruedWages],
      ['Food & beverage ingredients',b.ingredients],
      ['Utilities & overhead',b.utilities],
      ['Room amenities & toiletries',b.amenities],
      ['Laundry & spare linen',b.laundry+b.linen],
      ...(b.spoilage>0?[['Perishable spoilage',b.spoilage]]:[]),
      ...(b.interest>0?[['Overdraft interest',b.interest]]:[]),
    ];
    replace('expense-breakdown',JSON.stringify(expRows),()=> expRows.map(([label,amount])=>{
      const row=el('div',undefined,'store-row'); row.append(el('span',label),el('strong',cashAmount(amount))); return row;
    }));
    replace('ledger',String(data.ledger[0]?.id),()=>data.ledger.slice(0,6).map(e=>{
      const row=el('div',undefined,'posting');
      row.append(el('span',time(e.minute)+' · '+e.label),el('b',cashAmount(e.amount||e.cashChange)));return row;
    }));
  }
  const filter=byId('event-filter').value, events=data.events.filter(e=>!filter||e.type===filter).slice(0,8);
  replace('event-log',events.map(e=>e.id).join()+filter,()=>events.length ? events.map(e=>{
    const row=el('li');row.append(el('time','D'+(Math.floor(e.minute/1440)+1)+' · '+time(e.minute)),el('span',e.text));return row;
  }) : [el('li','No recent entries for this department.','empty-note')]);
  selection();
}
function advance(minutes){sim.advance(minutes);data=sim.snapshot();render();world?.update(data,0);}
function changeView(value){byId('view').value=value;world?.setView(value);world?.update(data,0);}
function chooseView(value){
  changeView(value);
  const roomId=value.slice(4);
  if(value.startsWith('room') && suiteDesigns[roomId])pick({type:'room',id:roomId});
}
function pick(hit){
  if(!paused)data=sim.snapshot();
  picked=hit;world?.setSelection(hudVisible ? hit : null);selection();
  if(panel==='operations')renderPeople(data,picked);
}
const commands = [...document.querySelectorAll('.command-dock [data-panel]')];
const toolDisclosures = [...document.querySelectorAll('.tool-disclosure')];
function closeTools(restoreFocus = false) {
  const disclosure = toolDisclosures.find(tool => tool.open);
  if (!disclosure) return false;
  disclosure.open = false;
  if (restoreFocus) disclosure.querySelector('summary').focus({preventScroll:true});
  return true;
}
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('.tool-disclosure')) closeTools();
});
document.addEventListener('focusin', event => {
  const expanded = toolDisclosures.find(tool => tool.open);
  if (expanded && !expanded.contains(event.target)) closeTools();
});
function showPanel(name) {
  closeTools();
  const previous=panel;
  const focusWasInDrawer=byId('drawer').contains(document.activeElement);
  panel=commands.some(tab=>tab.dataset.panel===name) ? name : null;
  for (const tab of commands) {
    const active=tab.dataset.panel===panel;
    tab.setAttribute('aria-expanded',String(active));
    byId(tab.dataset.panel+'-panel').hidden=!active;
  }
  byId('drawer').hidden=!panel;
  byId('drawer').scrollTop=0;
  if(panel && previous!==panel) {
    const heading=byId(panel+'-panel').querySelector('h2');
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
  } else if(!panel && previous && focusWasInDrawer) {
    commands.find(tab=>tab.dataset.panel===previous)?.focus({preventScroll:true});
  }
  set('feedback','');
  render();
}
function toggleHud() {
  closeTools();
  hudVisible=!hudVisible;
  byId('game-hud').hidden=!hudVisible;
  byId('show-hud').hidden=hudVisible;
  world?.setLabels(hudVisible && labels);
  world?.setSelection(hudVisible ? picked : null);
  (hudVisible?byId('view-tools').querySelector('summary'):byId('show-hud')).focus({preventScroll:true});
}
function togglePause() {
  paused=!paused;
  if(paused)data=sim.snapshot();
  set('live',paused?'Paused':'Running');byId('live').classList.toggle('paused',paused);
  const label=paused?'Resume simulation':'Pause simulation';byId('pause').setAttribute('aria-label',label);
  byId('pause').title=label+' (Space)';set('pause',paused?'▶':'Ⅱ');
}
function action(name,value) {
  const result=sim[name](value);
  if(result.ok) decisions.push({name,value,minute:data.minute});
  data=sim.snapshot();set('feedback',result.message);render();world?.update(data,0);
}
byId('pause').onclick=togglePause;
bindFullscreen(byId('fullscreen'));
byId('close-panel').onclick=()=>showPanel(null);
byId('hide-hud').onclick=toggleHud;
byId('show-hud').onclick=toggleHud;

window.addEventListener('keydown',e=>{
  if(e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if(e.key==='Escape') {
    if(e.repeat)return;
    if(closeTools(true)) { e.preventDefault(); return; }
    if(!hudVisible)toggleHud();
    else if(panel)showPanel(null);
    else if(picked)pick(null);
    return;
  }
  if(e.target.isContentEditable || e.target.closest?.('input,textarea,select')) return;
  if(e.code==='Space' || e.key===' ') {
    e.preventDefault();
    if(!e.repeat)togglePause();
    return;
  }
  if(e.repeat)return;
  const key=e.key.toLowerCase();
  if(Object.hasOwn(speedShortcuts,key)) { e.preventDefault();speedControl.value=speedShortcuts[key]; }
  else if(key==='f') { e.preventDefault();byId('fullscreen').click(); }
  else if(key==='h') { e.preventDefault();toggleHud(); }
  else if(hudVisible && (key==='4' || key==='5')) {
    e.preventDefault();
    const name=commands[Number(key)-1].dataset.panel;
    showPanel(panel===name ? null : name);
  }
});
byId('view').onchange=e=>chooseView(e.target.value);
byId('zoom-in').onclick=()=>world?.zoom(1.22);byId('zoom-out').onclick=()=>world?.zoom(1/1.22);
byId('reset-view').onclick=()=>changeView(byId('view').value);
byId('labels').onclick=()=>{labels=!labels;world?.setLabels(hudVisible && labels);byId('labels').setAttribute('aria-pressed',String(labels));};
commands.forEach(b=>b.onclick=()=>showPanel(panel===b.dataset.panel ? null : b.dataset.panel));
for(const id of ['room-list','room-strip']) byId(id).onclick=e=>{
  const p=e.target.closest('[data-prioritize]');
  if(p){e.stopPropagation();action('prioritizeRoom',p.dataset.prioritize);return;}
  const b=e.target.closest('[data-room]');if(!b)return;
  chooseView('room'+b.dataset.room);
};
byId('room-service').onclick=()=>action('requestRoomService');
byId('order-stock').onclick=()=>action('orderSupplies');
byId('rate-input').value=data.rate;
byId('rate-form').onsubmit=e=>{e.preventDefault();action('setRate',byId('rate-input').valueAsNumber);byId('rate-input').value=data.rate;};
byId('event-filter').onchange=render;byId('jump').onclick=()=>advance(15);
for (const id of ['people','pantry','person-history']) byId(id).addEventListener('toggle', render);
byId('person-history').addEventListener('toggle',event=>{
  if(event.target.open)event.target.scrollIntoView({block:'nearest'});
});
byId('jump-service').onchange=e=>{
  if (!e.target.value)return;
  const target=Number(e.target.value), now=data.minute%1440;
  advance(target > now ? target-now : 1440-now+target); e.target.value='';
};
if(visit) {
  if(visit.paused)togglePause();
  if([...speedControl.options].some(option=>option.value===String(visit.speed)))speedControl.value=String(visit.speed);
  byId('view').value=visit.view;labels=visit.labels;
  byId('labels').setAttribute('aria-pressed',String(labels));
  showPanel(visit.panel);
}
for(const link of document.querySelectorAll('#studies-panel a'))link.addEventListener('click',e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  try{sessionStorage.setItem(visitKey,JSON.stringify({minute:data.minute,decisions,paused,speed:Number(speedControl.value),view:byId('view').value,labels,panel}));}catch{}
});
window.addEventListener('pageshow',e=>{if(e.persisted){try{sessionStorage.removeItem(visitKey);}catch{}}});
render();
async function openHotel(){
  const loading=byId('loading');
  try {
    world=await createWorld(byId('world'),{
      onSelect:pick,
      initialSnapshot:data,
      onProgress:({loaded,total})=>{loading.textContent='Opening the hotel · '+loaded+' / '+total;},
    });
    world.setLabels(hudVisible && labels);chooseView(byId('view').value);loading.hidden=true;window.__hotelReady=true;
  } catch(error) {
    console.error(error);loading.textContent='The 3D floor could not open. Check WebGL and reload.';loading.classList.add('failed');
  }
  let last=performance.now(), painted=last;
  function frame(now){
    const dt=Math.max(0,Math.min((now-last)/1000,.25));last=now;
    if(!document.hidden) {
      let frameSnap=data;
      if(!paused){
        sim.advance(dt*Number(speedControl.value)/60);
        if(now-painted>=300){
          data=sim.snapshot();frameSnap=data;render();painted=now;
        } else {
          frameSnap=sim.snapshot({details:false,renderOnly:true});
        }
      }
      world?.update(frameSnap,paused?0:dt);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
openHotel();
