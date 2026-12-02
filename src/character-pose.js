import { Euler, MathUtils, Quaternion, Vector3 } from 'three';

const target = new Vector3(), axis = new Vector3(), bend = new Vector3();
const elbow = new Vector3(), direction = new Vector3(), rest = new Vector3();
const point = new Vector3(), pole = new Vector3(), inverse = new Quaternion();
const local = new Quaternion(), euler = new Euler();

export const sides = ['Right', 'Left'];

export function rotate(actor, name, x, y = 0, z = 0) {
  actor.bones.get(name)?.bone.rotation.set(x, y, z);
}

// Express a target and a preferred elbow/knee plane in the first bone's parent frame.
// The solution uses the original segment lengths, including the small off-axis offsets.
function solve(actor, upper, lower, end, goal, poleDirection) {
  const first = actor.bones.get(upper).bone, second = actor.bones.get(lower).bone;
  const tip = actor.bones.get(end).bone;
  first.parent.worldToLocal(actor.object.localToWorld(target.copy(goal))).sub(first.position);
  actor.object.getWorldQuaternion(local);
  first.parent.getWorldQuaternion(inverse).invert();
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
  bone.parent.getWorldQuaternion(inverse).invert();
  actor.object.getWorldQuaternion(local);
  bone.quaternion.copy(inverse).multiply(local).multiply(local.setFromEuler(euler.set(x, y, z)));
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

// Targets are contact points inside the palm, expressed in metres relative to the foot marker.
export function reach(actor, side, x, y, z, pitch, yaw = 0, roll = 0) {
  const sign = side === 'Left' ? 1 : -1;
  point.set(0, -.065, .007).multiplyScalar(actor.pivot.scale.y)
    .applyEuler(euler.set(pitch, yaw, roll)).negate();
  point.x += x; point.y += y; point.z += z;
  solve(actor, side+'Arm', side+'ForeArm', side+'Hand', point, pole.set(sign*.75, -.85, -.55));
  orient(actor, side+'Hand', pitch, yaw, roll);
}

export function toolAt(actor, x, y, z, pitch = 0, yaw = 0, roll = 0) {
  actor.tool.position.set(x, y, z);
  actor.tool.rotation.set(pitch, yaw, roll, 'YXZ');
}

export function grip(actor, side, x, y, z, pitch, yaw = 0, roll = 0) {
  point.set(x,y,z).applyQuaternion(actor.tool.quaternion).add(actor.tool.position);
  reach(actor, side, point.x, point.y, point.z, pitch, yaw, roll);
}
