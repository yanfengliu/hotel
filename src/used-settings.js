import { Group } from 'three';
import { hasModel } from './assets.js';
import { actorElevation } from './actor-floor.js';
import { characterVariation } from './character-motion.js';
import { dishes } from './dining-menu.js';
import { placeOnTable, drinkWidth } from './dining-setting.js';
import { stations } from './layout.js';

const emptyVessels=new WeakMap();
function drain(glass) {
  // The baked drink and vessel share a mesh. Keep ceramic, crystal and rims,
  // removing just the modeled coffee, cream, juice or wine on this clone.
  glass.traverse(mesh=>{
    if(!mesh.isMesh || mesh.material.name==='Glazing')return;
    const full=mesh.geometry;
    let shell=emptyVessels.get(full);
    if(!shell) {
      const {color}=full.attributes,index=full.index,triangles=[];
      for(let i=0;i<index.count;i+=3) {
        const a=index.getX(i),r=color.getX(a),g=color.getY(a);
        const vessel=glass.name==='breakfast-cup' ? r>.7 : r<g*1.3;
        if(vessel)triangles.push(a,index.getX(i+1),index.getX(i+2));
      }
      shell=full.clone();shell.setIndex(triangles);emptyVessels.set(full,shell);
    }
    mesh.geometry=shell;
  });
}

export function usedVessels(dish,make) {
  const plate=dish.plate?make('side-plate',{width:.284}):dish.food?make(dish.food,{width:dish.width}):null;
  plate?.getObjectByName('ClocheDome')?.removeFromParent();
  plate?.getObjectByName('EdiblePortion')?.removeFromParent();
  const glass=make(dish.drink,{width:drinkWidth(dish.drink)});
  drain(glass);
  const fork=dish.bite?make('table-fork',{width:.024,height:.18,depth:.014}):null;
  if(fork)fork.rotation.x=Math.PI/2;
  return {plate,glass,fork};
}

function atSeat(setting,make) {
  const {seat,kind,guestId}=setting,dish=dishes[setting.dish];
  const place=stations[seat],center=place.sitAt??place;
  const group=new Group();
  group.name='Used setting at '+seat;
  group.position.set(center.x,actorElevation({pose:'sit',y:center.y}),center.z);
  group.rotation.y=place.facing;
  const variation=characterVariation(guestId);
  const {top,foodX,drinkX,drinkZ}=placeOnTable({meal:{kind}},variation,!!dish.food);
  const {plate,glass,fork}=usedVessels(dish,make);
  if(plate) {
    plate.position.set(foodX,top.y,top.z);
    plate.rotation.y=dish.plate?0:(variation-.5)*1.4;group.add(plate);
  }
  glass.position.set(drinkX,top.y,drinkZ);glass.rotation.y=-.65;group.add(glass);
  if(fork) {fork.position.set(foodX+.145,top.y+.008,top.z-.066);group.add(fork);}
  return group;
}

// A finished ticket owns the setting until its actual clearing job completes.
// Rebuild from the snapshot when a study seeks backward or jumps between shifts.
export function usedSettingDisplay(scene,make) {
  const placed=new Map();
  return (settings=[])=>{
    const present=new Set();
    for(const setting of settings) {
      present.add(setting.id);
      if(placed.has(setting.id))continue;
      const dish=dishes[setting.dish];
      if(!dish || !hasModel(dish.drink) || (dish.plate && !hasModel('side-plate')) || (!dish.plate && dish.food && !hasModel(dish.food)) || (dish.bite && !hasModel('table-fork'))) continue;
      const group=atSeat(setting,make);placed.set(setting.id,group);scene.add(group);
    }
    for(const [id,group] of placed)if(!present.has(id)) {
      group.removeFromParent();placed.delete(id);
    }
  };
}
