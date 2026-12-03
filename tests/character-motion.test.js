import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { before, test } from 'node:test';
import * as T from 'three';
import { actorPose, loadModels, makeModel, poseModel } from '../src/assets.js';
import { actorElevation, groundHeight } from '../src/actor-floor.js';
import { stations } from '../src/layout.js';
import { createArchitecture, furnishings } from '../src/world-architecture.js';

const cast = {
  chef:['artisan-chef','kitchen'], bar:['lounge-mixologist-bartender','bar'],
  front:['front-desk-receptionist','reception'], cleaner:['housekeeping-attendant','room107Bed'],
  porter:['hotel-bellhop-porter','loading'], server:['formal-dining-waiter','table2Serve'],
  guest:['business-flyer','curbWait1'],
};
const fixtureIds=['cast-iron-gas-range','fluted-cocktail-bar-counter','panel-twin-bed','upholstered-king-bed','modern-canopy-bed','stainless-prep-table-5254d2'];

before(async () => {
  const old = globalThis.fetch;
  globalThis.fetch = async url => new Response(await readFile(new URL('../public/'+url.slice(2),import.meta.url)));
  try { await loadModels([...Object.values(cast).map(([model])=>model),...fixtureIds,'backpacker-traveller','summer-resort-vacationer']); }
  finally { globalThis.fetch=old; }
});

function specimen(id,station=cast[id][1]) {
  const s=stations[station], object=makeModel(cast[id][0],{height:1.66+(id.length%4)*.023});
  const ctx={id,station,x:s.x,z:s.z};
  object.position.set(s.x,actorElevation(ctx),s.z);object.rotation.y=s.facing??0;
  return {object,ctx,sample:(time,pose='work',overrides={},clock)=>{
    poseModel(object,pose,time,{...ctx,...overrides},clock);
    object.updateMatrixWorld(true);
  }};
}

const vertex = (object,name,x=0,y=0,z=0) => object.getObjectByName(name).localToWorld(new T.Vector3(x,y,z));
const palm = (o,side) => vertex(o,side+'Hand',0,-.065,.007);
const near = (a,b,tolerance,message) => assert.ok(Math.abs(a-b)<=tolerance,message+' ('+a+' vs '+b+')');

function surface(mesh,p,maxY=3) {
  const ray=new T.Raycaster(new T.Vector3(p.x,maxY,p.z),new T.Vector3(0,-1,0));
  return ray.intersectObject(mesh,true)[0]?.point.y ?? -Infinity;
}

function furnishing(id,nearPoint) {
  const closest=furnishings().filter(p=>p.id===id).sort((a,b)=>
    Math.hypot(a.x-nearPoint.x,a.z-nearPoint.z)-Math.hypot(b.x-nearPoint.x,b.z-nearPoint.z))[0];
  const mesh=makeModel(id,closest);
  mesh.position.set(closest.x,closest.y||.032,closest.z);mesh.rotation.y=closest.ry;mesh.updateMatrixWorld();
  return mesh;
}

function boneVertices(obj,name) {
  const skin=obj.getObjectByProperty('isSkinnedMesh',true),g=skin.geometry.attributes;
  const joint=skin.skeleton.bones.findIndex(b=>b.name===name),indices=[];
  for(let i=0;i<g.position.count;i++) if(g.skinIndex.getX(i)===joint && g.skinWeight.getX(i)>.97)indices.push(i);
  assert.ok(indices.length>0,name);
  return ()=>indices.map(i=>skin.localToWorld(skin.getVertexPosition(i,new T.Vector3())));
}

test('planted shoes meet the built floors while idle people shift weight and glance at individual times',()=>{
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
  let architecture;
  try { architecture=createArchitecture(new T.Group()); } finally { delete globalThis.document; }
  architecture.updateMatrixWorld();
  for(const id of ['guest','front','chef','bar','cleaner']) {
    const {object,ctx,sample}=specimen(id);
    near(groundHeight(ctx.x,ctx.z),surface(architecture,object.position,.12),.001,id+' actual floor');
    sample(0,'idle');
    const feet=['Left','Right'].map(s=>vertex(object,s+'Foot'));
    for(const side of ['Left','Right']) {
      const sole=Math.min(...boneVertices(object,side+'Foot')().map(p=>p.y));
      near(sole,object.position.y,.001,id+' '+side+' sole contact');
    }
    let maxLean=0,maxGlance=0;
    const hips=vertex(object,'Hips'),head=object.getObjectByName('Head').quaternion.clone();
    for(let i=0;i<=90;i++) {
      sample(i*.25,'idle');
      for(const [j,side] of ['Left','Right'].entries())
        near(vertex(object,side+'Foot').distanceTo(feet[j]),0,1e-6,'planted ankle');
      maxLean=Math.max(maxLean,hips.distanceTo(vertex(object,'Hips')));
      maxGlance=Math.max(maxGlance,head.angleTo(object.getObjectByName('Head').quaternion));
    }
    assert(maxLean>.023 && maxLean<.09 && maxGlance>.16 && maxGlance<.7,id+' relaxed weight and gaze range');
  }
  const a=specimen('guest');
  a.sample(4,'idle',{id:'g74'});const q=a.object.getObjectByName('Head').quaternion.clone();
  a.sample(4,'idle',{id:'g75'});assert(q.angleTo(a.object.getObjectByName('Head').quaternion)>.04);
});

