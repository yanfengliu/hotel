import { hasModel, makeModel } from './assets.js';
import { dishes } from './dining-menu.js';

const crate='detachable-supply-crate', linen='folded-linen-bundle';
export function carriedLoad(a,order) {
  if(a.state==='stockShelves')return {id:crate,width:.46};
  if(a.pose!=='carry')return null;
  if(a.role==='Housekeeper'||['takeSpareLinen','stockSpareLinen'].includes(a.state))return {id:linen,width:.48};
  if(['storeCrates','setDownCrate','shelveCrate'].includes(a.state))return {id:crate,width:.46};
  if(a.state==='plateDish'||a.state==='finishDish'){
    const dish=dishes[order?.dish];
    if(dish)return {id:dish.food??dish.drink,width:dish.width??.105};
  }
  if(['prepareDish','fetchIngredient','loadBatch','finishBatch','storeBatch'].includes(a.state))
    return {id:crate,width:.29};
  return null;
}

// All instances use the loaded catalog templates. The two sealed cases stay at
// receiving until the chef lifts them; reserved food no longer appears on the pass.
export function kitchenDisplay(scene) {
  const slots=new Map();
  function place(key,id,width,x,y,z){
    if(!hasModel(id))return;
    let slot=slots.get(key);
    if(slot && slot.name!==id){slot.removeFromParent();slots.delete(key);slot=null;}
    if(!slot){slot=makeModel(id,{width});slots.set(key,slot);scene.add(slot);}
    slot.visible=true;slot.position.set(x,y,z);
  }
  return snapshot=>{
    for(const slot of slots.values())slot.visible=false;
    const kitchen=snapshot.kitchen;
    if(!kitchen)return;
    for(const lot of kitchen.receiving){
      if(lot.location==='assigned'||lot.location==='receiving'){
        const cold=lot.store==='cold';
        place('receiving-'+lot.store,crate,.35,cold?-15.08:-14.65,.888,.20);
      }
    }
    const dry=kitchen.stores.find(s=>s.id==='dry');
    if(dry?.items.length)place('dry-bottom',crate,.31,-13.97,.228,.16);
    if(dry?.portions>3)place('dry-middle',crate,.29,-13.72,.522,.16);
    const orders=snapshot.service.orders;
    const chef=snapshot.agents.find(a=>a.role==='Chef'&&a.state==='portionDish');
    const prep=dishes[orders.find(o=>o.id===chef?.ticket)?.dish];
    if(prep?.food)place('prep',prep.food,prep.width,-12.76,.888,.10);
    const dressing=snapshot.agents.find(a=>a.role==='Chef'&&a.state==='dressPlate');
    const plates=orders.filter(o=>['Ready at pass','Collecting'].includes(o.status) || o.id===dressing?.ticket);
    for(const order of plates){
      const i=order.passPlace??0;
      const dish=dishes[order.dish];
      if(dish?.food)place('pass-'+i,dish.food,dish.width,-12.23+i*.37,.888,.12);
    }
  };
}
