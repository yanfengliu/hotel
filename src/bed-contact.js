import { Matrix4, Vector3 } from 'three';
import { getSuiteLayout, pillowFit, suiteDesigns } from './suite-design.js';

const surfaces = new Map();
const cell = .14;
const relaxedAnkle = .4;
const cellIndex = coordinate => Math.floor(coordinate/cell);

// Bucket the bed's upward-facing triangles. Heights are in metres relative to
// the sleep marker, below the canopy and high headboard.
function bedSurface(room, make) {
  const style = suiteDesigns[room].bed;
  if (surfaces.has(style)) return surfaces.get(style);
  const layout = getSuiteLayout({ id:room, x:0 });
  const fit = pillowFit[style];
  const bed = make(style, { width:1.82, height:layout.height, depth:2.55 });
  bed.position.set(-fit.x, .08-layout.mattressTop, -fit.z);
  bed.updateMatrixWorld(true);
  const bins = new Map();
  const ceiling = 1.07-layout.mattressTop;
  bed.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { attributes, index } = mesh.geometry;
    const vertex = i => new Vector3().fromBufferAttribute(attributes.position,index?.getX(i) ?? i).applyMatrix4(mesh.matrixWorld);
    for (let i=0; i<(index?.count ?? attributes.position.count); i+=3) {
      const a=vertex(i), b=vertex(i+1), c=vertex(i+2);
      const u=b.clone().sub(a), v=c.clone().sub(a), det=u.x*v.z-u.z*v.x;
      if (det >= -1e-8 || Math.min(a.y,b.y,c.y) > ceiling) continue;
      const triangle = { a, u, v, det };
      for (let x=cellIndex(Math.min(a.x,b.x,c.x)); x<=cellIndex(Math.max(a.x,b.x,c.x)); x++) {
        for (let z=cellIndex(Math.min(a.z,b.z,c.z)); z<=cellIndex(Math.max(a.z,b.z,c.z)); z++) {
          const key = x+','+z;
          if (!bins.has(key)) bins.set(key,[]);
          bins.get(key).push(triangle);
        }
      }
    }
  });
  const heightAt = (x,z) => {
    let top = -Infinity;
    for (const { a,u,v,det } of bins.get(cellIndex(x)+','+cellIndex(z)) ?? []) {
      const dx=x-a.x, dz=z-a.z, j=(dx*v.z-dz*v.x)/det, k=(u.x*dz-u.z*dx)/det;
      if (j<0 || k<0 || j+k>1) continue;
      const height = a.y+j*u.y+k*v.y;
      if (height < ceiling) top = Math.max(top,height);
    }
    return top;
  };
  surfaces.set(style,heightAt);
  return heightAt;
}

function sleeperProfile(skin) {
  const { position, skinIndex, skinWeight } = skin.geometry.attributes;
  const torso = [], legs = { Left:{ calf:[], heel:[] }, Right:{ calf:[], heel:[] } };
  const seen = new Set();
  let rear=Infinity, headRear=Infinity;
  for (let i=0; i<position.count; i++) {
    const name = skin.skeleton.bones[skinIndex.getX(i)].name;
    const leg = /^(Left|Right)(Leg|Foot)$/.exec(name);
    if (!leg && !['Head','Spine','Chest'].includes(name)) continue;
    // Flat-shaded corners often repeat a position. Different joint weights
    // can move them apart, so include all influences in the identity.
    const key = [position.getX(i),position.getY(i),position.getZ(i),
      ...[0,1,2,3].map(c=>skinIndex.getComponent(i,c)),
      ...[0,1,2,3].map(c=>skinWeight.getComponent(i,c))].join('/');
    if (seen.has(key)) continue;
    seen.add(key);
    if (leg) {
      legs[leg[1]][leg[2]==='Leg'?'calf':'heel'].push(i);
      continue;
    }
    const head = name === 'Head';
    if (head) headRear = Math.min(headRear,position.getZ(i));
    else rear = Math.min(rear,position.getZ(i));
    torso.push({ i, head });
  }
  // The shape at the nape changes the neutral neck angle for each hairstyle.
  return { torso, legs, neck:.12+Math.atan2(Math.max(0,rear-headRear),.25) };
}

function supportedLeg(actor,side,vertices,clearance) {
  const hip=actor.bones.get(side+'UpLeg').bone, knee=actor.bones.get(side+'Leg').bone;
  actor.bones.get(side+'Foot').bone.rotation.x = relaxedAnkle;
  const bend = hipAngle => {
    hip.rotation.x = hipAngle;
    let low=0, high=1.4, heelGap;
    for (let i=0; i<10; i++) {
      knee.rotation.x = (low+high)/2;
      actor.object.updateMatrixWorld(true);
      heelGap = clearance(vertices.heel);
      if (Math.abs(heelGap)<.001) break;
      if (heelGap>0) low=knee.rotation.x;
      else high=knee.rotation.x;
    }
    return { hip:hipAngle, knee:knee.rotation.x, heelGap, calfGap:clearance(vertices.calf) };
  };
  // An unclothed calf clears the bed at the natural resting angle. A long
  // skirt extends behind the calf, so lift that knee just enough for its hem.
  const relaxed = side==='Left' ? -.11 : 0;
  let fit = bend(relaxed);
  if (fit.calfGap < -.003) {
    let raised=-.62, lowered=relaxed;
    fit = bend(raised);
    for (let i=0; i<5; i++) {
      const trial = bend((raised+lowered)/2);
      if (trial.calfGap >= -.003) { fit=trial; raised=trial.hip; }
      else lowered=trial.hip;
    }
  }
  if (Math.abs(fit.heelGap)>.003 || fit.calfGap<-.005)
    throw new Error('Cannot support the '+side+' leg of '+actor.object.name+' on the duvet');
  hip.rotation.x = fit.hip;
  knee.rotation.x = fit.knee;
  return { hip:fit.hip, knee:fit.knee };
}