test('the skillet bowl rests on its actual burner, shaker on the worktop, and hands stay on their grips',()=>{
  for(const [id,propId,fixtureId,contact] of [
    ['chef','chef-skillet',fixtureIds[0],[-.006,.404,0]],['bar','cocktail-shaker',fixtureIds[1],[-.035,.077,-.004]],
    ['front','room-key-folio',null,[-.005,.035,-.038]],['porter','receiving-ledger',null,[0,.026,-.064]],
  ]) {
    const {object,ctx,sample}=specimen(id),tool=object.getObjectByName(propId),range=[];
    const counter=fixtureId&&furnishing(fixtureId,ctx);
    for(let i=0;i<=100;i++) {
      sample(i/10);
      near(palm(object,'Right').distanceTo(tool.localToWorld(new T.Vector3(...contact))),0,.008,id+' grip');
      if(id==='bar') {
        near(palm(object,'Left').distanceTo(vertex(object,propId,.024,.18,.009)),0,.009,'shaker cap grip');
        const palmLocal=object.worldToLocal(palm(object,'Left'));
        assert(palmLocal.z>.19,'shaker cap must stay in front of the torso');
      }
      if(counter) {
        // Underside center of the pan (not its handle), or the shaker's base.
        const p=id==='chef'?vertex(object,propId,0,.142,-.0265):vertex(object,propId,0,.002,-.027);
        range.push(p.y);
      }
    }
    if(counter) {
      sample(0,'idle');
      const p=id==='chef'?vertex(object,propId,0,.142,-.0265):vertex(object,propId,0,.002,-.027);
      near(p.y,surface(counter,p),.018,id+' set down on fixture');
      assert(Math.max(...range)-Math.min(...range)>(id==='chef'?.025:.4),id+' lift and settle');
    }
    sample(0,'walk');assert.equal(tool.visible,false);
  }
});

test('housekeeping braces one hand against each actual mattress and sweeps the other, with a lifted return',()=>{
  for(const [station,fixtureId] of [['room107Bed','panel-twin-bed'],['room102Bed','upholstered-king-bed'],['room103Bed','modern-canopy-bed'],['room108Bed','modern-canopy-bed']]) {
    const {object,ctx,sample}=specimen('cleaner',station),bed=furnishing(fixtureId,ctx);
    sample(0);const brace=palm(object,'Left'),leftHand=boneVertices(object,'LeftHand');
    const surfaceTop=surface(bed,brace,1.075);
    near(Math.min(...leftHand().map(p=>p.y)),surfaceTop,.004,station+' palm touches duvet');
    const first=palm(object,'Right'),rightY=[];let stroke=0;
    for(let i=0;i<60;i++){
      sample(i/10);const hand=palm(object,'Right');rightY.push(hand.y);
      near(palm(object,'Left').distanceTo(brace),0,.003,'supporting hand');
      stroke=Math.max(stroke,Math.hypot(hand.x-first.x,hand.z-first.z));
    }
    assert(stroke>.20 && Math.max(...rightY)-Math.min(...rightY)>.06,'sweep and lifted return');
  }
});

test('jumping, pausing or changing the sampling rate yields the same skinned pose',()=>{
  for(const id of Object.keys(cast)){
    const {object,sample}=specimen(id);
    const pose=id==='guest'?'idle':id==='server'?'carry':'work';
    const signature=()=>['LeftHand','RightHand','Head','LeftFoot'].map(n=>vertex(object,n));
    sample(6,pose);const expected=signature();
    for(let i=0;i<60;i++)sample(i/10,pose);
    sample(6,pose);
    signature().forEach((p,i)=>near(p.distanceTo(expected[i]),0,1e-6,id+' sample rate'));
    sample(3,'sleep');sample(1.2,'walk');sample(6,pose);sample(6,pose);
    signature().forEach((p,i)=>near(p.distanceTo(expected[i]),0,1e-6,id+' seek/pause'));
  }
  const a=specimen('chef');a.sample(1,'idle',{},1);const last=palm(a.object,'Right');
  a.sample(1,'work',{},1);near(last.distanceTo(palm(a.object,'Right')),0,1e-6,'continuous work entry');
  a.sample(1.8,'work',{},1.8);const result=palm(a.object,'Right');
  a.sample(0,'idle');a.sample(1.8,'work');
  near(palm(a.object,'Right').distanceTo(result),0,1e-6,'transition settles');
});

