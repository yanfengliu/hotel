import { Box3, Group, MathUtils, Raycaster, Vector3 } from 'three';
import { suiteDesigns } from './suite-design.js';
import { dishes } from './dining-menu.js';
import { attendToServer, palmSurface, reach, rotate, sides } from './character-pose.js';

// All locations are relative to the seated actor, facing +Z. Tabletops are
// measured on the actual dining, bar and guest-room furniture.
function surface(person) {
  if(person.meal.kind==='Bar')return {y:.53865,z:.57};
  if(person.meal.kind==='Room service'){
    return suiteDesigns[person.room]?.chair==='desk'
      ? {y:.6346,z:.675,plateX:.032,glassX:-.266,glassY:.6228,glassZ:.553}
      : {y:.6372,z:.747,plateX:-.230,glassX:.120,glassZ:.548};
  }
  return {y:.765,z:.53};
}
export const drinkWidth=id=>id==='breakfast-cup'?.142:id==='orange-juice'?.09:.08;

export function placeOnTable(person,variation,hasFood) {
  const top=surface(person);
  return {top,foodX:top.plateX??(.038+(variation-.5)*.065),
    drinkX:top.glassX??(hasFood?-.202:-.085),drinkZ:top.glassZ??(top.z+(hasFood?.119:0))};
}

function assemble(actor,dish,make) {
  const group=new Group();
  function add(id,width) {
    if(!id)return null;
    const p=make(id,{width});group.add(p);return p;
  }
  const plate=dish.plate?add('side-plate',.284):null;
  const food=add(dish.food,dish.width);
  if(dish.food==='silver-room-service-cloche')food.getObjectByName('ClocheDome').visible=false;
  const drink=add(dish.drink,drinkWidth(dish.drink));
  food?.updateMatrixWorld(true);
  let holds;
  if (food && dish.handheld) {
    const box=new Box3().setFromObject(food),mid=box.getCenter(new Vector3());
    holds=[-1,1].map(sign=>{
      const origin=new Vector3(sign,mid.y,mid.z);
      const hit=new Raycaster(origin,new Vector3(-sign,0,0)).intersectObject(food)[0];
      return hit?.point ?? mid.clone();
    });
  }
  const edible=food?.getObjectByName('EdiblePortion');
  const foodHeight=edible?new Box3().setFromObject(edible).max.y:0;
  const fork=dish.bite?make('table-fork',{width:.024,height:.18,depth:.014}):null;
  const bite=add(dish.bite,dish.bite==='nigiri-bite'?.044:.033);
  if(fork)group.add(fork);
  const drinkSize=new Box3().setFromObject(drink).getSize(new Vector3());
  actor.object.add(group);
  return {group,plate,food,drink,dish,holds,edible,foodHeight,fork,bite,drinkHeight:drinkSize.y,drinkRadius:drinkSize.z*.42};
}

function smooth(t,from,to){return MathUtils.smootherstep(t,from,to);}

// The hand reaches the object, closes around it, lifts, pauses, replaces it,
// and then releases it. Drinking and eating use different hands and tempos.
export function diningBeat(seconds,variation,bar=false) {
  const period=11.7+variation*5.8;
  const tick=seconds+variation*71;
  const turn=Math.floor(tick/period);
  const sip=bar || MathUtils.euclideanModulo(turn+Math.floor(variation*7),3)===1;
  const t=MathUtils.euclideanModulo(tick,period);
  const hold=sip?1.55:.80;
  const grip=smooth(t,.12,1.04)*(1-smooth(t,4.22+hold,5.45+hold));
  const lift=smooth(t,1.16,2.65)*(1-smooth(t,2.71+hold,4.18+hold));
  return {sip,lift,grip,turn:t/period,loaded:t>=1.12 && t<2.83};
}

// The flared plate is 34 cm wide; at 14 cm from its center the underside
// sits 11 mm above its base. Both palms support it from below at the waist.
function carryGuestTray(actor, pose, person, make) {
  const carrying=(pose==='walk-carry'||pose==='carry') && (person.role==='Guest'||person.role==='Diner');
  if (!carrying) {
    actor.roomTray?.removeFromParent();
    return;
  }
  const tray=actor.roomTray??=make('silver-room-service-cloche',{width:.34});
  if (!tray.parent) actor.object.add(tray);
  tray.position.set(0,actor.height*.60+actor.pivot.position.y,.32);
  for (const side of sides) {
    const sign=side==='Left'?1:-1;
    const palm=palmSurface(actor,side,-1.23,0,-sign*.72,'y',1);
    reach(actor,side,sign*.14,tray.position.y+.011,tray.position.z,-1.23,0,-sign*.72,palm);
  }
}

