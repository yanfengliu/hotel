import { dishes, chooseDish } from './dining-menu.js';

// A unit is one dollar of ingredient cost. Each ticket uses four units. Cases
// carry actual ingredients; a pantry total alone cannot authorize a ticket.
const ingredients = {
  pastry:['Butter croissants','dry'], shells:['Baked tart shells','dry'], muffins:['Chocolate muffins','dry'],
  coffee:['Coffee beans','dry'], tea:['Tea leaves','dry'], bread:['Sandwich bread','dry'], rice:['Sushi rice','dry'],
  soda:['Soda water','dry'], berries:['Fresh berries','cold'], juice:['Pressed citrus juice','cold'],
  deli:['Sliced deli meat','cold'], greens:['Market greens','cold'], fish:['Portioned sushi fish','cold'],
  seasonedRice:['Seasoned rice','cold'],roastBeef:['Cooked roast joint','cold'],
  beef:['Roasting beef','cold'], wine:['House white wine','cold'],
};
export const recipes = {
  croissant:{pastry:3,coffee:1}, tart:{shells:2,berries:1,juice:1}, muffin:{muffins:3,tea:1},
  sandwich:{bread:1,deli:1,greens:1,juice:1}, greens:{greens:3,tea:1},
  nigiri:{seasonedRice:2,fish:2}, roast:{roastBeef:2,greens:1,wine:1}, fizz:{juice:2,soda:2}, wine:{wine:4},
};
export const storeDetails = {
  cold:{name:'Cold store',station:'coldStore'}, dry:{name:'Dry pantry',station:'dryStore'},
};
const openingMix = {croissant:3,tart:4,muffin:4,sandwich:2,greens:1,nigiri:1,roast:1,fizz:1,wine:2};
const parMix = {croissant:5,tart:5,muffin:5,sandwich:5,greens:5,nigiri:5,roast:5,fizz:3,wine:3};
function quantities(mix) {
  const counts={};
  for (const [dish,servings] of Object.entries(mix)) {
    for (const [item,units] of Object.entries(recipes[dish])) counts[item]=(counts[item]??0)+units*servings;
  }
  return counts;
}
const rawItem={seasonedRice:'rice',roastBeef:'beef'};
const par=Object.fromEntries(Object.entries(quantities(parMix)).map(([item,n])=>[rawItem[item]??item,n]));
// Allow time to seat companions, take the order, cook and serve it before use-by.
const serviceWindow = 60;
const expiry = (store, receivedAt) => receivedAt + (store === 'cold' ? 2880 : 14 * 1440);
function crates(shipment, quantities, location, receivedAt = null) {
  return Object.keys(storeDetails).map(store=>({
    id:shipment+'-'+store, shipment, store, location, receivedAt,
    expiresAt: receivedAt == null ? null : expiry(store, receivedAt),
    items:Object.fromEntries(Object.entries(quantities).filter(([id,count])=>ingredients[id][1]===store && count>0)),
  })).filter(lot=>Object.keys(lot.items).length);
}
export function createKitchen() {
  const lots=crates('opening',quantities(openingMix),'stored',390);
  return {lots,nextExpiry:Math.min(...lots.map(l=>l.expiresAt)),purchases:0,sequence:0,batchId:0,batches:{},trace:[]};
}
// Unpicked ingredients remain on the shelf, already committed to a ticket.
function heldUnits(s) {
  const held=new Map();
  for(const o of s.orders)for(const r of o.reservation??[]) {
    if (!r.picked) {const key=r.lot+':'+r.item;held.set(key,(held.get(key)??0)+r.units);}
  }
  return held;
}
export function planShipment(s,eta=s.now) {
  const counts={};
  const held=heldUnits(s);
  for(const lot of s.kitchen.lots){
    if(lot.expiresAt!=null && lot.expiresAt<=eta+serviceWindow)continue;
    for(const [item,n] of Object.entries(lot.items)){
      const available=n-(held.get(lot.id+':'+item)??0);
      const raw=rawItem[item]??item;
      counts[raw]=(counts[raw]??0)+available;
    }
  }
  for(const [item,batch] of Object.entries(s.kitchen.batches))counts[item]=(counts[item]??0)+batch.units;
  const units={};
  const items=Object.keys(par);
  for(let i=0;i<96;i++) {
    const needed=items.reduce((a,b)=>(counts[a]??0)/par[a]<=(counts[b]??0)/par[b]?a:b);
    units[needed]=(units[needed]??0)+1;counts[needed]=(counts[needed]??0)+1;
  }
  const id='delivery-'+(++s.kitchen.sequence);
  return {id,supplier:'Valley Food Wholesale',crates:crates(id,units,'van')};
}
const total=items=>Object.values(items).reduce((sum,n)=>sum+n,0);
export function recordKitchen(s,a,stage,activity,{lot=null,order=null,ingredient=null,units=null}={}) {
  s.kitchen.trace.unshift({minute:s.now,actor:a.name,role:a.role,stage,activity,station:a.station,
    ...(ingredient ? {ingredient} : {}),...(units!=null ? {units} : {}),shipment:lot?.shipment??null,lot:lot?.id??null,order:order?.id??null,dish:order?.dish??null,guest:order?.guest??null});
  if(s.kitchen.trace.length>160)s.kitchen.trace.pop();
}
export function receiveCrate(s,worker,manifestCase) {
  if(worker.station!=='receiving' || manifestCase.location!=='carried')throw new Error('A carried case must reach receiving before acceptance');
  const units=total(manifestCase.items);
  manifestCase.location='received';
  const lot={...manifestCase,location:'receiving',receivedAt:s.now,expiresAt:expiry(manifestCase.store,s.now),items:{...manifestCase.items}};
  s.kitchen.lots.push(lot);
  s.kitchen.purchases+=units;
  s.supply.receivedFood+=units/4;
  s.stock.food+=units/4;
  s.finance.supplierPayable+=units;
  recordKitchen(s,worker,'received','Accepted '+lot.store+' case from '+s.supply.supplier,{lot,units});
}
function allocate(s,recipe,held) {
  const allocation=[];
  for(const [item,units] of Object.entries(recipe)) {
    let remaining=units;
    for(const lot of s.kitchen.lots) {
      if(lot.location!=='stored' || (lot.expiresAt!=null && lot.expiresAt<=s.now+serviceWindow))continue;
      const available=(lot.items[item]??0)-(held.get(lot.id+':'+item)??0);
      const take=Math.min(remaining,available);
      if(take>0){allocation.push({item,units:take,lot:lot.id,store:lot.store,picked:false});remaining-=take;}
      if(!remaining)break;
    }
    if(remaining)return null;
  }
  return allocation;
}
export function reservation(s,kind,guest,day) {
  const held=heldUnits(s);
  const tried=new Set();
  for(let dish=chooseDish(kind,guest,day); !tried.has(dish); dish=chooseDish(kind,guest+tried.size,day)){
    tried.add(dish);
    const allocation=allocate(s,recipes[dish],held);
    if(allocation)return {dish,reservation:allocation};
  }
  return null;
}
// An unusual delay can outlast a ticket's use-by buffer. Re-source the missing
// ingredients from fresh stock without taking another ticket's allocation.
export function replaceExpiredParts(s,order) {
  const missing={},valid=[];
  for(const part of order.reservation) {
    if(part.picked || s.kitchen.lots.some(l=>l.id===part.lot))valid.push(part);
    else missing[part.item]=(missing[part.item]??0)+part.units;
  }
  if(valid.length===order.reservation.length)return true;
  const held=heldUnits(s);
  const replacements=allocate(s,missing,held);
  if(!replacements){
    // A queued batch can cover the gap without another purchase. It still
    // has to be cooked, portioned and shelved before anyone can pick it.
    for(const [item,units] of Object.entries(missing)){
      const raw=rawItem[item];
      let needed=units-(s.kitchen.batches[raw]?.units??0);
      for(const lot of s.kitchen.lots){
        if(lot.location!=='stored')continue;
        if(lot.expiresAt==null || lot.expiresAt>s.now+serviceWindow)
          needed-=(lot.items[item]??0)-(held.get(lot.id+':'+item)??0);
        if(raw && lot.expiresAt>s.now+5)needed-=lot.items[raw]??0;
      }
      if(needed>0)s.kitchen.shortage=true;
    }
    return false;
  }
  order.reservation=valid.concat(replacements);
  return true;
}
export function pickIngredients(s,worker,order,store) {
  if(worker.station!==storeDetails[store].station)throw new Error('Ingredients must be collected at their store');
  const portions=order.reservation.filter(r=>r.store===store && !r.picked);
  for(const part of portions) {
    const lot=s.kitchen.lots.find(l=>l.id===part.lot);
    if(lot?.location!=='stored' || (lot.items[part.item]??0)<part.units || (lot.expiresAt!=null && lot.expiresAt<=s.now))throw new Error('Reserved ingredients missing');
    lot.items[part.item]-=part.units;part.picked=true;
    recordKitchen(s,worker,'picked','Collected '+ingredients[part.item][0].toLowerCase()+' for '+dishes[order.dish].name,{lot,order,ingredient:ingredients[part.item][0],units:part.units});
  }
  s.kitchen.lots=s.kitchen.lots.filter(lot=>total(lot.items)>0);
}
export function kitchenSnapshot(s) {
  const held=heldUnits(s);
  const brief=lot=>({id:lot.id,shipment:lot.shipment,store:lot.store,location:lot.location,units:total(lot.items),
    receivedAt:lot.receivedAt,expiresAt:lot.expiresAt,
    items:Object.entries(lot.items).filter(([,units])=>units>0).map(([item,units])=>({name:ingredients[item][0],units,reserved:held.get(lot.id+':'+item)??0}))});
  const stores=Object.entries(storeDetails).map(([id,info])=>{
    const lots=s.kitchen.lots.filter(l=>l.store===id && l.location==='stored');
    const items=Object.entries(ingredients).filter(([,v])=>v[1]===id).map(([key,[name]])=>({
      name,units:lots.reduce((n,l)=>n+(l.items[key]??0),0),
    })).filter(i=>i.units);
    return {id,...info,portions:items.reduce((n,i)=>n+i.units,0)/4,items};
  });
  const inPrep=s.orders.filter(o=>!o.consumed).reduce((units,o)=>units+o.reservation.reduce((sum,r)=>sum+(r.picked?r.units:0),0),0);
  return {stores,lots:s.kitchen.lots.filter(l=>l.location==='stored').map(brief),inPrep,batches:Object.values(s.kitchen.batches).map(b=>({...b})),receiving:s.kitchen.lots.filter(l=>l.location!=='stored').map(brief),
    shipment:s.supply?{id:s.supply.id,supplier:s.supply.supplier,stage:s.supply.stage,linen:s.supply.linen,linenLocation:s.supply.linenLocation,crates:s.supply.crates.map(brief)}:null,
    trace:s.kitchen.trace.map(e=>({...e}))};
}