test('real reading activities share a supported open book and other seated, walking and sleeping states put it away',()=>{
  const {object,sample}=specimen('guest','room101Chair');
  const book=object.getObjectByName('guest-reading-book');
  sample(0,'sit',{state:'atMeal'});const seatedFoot=vertex(object,'RightFoot');
  for(const state of ['inRoom','outing']){
    sample(3,'sit',{state});assert(book.visible);
    assert(object.getObjectByName('Head').rotation.x>.43);
    near(vertex(object,'RightFoot').distanceTo(seatedFoot),0,1e-6,'unchanged seated support');
    for(const [side,pos] of [['Right',[.108,.052,-.039]],['Left',[-.098,.054,.107]]])
      near(palm(object,side).distanceTo(book.localToWorld(new T.Vector3(...pos))),0,.01,'book cover grip');
  }
  for(const [pose,state] of [['sit','eating'],['walk','toLounge'],['sleep','sleep'],['idle','waitShuttle']]){
    sample(2,pose,{state});assert.equal(book.visible,false);
  }
});

test('the server extends a level supported tray on handoff and it disappears when the return walk begins',()=>{
  const {object,sample}=specimen('server');
  sample(0,'carry');const carry=object.worldToLocal(vertex(object,'ServingTray'));
  const pose=actorPose({role:'Server',pose:'work',state:'handoff',moving:false});
  sample(3,pose,{state:'handoff'});
  const tray=object.getObjectByName('ServingTray'),forward=object.worldToLocal(vertex(object,'ServingTray'));
  assert(forward.z>carry.z+.15 && forward.y<carry.y-.04);
  near(new T.Vector3(0,1,0).applyQuaternion(tray.getWorldQuaternion(new T.Quaternion())).y,1,.001,'level tray');
  sample(1,'walk');assert.equal(tray.scale.x,0);
});

test('the chef’s toque adds height and guest accessories follow changes of activity', () => {
  const chef = specimen('chef').object, guest = makeModel('summer-resort-vacationer', {height: 1.66});
  const backpacker = makeModel('backpacker-traveller', {height: 1.66});
  // Crown-to-floor stature matches across people; the chef's fluted toque sits above it.
  const sameHeightChef = makeModel(chef.name, {height: 1.66});
  near(vertex(sameHeightChef,'Head').y, vertex(guest,'Head').y, .001, 'eye line independent of hat');
  const top = new T.Box3().setFromObject(sameHeightChef,true).max.y;
  assert.ok(top>1.85,'the toque must add visible height');
  for (const [pose, pack, hat] of [['walk',1,1],['sit',0,1],['sleep',0,0],['idle',1,1]]) {
    poseModel(guest,pose,0);
    poseModel(backpacker,pose,0);
    assert.deepEqual(guest.getObjectByName('ResortHat').scale.toArray(), Array(3).fill(hat), pose);
    assert.deepEqual(backpacker.getObjectByName('TravelPack').scale.toArray(), Array(3).fill(pack), pose);
  }
});

