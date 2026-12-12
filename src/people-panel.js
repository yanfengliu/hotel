const byId=id=>document.getElementById(id);
const row=(label,value)=>{
  const div=document.createElement('div');div.className='store-row';
  const name=document.createElement('span'),amount=document.createElement('strong');
  name.textContent=label;amount.textContent=value;div.append(name,amount);return div;
};
const pressures = {hunger:'Hunger',thirst:'Thirst',fatigue:'Fatigue',hygiene:'Freshen up',social:'Company'};

function showNeeds(needs) {
  const container=byId('person-needs');
  for(const [key,title] of Object.entries(pressures)){
    let label=container.querySelector('[data-need="'+key+'"]');
    if(!Number.isFinite(needs?.[key])){label?.remove();continue;}
    if(!label){
      label=document.createElement('label');
      label.dataset.need=key;
      const meter=document.createElement('meter');
      Object.assign(meter,{min:0,max:100,low:55,high:80,optimum:0});
      meter.setAttribute('aria-label',title);
      label.append(title,meter,document.createElement('span'));
      container.append(label);
    }
    const meter=label.firstElementChild;
    if(meter.value!==needs[key] || !meter.hasAttribute('value')){
      meter.value=needs[key];
      label.lastElementChild.textContent=needs[key];
    }
  }
}

export function createPeoplePanel(pick,time,life,away) {
  const selector=byId('person-selector');
  selector.onchange=()=>{
    pick(selector.value?{type:'agent',id:selector.value}:null);
    byId('day-log').scrollTop=0;
    if(selector.value)byId('person-record').scrollIntoView({block:'nearest'});
  };
  let lastPeople='',lastStock='',lastHistory='';
  function record(id,person,room){
    byId('person-record').hidden=!id;
    if(!id)return;
    const a=person??room;
    const summary=[
      a.phase && a.phase+' · '+a.location, room && 'Room '+room.id,
      Number.isFinite(a.shiftStart) && 'Shift '+time(a.shiftStart)+'–'+time(a.shiftEnd),
      a.nextBreak && 'Next '+a.nextBreak.kind+' '+time(a.nextBreak.minute),
    ].filter(Boolean).join(' · ');
    const info=byId('staff-detail');
    if(info.textContent!==summary)info.textContent=summary;
    const goal=byId('person-intent'), intent=a.needs?.intent || a.activity;
    if(goal.textContent!==intent)goal.textContent=intent;
    showNeeds(a.needs);
    if(!byId('person-history').open)return;
    const entries=life(a.localId??id,Infinity);
    const key=[id,entries[0]?.minute,entries[0]?.activity,entries.length].join('|');
    if(key===lastHistory)return;
    lastHistory=key;
    const log=byId('day-log');
    const previous=log.scrollTop, height=log.scrollHeight;
    log.replaceChildren(...entries.map(({minute,activity})=>{
      const line=document.createElement('li'), when=document.createElement('time');
      when.textContent='D'+(1+Math.floor(minute/1440))+' · '+time(minute);
      line.append(when,activity);return line;
    }));
    if(previous>0)log.scrollTop=previous+log.scrollHeight-height;
  }
  return function render(data,picked) {
    if(byId('people').open){
      const ids=new Map();
      const people=new Map();
      const departed=data.departed.slice();
      if(picked?.id?.startsWith('motorist-')){
        const motorist=away(picked.id);
        if(motorist)departed.push(motorist);
      }
      for(const a of [...data.staff,...data.drivers,...data.agents,...data.locals,...departed]){
        if(a.localId)continue;
        if(!ids.has(a.id)){ids.set(a.id,a.name+' · '+(departed.includes(a)?'Departed':a.role));people.set(a.id,a);}
      }
      for(const room of data.rooms)if(room.guestId&&!ids.has(room.guestId))ids.set(room.guestId,room.guest+' · Guest');
      const key=[...ids].flat().join('|');
      if(key!==lastPeople){
        selector.replaceChildren(new Option('Choose a person',''),...[...ids].map(([id,label])=>new Option(label,id)));
        lastPeople=key;
      }
      const id=picked?.type==='agent'&&ids.has(picked.id)?picked.id:'';
      if(selector.value!==id)selector.value=id;
      record(id,people.get(id),data.rooms.find(r=>r.guestId===id));
    }
    if(byId('pantry').open){
      const {stores,receiving,batches}=data.kitchen;
      const key=JSON.stringify([stores,receiving,batches,data.stock.deliveryStatus,data.finance.expiringToday]);
      if(key!==lastStock){
        const rows=[row('Expiring within 24 hours',data.finance.expiringToday+' portions')];
        for(const store of stores){
          const title=document.createElement('h4');title.textContent=store.name;rows.push(title);
          for(const item of store.items)rows.push(row(item.name,item.units));
          if(!store.items.length)rows.push(row('Available units',0));
        }
        for(const lot of receiving)rows.push(row(lot.id,lot.location));
        for(const batch of batches)rows.push(row(batch.raw==='rice'?'Rice pot':'Roast joint',batch.stage));
        rows.push(row('Delivery',data.stock.deliveryStatus));byId('pantry-stores').replaceChildren(...rows);lastStock=key;
      }
    }
  };
}
