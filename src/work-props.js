import { hasModel, makeModel } from './assets.js';
import { dishes } from './dining-menu.js';

const smooth = (t, a, b) => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return u * u * u * (u * (u * 6 - 15) + 10);
};

// Shared carried-load offset used by both the 3D payload mesh and the character's
// two-handed set-down IK so hands stay locked onto the case as it lands on the bench.
export function carriedLoadOffset(a, bobY = 0) {
  const p = Number.isFinite(a?.actionProgress) ? a.actionProgress : 0;
  if (a?.state === 'setDownCrate') {
    const place = smooth(p, 0, 0.68);
    const release = smooth(p, 0.68, 1);
    return {
      y: 0.84 + (0.888 - 0.84) * place + Math.sin(place * Math.PI) * 0.045,
      z: 0.30 + (0.46 - 0.30) * place,
      place,
      release,
    };
  }
  if (a?.state === 'stockSpareLinen') {
    const place = smooth(p, 0, 0.68);
    const release = smooth(p, 0.68, 1);
    return {
      y: 0.84 + (0.64 - 0.84) * place + Math.sin(place * Math.PI) * 0.03,
      z: 0.30 + (0.48 - 0.30) * place,
      place,
      release,
    };
  }
  if (a?.state === 'stockShelves') {
    const place = smooth(p, 0, 0.72);
    const release = smooth(p, 0.72, 1);
    return {
      y: 0.84 + (0.88 - 0.84) * place,
      z: 0.30 + (0.44 - 0.30) * place,
      place,
      release,
    };
  }
  return { y: 0.84 + bobY, z: 0.30, place: 0, release: 0 };
}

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
    const chef=snapshot.agents.find(a=>a.role==='Chef'&&(a.state==='portionDish'||a.state==='portionBatch'));
    const prep=chef?.state==='portionDish'
      ? dishes[orders.find(o=>o.id===chef.ticket)?.dish]
      : chef?.state==='portionBatch' && /roast|joint/i.test(chef.activity||'')
        ? dishes.roast
        : null;
    if(prep?.food){
      place('prep',prep.food,prep.width,-12.76,.888,.10);
      const dome=slots.get('prep')?.getObjectByName('ClocheDome');
      if(dome)dome.visible=false;
    }
    const dressing=snapshot.agents.find(a=>a.role==='Chef'&&a.state==='dressPlate');
    const plates=orders.filter(o=>['Ready at pass','Collecting'].includes(o.status) || o.id===dressing?.ticket);
    for(const order of plates){
      const i=order.passPlace??0;
      const dish=dishes[order.dish];
      if(dish?.food)place('pass-'+i,dish.food,dish.width,-12.23+i*.37,.888,.12);
    }
  };
}