function fitSleeper(actor,room,make) {
  const heightAt = bedSurface(room,make);
  const skin = actor.object.getObjectByProperty('isSkinnedMesh',true);
  const { torso, legs, neck } = actor.sleepProfile ??= sleeperProfile(skin);
  const point = new Vector3(), toActor = new Matrix4();
  const reference = pillowFit[suiteDesigns[room].bed].incline;
  // Starting a second room with the same guest must match a fresh clone.
  for (const side of ['Left','Right']) {
    actor.bones.get(side+'UpLeg').bone.rotation.x = side==='Left' ? -.11 : 0;
    actor.bones.get(side+'Leg').bone.rotation.x = 0;
    actor.bones.get(side+'Foot').bone.rotation.x = relaxedAnkle;
  }
  const sample = incline => {
    const neckAngle = neck+incline*.45;
    actor.bones.get('Chest').bone.rotation.x = incline;
    actor.bones.get('Neck').bone.rotation.x = neckAngle;
    actor.pivot.position.y = 0;
    // SkinnedMesh refreshes bindMatrixInverse in updateMatrixWorld. Updating
    // just the parent transforms would leave the vertices in hotel coordinates.
    actor.object.updateWorldMatrix(true,false);
    actor.object.updateMatrixWorld(true);
    toActor.copy(actor.object.matrixWorld).invert().multiply(skin.matrixWorld);
    let backGap=Infinity, headGap=Infinity;
    for (const { i, head } of torso) {
      skin.getVertexPosition(i,point).applyMatrix4(toActor);
      const gap = point.y-heightAt(point.x,point.z);
      if (head) headGap = Math.min(headGap,gap);
      else backGap = Math.min(backGap,gap);
    }
    if (!Number.isFinite(headGap) || !Number.isFinite(backGap)) {
      throw new Error('Missing pillow or duvet support for '+actor.object.name+' in room '+room);
    }
    return { incline, neckAngle, lift:-backGap, error:headGap-backGap };
  };
  // Lift the torso onto the quilt, then recline the chest until the head
  // meets the pillow. Positive error means the back of the head is too high.
  let low=-.12, high=.8, probe=sample(reference), best=probe;
  for (let i=0; i<8 && Math.abs(best.error)>.002; i++) {
    if (probe.error>0) high=probe.incline;
    else low=probe.incline;
    probe = sample((low+high)/2);
    if (Math.abs(probe.error)<Math.abs(best.error)) best=probe;
  }
  actor.bones.get('Chest').bone.rotation.x = best.incline;
  actor.bones.get('Neck').bone.rotation.x = best.neckAngle;
  actor.pivot.position.y = best.lift;
  actor.object.updateMatrixWorld(true);
  toActor.copy(actor.object.matrixWorld).invert().multiply(skin.matrixWorld);
  const clearance = vertices => {
    let gap = Infinity;
    for (const i of vertices) {
      skin.getVertexPosition(i,point).applyMatrix4(toActor);
      gap = Math.min(gap,point.y-heightAt(point.x,point.z));
    }
    if (!Number.isFinite(gap)) throw new Error('Missing leg support for '+actor.object.name+' in room '+room);
    return gap;
  };
  best.legs = {};
  for (const side of ['Left','Right']) {
    best.legs[side] = supportedLeg(actor,side,legs[side],clearance);
  }
  return best;
}

const globalBedFits = new Map();

export function settleSleeper(actor,room,make) {
  const style = suiteDesigns[room].bed;
  const key = actor.object.name + '|' + Math.round(actor.height * 1000) + '|' + style;
  let fit = globalBedFits.get(key);
  if (!fit) {
    fit = fitSleeper(actor, room, make);
    globalBedFits.set(key, fit);
  }
  const { incline, neckAngle, lift, legs } = fit;
  actor.bones.get('Chest').bone.rotation.x = incline;
  actor.bones.get('Neck').bone.rotation.x = neckAngle;
  actor.pivot.position.y = lift;
  for (const side of ['Left','Right']) {
    actor.bones.get(side+'UpLeg').bone.rotation.x = legs[side].hip;
    actor.bones.get(side+'Leg').bone.rotation.x = legs[side].knee;
    actor.bones.get(side+'Foot').bone.rotation.x = relaxedAnkle;
  }
}