test('the chef grips the carving knife over the prep bench while cutting and stows it for coffee, range work, and walking', () => {
  const { object, ctx, sample } = specimen('chef', 'prepBench');
  const bench = furnishing('stainless-prep-table-5254d2', ctx);
  const skillet = object.getObjectByName('chef-skillet');
  const surfaceTop = surface(bench, new T.Vector3(-12.76, 1.4, 0.10));

  for (const [state, activity] of [
    ['portionDish', 'Slicing the bread and layering deli meat'],
    ['portionDish', 'Washing, trimming and dressing market greens'],
    ['portionDish', 'Portioning chilled fish and shaping the rice'],
    ['portionDish', 'Carving a portion from the slow-roasted joint'],
    ['portionBatch', 'Resting the roast and portioning the cooked joint'],
  ]) {
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i <= 70; i++) {
      sample(i * 0.05, 'work', { state, activity });
      const knife = object.getObjectByName('chef-knife');
      assert.ok(knife && knife.visible, activity + ' must show chef-knife');
      assert.equal(skillet.visible, false, 'skillet stays hidden at prepBench');
      near(palm(object, 'Right').distanceTo(knife.localToWorld(new T.Vector3(0, 0.0285, -0.088))), 0, 0.006, activity + ' right grip');
      const heel = knife.localToWorld(new T.Vector3(0, 0, -0.056));
      const tip = knife.localToWorld(new T.Vector3(0, 0, 0.174));
      const edgeY = Math.min(heel.y, tip.y);
      assert.ok(edgeY >= surfaceTop - 0.003, activity + ' blade must stay above prep table (' + edgeY + ' vs ' + surfaceTop + ')');
      minY = Math.min(minY, edgeY);
      maxY = Math.max(maxY, Math.max(heel.y, tip.y));
      const leftPalm = palm(object, 'Left');
      const closest = new T.Line3(heel, tip).closestPointToPoint(leftPalm, true, new T.Vector3());
      assert.ok(leftPalm.distanceTo(closest) >= 0.08, activity + ' guide hand stays clear of blade');
    }
    assert.ok(maxY - minY > 0.05, activity + ' should have rhythmic lift and cutting motion');
  }

  const knife = object.getObjectByName('chef-knife');
  for (const [pose, overrides] of [
    ['work', { state: 'portionDish', activity: 'Grinding coffee and setting out the croissant' }],
    ['work', { state: 'portionDish', activity: 'Brewing tea and setting out the muffin' }],
    ['work', { state: 'portionDish', activity: 'Filling the tart shell with berries' }],
    ['work', { state: 'portionBatch', activity: 'Seasoning the rice and dividing it into shallow pans' }],
    ['work', { station: 'kitchen', state: 'cooking', activity: 'Finishing the roast and its jus' }],
    ['walk', { state: 'plateDish', activity: 'Taking the prepared dish to the pass' }],
    ['idle', { state: 'idle', activity: 'Checking the kitchen ticket rail' }],
  ]) {
    sample(0.5, pose, overrides);
    assert.equal(knife.visible, false, 'knife should be hidden for ' + overrides.activity);
  }
});

