import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

const target = new Vector3(), axis = new Vector3(), bend = new Vector3();
const elbow = new Vector3(), direction = new Vector3(), rest = new Vector3();
const point = new Vector3(), pole = new Vector3(), inverse = new Quaternion();
const local = new Quaternion(), euler = new Euler();
const invParent = new Matrix4(), tmpPos = new Vector3(), tmpScl = new Vector3();

export const sides = ['Right', 'Left'];
const neutralPalm=new Vector3(0,-.065,.007);

export function rotate(actor, name, x, y = 0, z = 0) {
  actor.bones.get(name)?.bone.rotation.set(x, y, z);
}

// A server approaches from beside the chair. Turn at the waist first, then
// lift the chin to meet their eye line. Keep hips, feet and table fixed.
export function attendToServer(actor, person, amount, seconds) {
  if (!person.tableVisit || !person.gazeAt || amount <= 0) return;
  amount *= person.tableVisit.attention;
  const { x, y, z } = person.gazeAt;
  const dx = x - person.x, dz = z - person.z;
  const angle = Math.atan2(dx, dz) - person.facing;
  const yaw = MathUtils.clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -1.42, 1.42);
  const pitch = -Math.atan2(y - 1.16, Math.hypot(dx, dz));
  const nod = .055 * Math.sin(seconds * 4.1 + actor.variation * 7);
  for (const [name, share, tilt] of [
    ['Spine', .15, .06], ['Chest', .17, .02], ['Neck', .24, -.12], ['Head', .44, pitch + .04 + nod],
  ]) {
    const bone = actor.bones.get(name).bone;
    bone.rotation.x = MathUtils.lerp(bone.rotation.x, tilt, amount);
    bone.rotation.y = MathUtils.lerp(bone.rotation.y, yaw * share, amount);
  }
}

// Express a target and a preferred elbow/knee plane in the first bone's parent frame.
// The solution uses the original segment lengths, including the small off-axis offsets.
function solve(actor, upper, lower, end, goal, poleDirection) {
  const first = actor.bones.get(upper).bone, second = actor.bones.get(lower).bone;
  const tip = actor.bones.get(end).bone;
  // Single ancestor world-matrix pass updates both actor.object and first.parent.
  first.parent.updateWorldMatrix(true, false);
  invParent.copy(first.parent.matrixWorld).invert();
  target.copy(goal).applyMatrix4(actor.object.matrixWorld).applyMatrix4(invParent).sub(first.position);
  actor.object.matrixWorld.decompose(tmpPos, local, tmpScl);
  first.parent.matrixWorld.decompose(tmpPos, inverse, tmpScl);
  inverse.invert();
  bend.copy(poleDirection).applyQuaternion(local).applyQuaternion(inverse);
  const a = second.position.length(), b = tip.position.length();
  const d = MathUtils.clamp(target.length(), Math.abs(a-b)+.0001, a+b-.0001);
  axis.copy(target).normalize();
  bend.addScaledVector(axis, -bend.dot(axis)).normalize();
  const along = (d*d + a*a - b*b)/(2*d);
  elbow.copy(axis).multiplyScalar(along).addScaledVector(bend, Math.sqrt(Math.max(0, a*a-along*along)));
  first.quaternion.setFromUnitVectors(rest.copy(second.position).normalize(), direction.copy(elbow).normalize());
  direction.copy(axis).multiplyScalar(d).sub(elbow).applyQuaternion(inverse.copy(first.quaternion).invert());
  second.quaternion.setFromUnitVectors(rest.copy(tip.position).normalize(), direction.normalize());
}

function orient(actor, name, x, y, z) {
  const bone = actor.bones.get(name).bone;
  inverse.identity();
  for (let cur = bone.parent; cur && cur !== actor.object; cur = cur.parent) {
    inverse.premultiply(cur.quaternion);
  }
  bone.quaternion.copy(inverse.invert()).multiply(local.setFromEuler(euler.set(x, y, z)));
}

