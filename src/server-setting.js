import { Box3, Group } from 'three';
import { dishes } from './dining-menu.js';
import { palmSurface, reach, sides } from './character-pose.js';

import { usedVessels } from './used-settings.js';

function buildSetting(order,used,make) {
  const group=new Group();
  group.name=used?'Used table setting':'Restaurant order';
  // The existing ceramic service plate has a level deck and a flat underside.
  const platter=make('side-plate',{width:.55,height:.025,depth:.40});
  platter.name='Serving platter';group.add(platter);
  const top=.025,foodX=-.073;
  let level=top;
  function stack(setting) {
    setting.position.set(foodX,level,0);group.add(setting);
    level=new Box3().setFromObject(setting).max.y;
  }
  // Large chargers and boards support the smaller plates on a shared return.
  const ordered=used?[...order].sort((a,b)=>(b.plate?.263:b.width)-(a.plate?.263:a.width)):order;
  const forks=[];
  for(const [i,dish] of ordered.entries()) {
    let glass;
    if(used) {
      const ware=usedVessels(dish,make);
      if(ware.plate) {
        if(dish.food==='nigiri-board')ware.plate.rotation.y=Math.PI/2;
        stack(ware.plate);
      }
      glass=ware.glass;
      if(ware.fork)forks.push(ware.fork);
    } else {
      if(dish.plate)stack(make('side-plate',{width:.263,height:.020,depth:.263}));
      if(dish.food) {
        const food=make(dish.food,{width:dish.food==='nigiri-board'?.202:dish.width});
        food.getObjectByName('ClocheDome')?.removeFromParent();
        if(dish.food==='nigiri-board')food.rotation.y=Math.PI/2;
        stack(food);
      }
      glass=make(dish.drink,{width:dish.drink==='breakfast-cup'?.122:dish.drink==='orange-juice'?.083:.072});
    }
    glass.position.set(.151,top,ordered.length===1?-.014:(i-.5)*.154);
    glass.rotation.y=-.62;group.add(glass);
  }
  for(const [i,fork] of forks.entries()) {
    fork.position.set(foodX-.035+i*.045,level+.007,-.085);group.add(fork);
  }
  return group;
}

export function updateServerSetting(actor,pose,person,make) {
  const trayBone=actor.bones.get('ServingTray')?.bone;
  if(!trayBone)return;
  const carry=pose==='carry' || pose==='walk-carry';
  const order=person.serviceOrder;
  const used=person.state==='returnStaff' && !!person.usedDishes?.length;
  const serving=person.state==='serve'||person.state==='handoff';
  const dishIds=used?person.usedDishes:serving && order && order.kind!=='Room service'?[order.dish]:null;
  const key=carry && dishIds?dishIds.join('/'):null;
  trayBone.scale.setScalar(carry && !key?1:0);
  if(!key) {
    actor.serving?.group.removeFromParent();actor.serving=null;return;
  }
  if(actor.serving?.key!==key || actor.serving.used!==used) {
    const specs=dishIds.map(id=>dishes[id]);
    if(make.has && (!make.has('side-plate') || specs.some(d=>
      !d || !make.has(d.drink) || (d.food && !make.has(d.food)) || (d.bite && !make.has('table-fork'))
    ))) return;
    actor.serving?.group.removeFromParent();
    actor.serving={key,used,group:buildSetting(specs,used,make)};
    actor.object.add(actor.serving.group);
  }
  const platter=actor.serving.group,offering=person.state==='handoff';
  platter.position.set(0,actor.height*(offering?.555:.61)+actor.pivot.position.y,offering?.435:.295);
  for(const side of sides) {
    const sign=side==='Left'?1:-1;
    const contact=palmSurface(actor,side,-1.23,0,-sign*.72,'y',1);
    reach(actor,side,sign*.16,platter.position.y,platter.position.z,-1.23,0,-sign*.72,contact);
  }
}