test('every remaining kitchen, batch, plating, and bar step equips the right props with locked grips and clean stow', () => {
  const bar = specimen('bar', 'bar');
  const shaker = bar.object.getObjectByName('cocktail-shaker');
  // 1. Opening house white (no shaker!)
  bar.sample(0.6, 'work', { state: 'portionDish', workMethod: 'winePrep', activity: 'Choosing a glass and opening the house white' });
  assert.equal(shaker.visible, false, 'shaker must stay hidden while opening wine');
  const wineBottle = bar.object.getObjectByName('wine-bottle-75a822');
  const wineGlass = bar.object.getObjectByName('stemmed-wine-glass-a4f002');
  assert.ok(wineBottle?.visible && wineGlass?.visible);
  near(palm(bar.object, 'Left').distanceTo(wineBottle.localToWorld(new T.Vector3(0.032, 0.125, -0.008))), 0, 0.006, 'wine open left grip');
  // 2. Pouring house white (tilted bottle + filling golden wine mesh!)
  bar.sample(1.2, 'work', { station: 'barNorth', state: 'cooking', workMethod: 'pour', activity: 'Pouring the house white', actionProgress: 0.7 });
  assert.equal(shaker.visible, false, 'shaker must stay hidden while pouring wine');
  assert.equal(wineGlass.getObjectByName('wine').visible, true, 'wine liquid must fill during pour');
  near(palm(bar.object, 'Right').distanceTo(wineBottle.localToWorld(new T.Vector3(0.020, 0.115, -0.008))), 0, 0.006, 'wine pour bottle grip');
  near(palm(bar.object, 'Left').distanceTo(wineGlass.localToWorld(new T.Vector3(0.018, 0.058, -0.006))), 0, 0.006, 'wine pour glass grip');
  // 3. Measuring citrus fizz into shaker
  bar.sample(1.1, 'work', { state: 'portionDish', workMethod: 'measure', activity: 'Measuring pressed juice and adding soda' });
  const carafe = bar.object.getObjectByName('water-carafe-6f1774');
  assert.ok(shaker.visible && carafe?.visible, 'shaker and citrus carafe both visible during fizz measure');
  near(palm(bar.object, 'Right').distanceTo(carafe.localToWorld(new T.Vector3(0.025, 0.110, -0.008))), 0, 0.006, 'fizz carafe grip');
  // 4. Bar wipe stows shaker and holds rinsed glass
  bar.sample(0.8, 'work', { state: 'wipeTable', activity: 'Washing the glass and wiping the bar' });
  assert.equal(shaker.visible, false, 'shaker hidden while wiping bar');
  assert.equal(wineGlass.visible, true);
  bar.sample(0.2, 'walk');
  assert.equal(wineBottle.visible, false);
  assert.equal(wineGlass.visible, false);
  assert.equal(carafe.visible, false);

  // 5. Chef non-knife steps: espresso/tea, oven warming & loading, stockpot, rice batch, tart, greens dressing, nigiri shaping, pass plating, skillet sear
  const chef = specimen('chef', 'prepBench');
  const skillet = chef.object.getObjectByName('chef-skillet');

  chef.sample(2.6, 'work', { state: 'portionDish', activity: 'Grinding coffee and setting out the croissant' });
  const pitcher = chef.object.getObjectByName('milk-steaming-pitcher-4757b5');
  assert.ok(pitcher?.visible && chef.object.getObjectByName('breakfast-cup')?.visible);
  near(palm(chef.object, 'Right').distanceTo(pitcher.localToWorld(new T.Vector3(0, 0.088, -0.058))), 0, 0.006, 'espresso pitcher grip');

  chef.sample(1.0, 'work', { state: 'portionDish', activity: 'Filling the tart shell with berries' });
  const spoon = chef.object.getObjectByName('culinary-spoon');
  assert.ok(spoon?.visible);
  near(palm(chef.object, 'Right').distanceTo(spoon.localToWorld(new T.Vector3(0, 0.021, -0.082))), 0, 0.006, 'tart spoon grip');

  chef.sample(1.0, 'work', { state: 'portionDish', activity: 'Washing, trimming and dressing market greens', actionProgress: 0.8 });
  const oilCruet = chef.object.getObjectByName('water-carafe-6f1774');
  assert.ok(oilCruet?.visible && !chef.object.getObjectByName('chef-knife')?.visible, 'late greens phase switches from knife to dressing cruet');
  near(palm(chef.object, 'Right').distanceTo(oilCruet.localToWorld(new T.Vector3(0.022, 0.095, -0.006))), 0, 0.006, 'oil cruet grip');

  chef.sample(1.0, 'work', { state: 'portionBatch', activity: 'Seasoning the rice and dividing it into shallow pans' });
  const tray = chef.object.getObjectByName('serving-tray-a1cf27');
  assert.ok(tray?.visible && tray.getObjectByName('SeasonedRiceMound'));

  const chefRange = specimen('chef', 'kitchen');
  chefRange.sample(1.4, 'work', { state: 'startBatch', workMethod: 'stockpot', activity: 'Rinsing rice and setting the stockpot', actionProgress: 0.5 });
  assert.equal(chefRange.object.getObjectByName('chef-skillet').visible, false, 'skillet hidden while setting stockpot');
  const pot = chefRange.object.getObjectByName('camp-dutch-oven-843dda');
  assert.ok(pot?.visible);
  near(palm(chefRange.object, 'Left').distanceTo(pot.localToWorld(new T.Vector3(0.142, 0.095, 0))), 0, 0.006, 'stockpot left handle');

  chefRange.sample(1.4, 'work', { state: 'startBatch', workMethod: 'oven', activity: 'Seasoning the joint and loading the oven', actionProgress: 0.5 });
  assert.equal(chefRange.object.getObjectByName('chef-skillet').visible, false, 'skillet hidden while loading oven');
  const ovenTray = chefRange.object.getObjectByName('serving-tray-a1cf27');
  assert.ok(ovenTray?.visible);
  near(palm(chefRange.object, 'Right').distanceTo(ovenTray.localToWorld(new T.Vector3(-0.155, 0.022, -0.02))), 0, 0.006, 'oven tray grip');

  chefRange.sample(3.8, 'work', { state: 'cooking', workMethod: 'skillet', activity: 'Finishing the roast and its jus' });
  assert.ok(chefRange.object.getObjectByName('chef-skillet').visible && chefRange.object.getObjectByName('SkilletRoastSear')?.visible);
  assert.ok(chefRange.object.getObjectByName('culinary-spoon')?.visible, 'basting spoon active during skillet sear');

  const chefPass = specimen('chef', 'passShelf');
  chefPass.sample(1.0, 'work', { state: 'dressPlate', passPlace: 1, activity: 'Plating House roast & sparkling wine' });
  assert.ok(chefPass.object.getObjectByName('culinary-spoon')?.visible);
  chefPass.sample(0.2, 'walk');
  assert.equal(chefPass.object.getObjectByName('culinary-spoon').visible, false);
  assert.equal(skillet.visible, false);
});