export function plantStance(actor, weight, drop, hinge, twist, rock) {
  const hips = actor.bones.get('Hips');
  hips.bone.position.copy(hips.p);
  hips.bone.position.x += weight;
  hips.bone.position.y -= drop;
  hips.bone.position.z += rock;
  rotate(actor, 'Hips', hinge, twist, -weight*.7);
  plantFeet(actor);
}

export function plantFeet(actor) {
  for (const side of sides) {
    const sign = side === 'Left' ? 1 : -1;
    point.copy(actor.feet[side]);
    point.x += sign*.020;
    point.z += sign*actor.stagger;
    solve(actor, side+'UpLeg', side+'Leg', side+'Foot', point, pole.set(sign*.075, 0, 1));
    // Original soles are flat. A small toe-out fixes both soles to the same floor plane.
    orient(actor, side+'Foot', 0, sign*.09, 0);
  }
}

// A chair fixes the hips. Let the knees accommodate the rug or tile underneath,
// keeping the seated ankle's forward reach and the original horizontal shoe sole.
export function seatFeet(actor,groundAboveMarker) {
  for (const side of sides) {
    const sign=side==='Left'?1:-1;
    point.copy(actor.seatedFeet[side]);
    point.y=actor.feet[side].y+groundAboveMarker;
    solve(actor,side+'UpLeg',side+'Leg',side+'Foot',point,pole.set(sign*.04,0,1));
    orient(actor,side+'Foot',0,0,0);
  }
}

// A rigid glove and an open hand have different support points. Measure the
// actual hand in its bind frame and reuse that point across animation frames.
export function palmSurface(actor, side, pitch, yaw, roll, axis, direction) {
  actor.handSurfaces ??= new Map();
  const key=[side,pitch,yaw,roll,axis,direction].join('/');
  if (actor.handSurfaces.has(key)) return actor.handSurfaces.get(key);
  const skin=actor.object.getObjectByProperty('isSkinnedMesh',true);
  const {position,skinIndex,skinWeight}=skin.geometry.attributes;
  const joint=skin.skeleton.bones.findIndex(b=>b.name===side+'Hand');
  const point=new Vector3(),oriented=new Vector3(),contact=new Vector3();
  const rotation=new Euler(pitch,yaw,roll);
  let best=-Infinity;
  for(let i=0;i<position.count;i++) {
    if(skinIndex.getX(i)!==joint || skinWeight.getX(i)<.97) continue;
    point.fromBufferAttribute(position,i).applyMatrix4(skin.bindMatrix).applyMatrix4(skin.skeleton.boneInverses[joint]);
    oriented.copy(point).applyEuler(rotation);
    const score=axis==='palm' ? -point.distanceToSquared(neutralPalm) : oriented[axis]*direction;
    if(score>best) { best=score;contact.copy(point); }
  }
  actor.handSurfaces.set(key,contact);
  return contact;
}

// Target positions are expressed in metres relative to the foot marker.
export function reach(actor, side, x, y, z, pitch, yaw = 0, roll = 0, contact = neutralPalm) {
  const sign = side === 'Left' ? 1 : -1;
  point.copy(contact).multiplyScalar(actor.pivot.scale.y)
    .applyEuler(euler.set(pitch, yaw, roll)).negate();
  point.x += x; point.y += y; point.z += z;
  solve(actor, side+'Arm', side+'ForeArm', side+'Hand', point, pole.set(sign*.75, -.85, -.55));
  orient(actor, side+'Hand', pitch, yaw, roll);
}

export function toolAt(actor, x, y, z, pitch = 0, yaw = 0, roll = 0, prop = actor.tool) {
  prop.position.set(x, y, z);
  prop.rotation.set(pitch, yaw, roll, 'YXZ');
}

export function grip(actor, side, x, y, z, pitch, yaw = 0, roll = 0, prop = actor.tool) {
  point.set(x,y,z).applyQuaternion(prop.quaternion).add(prop.position);
  reach(actor, side, point.x, point.y, point.z, pitch, yaw, roll);
}