export function updateDining(actor,pose,seconds,person,make) {
  carryGuestTray(actor,pose,person,make);
  if(pose!=='sit' || !person.meal) {
    if(actor.place){actor.place.group.removeFromParent();actor.place=null;}
    return;
  }
  const dish=dishes[person.meal.dish];
  if(!dish) return;
  if(make.has && (
    (dish.plate && !make.has('side-plate')) ||
    (dish.food && !make.has(dish.food)) ||
    (dish.drink && !make.has(dish.drink)) ||
    (dish.bite && (!make.has(dish.bite) || !make.has('table-fork')))
  )) return;
  if(!actor.place || actor.place.dish!==dish) {
    actor.place?.group.removeFromParent();
    actor.place=assemble(actor,dish,make);
  }
  const {plate,food,drink,fork,bite,edible,foodHeight}=actor.place;
  const v=actor.variation;
  const hasFood=Boolean(food),handheld=Boolean(dish.handheld);
  const {sip,lift,grip,turn,loaded}=diningBeat(seconds,v,!hasFood);
  const {top,foodX,drinkX,drinkZ}=placeOnTable(person,v,hasFood);
  if(plate)plate.position.set(foodX,top.y,top.z);
  if(food){
    food.position.set(foodX,top.y+(plate?.026:0),top.z);
    food.rotation.y=(v-.5)*1.4;
    // A consumed pastry leaves its original full-size plate behind.
    const portion=handheld?1-.38*Math.floor(Math.min(.99,person.meal.progress)*4)/3:1;
    food.scale.setScalar(portion);
    if(edible){
      const remaining=1-.80*Math.floor(Math.min(.999,person.meal.progress)*6)/5;
      edible.scale.set(Math.sqrt(remaining),remaining,Math.sqrt(remaining));
    }
  }
  drink.position.set(drinkX,top.glassY??top.y,drinkZ);
  drink.rotation.set(0,-.65,0);
  const prop=sip?drink:fork??food;
  const sign=(sip?drinkX:foodX)<0?-1:1,side=sign<0?'Right':'Left';

  const far=MathUtils.smoothstep(sip?drinkZ:top.z,.49,.77);
  // Lean from the waist while the item is on the table, and sit back as it
  // comes toward the mouth. This keeps longer room-service pickups in reach.
  const forward=grip*(1-lift);
  const lean=.10+(.25+.91*far)*forward+.045*Math.sin(turn*Math.PI*2);
  rotate(actor,'Spine',lean,sign*.07*grip);
  rotate(actor,'Chest',.06*(1-lift)+.16*far*forward,sign*.09*grip);
  rotate(actor,'Neck',.13-.23*lift-.55*far*forward);
  const listening=person.companion?smooth(turn,.43,.60)*(1-smooth(turn,.89,.99)):0;
  rotate(actor,'Head',.17+.13*grip-.36*lift-listening*(.39+.056*Math.sin(turn*39)),
    (1-listening)*(sign*(.16-.19*grip)+.10*Math.sin(turn*6.28)));
  // Finish setting down the fork or cup before turning to answer.
  attendToServer(actor,person,1-grip,seconds);
  // The skull location varies with the catalog rig's stature and the lean.
  const mouth=actor.bones.get('Head').bone;
  const contact=actor.mouthPoint??=mouth.position.clone();
  contact.set(0,.043,.104);
  mouth.localToWorld(contact);
  actor.object.worldToLocal(contact);

  let grabX,grabY,grabZ;
  if(fork) {
    // Place the tines on the serving and keep a rigid handle-to-tine length
    // as the wrist rolls the loaded fork toward the lips.
    const up=sip?0:lift;
    const tip=actor.tipPoint??=new Vector3();
    tip.set(foodX,top.y+foodHeight*(.35+.59*edible.scale.y),top.z-.025);
    tip.lerp(contact,up);
    fork.rotation.set(1.36-2.24*up,sign*.13*(1-up),0,'YXZ');
    const along=actor.forkAxis??=new Vector3();
    along.set(0,1,0).applyQuaternion(fork.quaternion);
    fork.position.copy(tip).addScaledVector(along,-.18);
    bite.position.copy(tip);bite.quaternion.copy(fork.quaternion);
    bite.visible=!sip && loaded;
    if(!sip){
      grabX=fork.position.x+.058*along.x;
      grabY=fork.position.y+.058*along.y;
      grabZ=fork.position.z+.058*along.z;
    }
  }
  if(sip || !fork) {
    prop.rotation.x=(sip?-.55:-.18)*lift;
    const edge=actor.rimPoint??=new Vector3();
    edge.set(0,sip?actor.place.drinkHeight:.038,sip?-actor.place.drinkRadius:-.035*prop.scale.z)
      .applyQuaternion(prop.quaternion);
    prop.position.x=MathUtils.lerp(prop.position.x,contact.x-edge.x,lift);
    prop.position.y=MathUtils.lerp(prop.position.y,contact.y-edge.y,lift);
    prop.position.z=MathUtils.lerp(prop.position.z,contact.z-edge.z,lift);
    grabX=prop.position.x+sign*(sip?.041:.052);
    grabY=prop.position.y+(sip?.045:.038);
    grabZ=prop.position.z-.018;
  }
  let grasp;
  if(handheld && !sip) {
    const point=actor.pastryGrip??=new Vector3();
    point.copy(actor.place.holds[sign>0?1:0]).multiply(food.scale).applyQuaternion(food.quaternion).add(food.position);
    grabX=point.x;grabY=point.y;grabZ=point.z;
    grasp=palmSurface(actor,side,-1.21,sign*.23,0,'palm',0);
  }
  reach(actor,side,MathUtils.lerp(sign*.165,grabX,grip),MathUtils.lerp(.565,grabY,grip),
    MathUtils.lerp(.235,grabZ,grip),-.91-.30*grip,sign*.23,0,grasp);
  const other=side==='Right'?'Left':'Right';
  if(v>.46)reach(actor,other,-sign*.177,top.y+.024,top.z-.18,-1.34,-sign*.15);
}
