const byId=id=>document.getElementById(id);
const row=(label,value)=>{
  const div=document.createElement('div');div.className='store-row';
  const name=document.createElement('span'),amount=document.createElement('strong');
  name.textContent=label;amount.textContent=value;div.append(name,amount);return div;
};
export function createPeoplePanel(pick,time) {
  const selector=byId('person-selector');
  selector.onchange=()=>pick(selector.value?{type:'agent',id:selector.value}:null);
  let lastPeople='',lastStock='';
  return function render(data) {
    if(byId('people').open){
      const ids=new Map();
      for(const a of [...data.staff,...data.vehicles.map(v=>v.driver),...data.agents]){
        if(!ids.has(a.id))ids.set(a.id,a.name+' · '+a.role);
      }
      for(const room of data.rooms)if(room.guestId&&!ids.has(room.guestId))ids.set(room.guestId,room.guest+' · Guest');
      const key=[...ids].flat().join('|');
      if(key!==lastPeople){
        const selected=selector.value;
        selector.replaceChildren(new Option('Choose a person',''),...[...ids].map(([id,label])=>new Option(label,id)));
        if(ids.has(selected))selector.value=selected;
        lastPeople=key;
      }
      const a=data.staff.find(person=>person.id===selector.value);
      const info=byId('staff-detail');
      const summary=a?[a.phase+' · '+a.location,'Shift '+time(a.shiftStart)+'–'+time(a.shiftEnd),a.nextBreak && 'Next '+a.nextBreak.kind+' '+time(a.nextBreak.minute)].filter(Boolean).join(' · '):'';
      if(info.textContent!==summary)info.textContent=summary;
    }
    if(byId('pantry').open){
      const {stores,receiving,batches}=data.kitchen;
      const key=JSON.stringify([stores,receiving,batches,data.stock.deliveryStatus]);
      if(key!==lastStock){
        const rows=[];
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
