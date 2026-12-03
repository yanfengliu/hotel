import { Box3, Group, MathUtils, Vector3 } from 'three';
import { dishes } from './dining-menu.js';
import { reach, rotate, palmSurface } from './character-pose.js';

const waterMaterials=new WeakMap();
function clearWater(glass) {
  // Keep the original glass shell and use its modeled juice volume as clear water.
  glass.traverse(mesh=>{
    if (!mesh.isMesh || mesh.material.name==='Glazing') return;
    const source=mesh.material;
    if (!waterMaterials.has(source)) {
      const m=source.clone();
      m.vertexColors=false; m.color.set('#b7d5d5'); m.transparent=true; m.opacity=.48;
      m.roughness=.2; m.depthWrite=false;
      waterMaterials.set(source,m);
    }
    mesh.material=waterMaterials.get(source);
  });
}

function makeBreak(item,make) {
  const group=new Group();
  group.name='Staff break';
  const water=item==='water';
  const dish=dishes[item==='salad'?'greens':item];
  const food=make(water?'orange-juice':dish.food,{width:water?.080:dish.width*.82});
  if(water) clearWater(food);
  group.add(food);
  const size=new Box3().setFromObject(food).getSize(new Vector3());
  const fork=item==='salad'?make('table-fork',{width:.024,height:.18,depth:.014}):null;
  const bite=dish?.bite?make(dish.bite,{width:item==='nigiri'?.042:.03}):null;
  if(fork) group.add(fork);
  if(bite) group.add(bite);
  return {group,food,size,fork,bite,item,mouth:new Vector3(),edge:new Vector3()};
}

export function updateStaffBreak(actor,pose,seconds,person,make) {
  const item=person.breakItem;
  if (!item || (pose!=='sit' && pose!=='idle')) {
    if(actor.packedLunch){actor.packedLunch.group.removeFromParent();actor.packedLunch=null;}
    return;
  }
  if(actor.packedLunch?.item!==item) {
    const water=item==='water';
    const dish=dishes[item==='salad'?'greens':item];
    if(make.has && (
      !make.has(water?'orange-juice':dish?.food) ||
      (item==='salad' && !make.has('table-fork')) ||
      (dish?.bite && !make.has(dish.bite))
    )) return;
    actor.packedLunch?.group.removeFromParent();
    actor.packedLunch=makeBreak(item,make);
    actor.object.add(actor.packedLunch.group);
  }
  const {food,size,fork,bite,mouth,edge}=actor.packedLunch;
  const t=MathUtils.euclideanModulo(seconds+actor.variation*7,8+actor.variation*3);
  const lift=MathUtils.smootherstep(t,1,2.4)*(1-MathUtils.smootherstep(t,3.4,4.8));
  const water=item==='water';
  const restY=pose==='sit'?.665:actor.height*.59;
  rotate(actor,'Spine',.08+.07*lift);
  rotate(actor,'Head',.10-.12*lift,.03*actor.variation);
  mouth.set(0,.043,.104);
  actor.bones.get('Head').bone.localToWorld(mouth);
  actor.object.worldToLocal(mouth);
  if(bite) {
    // Support lunch on one palm. Lift the greens with the fork, or pick up a piece of sushi.
    food.position.set(.07,restY,.282);
    const support=palmSurface(actor,'Left',-1.25,0,-.75,'y',1);
    reach(actor,'Left',.105,restY,.29,-1.25,0,-.75,support);
    edge.set(.04,restY+size.y*.91,.28).lerp(mouth,lift);
    bite.position.copy(edge);
    bite.visible=t>=1 && t<=3;
    if(fork){
      fork.rotation.set(1.32-2.12*lift,-.12*(1-lift),0,'YXZ');
      const axis=actor.packedLunch.axis??=new Vector3();
      axis.set(0,1,0).applyQuaternion(fork.quaternion);
      fork.position.copy(edge).addScaledVector(axis,-.18);
      edge.copy(fork.position).addScaledVector(axis,.055);
    }else{
      edge.x-=.018; edge.y+=.006;
    }
    reach(actor,'Right',edge.x,edge.y,edge.z,-1.18,-.18);
  } else {
    food.position.set(-.065,restY,.295);
    food.rotation.x=(water?-.60:-.12)*lift;
    edge.set(0,water?size.y:size.y*.48,-size.z*(water?.43:.38)).applyQuaternion(food.quaternion);
    edge.sub(mouth).negate();
    food.position.lerp(edge,lift);
    edge.set(-size.x*.43,size.y*(water?.48:.43),-.012).applyQuaternion(food.quaternion).add(food.position);
    const grip=palmSurface(actor,'Right',-1.17,-.2,0,'palm',0);
    reach(actor,'Right',edge.x,edge.y,edge.z,-1.17,-.2,0,grip);
  }
}
