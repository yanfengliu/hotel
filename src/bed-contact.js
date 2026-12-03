import { Matrix4, Vector3 } from 'three';
import { getSuiteLayout, pillowFit, suiteDesigns } from './suite-design.js';

const surfaces = new Map();
const cell = .14;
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
  const { position, skinIndex } = skin.geometry.attributes;
  const vertices = [];
  let rear=Infinity, headRear=Infinity;
  for (let i=0; i<position.count; i++) {
    const name = skin.skeleton.bones[skinIndex.getX(i)].name;
    if (name !== 'Head' && name !== 'Spine' && name !== 'Chest') continue;
    const head = name === 'Head';
    if (head) headRear = Math.min(headRear,position.getZ(i));
    else rear = Math.min(rear,position.getZ(i));
    vertices.push({ i, head });
  }
  // The shape at the nape changes the neutral neck angle for each hairstyle.
  return { vertices, neck:.12+Math.atan2(Math.max(0,rear-headRear),.25) };
}

function fitSleeper(actor,room,make) {
  const heightAt = bedSurface(room,make);
  const skin = actor.object.getObjectByProperty('isSkinnedMesh',true);
  const { vertices, neck } = actor.sleepProfile ??= sleeperProfile(skin);
  const point = new Vector3(), toActor = new Matrix4();
  const reference = pillowFit[suiteDesigns[room].bed].incline;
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
    for (const { i, head } of vertices) {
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
  return best;
}

export function settleSleeper(actor,room,make) {
  const style = suiteDesigns[room].bed;
  actor.bedFits ??= new Map();
  if (!actor.bedFits.has(style)) actor.bedFits.set(style,fitSleeper(actor,room,make));
  const { incline, neckAngle, lift } = actor.bedFits.get(style);
  actor.bones.get('Chest').bone.rotation.x = incline;
  actor.bones.get('Neck').bone.rotation.x = neckAngle;
  actor.pivot.position.y = lift;
}
