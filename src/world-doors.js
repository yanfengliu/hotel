import * as T from 'three';
import { doorHead, shadowBoxes } from './cutaway-shadows.js';
import { rooms } from './layout.js';

// Architectural door controller for Juniper House:
// 1. 8 Guest suite doors (with knock-before-open privacy for room service + cutaway shadow tops).
// 2. 8 Translucent frosted en-suite bathroom pocket doors (slide closed while washing up).
// 3. Glazed double lobby entrance doors (x = 0, z = 7.55).
// 4. Interior hall, service, laundry, and loading-dock doors.

function shouldOpenGuestDoor(room, agents) {
  const doorX = room.x - 0.72;
  const doorZ = -5.15;
  const roomKey = 'room' + room.id;
  return agents.some(a => {
    if (a.pose === 'sleep') return false;
    if (Math.abs(a.x - doorX) >= 0.76 || Math.abs(a.z - doorZ) >= 1.07) return false;
    // A server standing outside waiting for the guest to answer a room-service
    // knock must not trigger the locked bedroom door open prematurely.
    if (a.role === 'Server' && a.state === 'serve' && !a.moving && a.station === roomKey + 'Door') {
      return false;
    }
    return true;
  });
}

function shouldCloseBathDoor(room, agents) {
  const bathStation = 'room' + room.id + 'Bath';
  return agents.some(a => a.station === bathStation && !a.moving && a.state === 'washingUp');
}

export function makeGuestDoors(architecture) {
  // 1. Guest suite doors (8 doors x 5 parts: leaf, inset panel, cap, outer handle, inner handle).
  const parts = [
    [0.643, 0.50, 0, 1.265, 0.99, 0.073, '#8e6247'],
    [0.641, 0.34, 0.038, 1.10, 0.48, 0.019, '#a57953'],
    [0.643, 0.97, 0, 1.28, 0.062, 0.103, '#bd9770'],
    [1.12, 0.725, 0.068, 0.142, 0.045, 0.066, '#d1a753'],
    [1.12, 0.725, -0.068, 0.142, 0.045, 0.066, '#d1a753'],
  ];
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ roughness: 0.62, metalness: 0.06 }),
    rooms.length * parts.length,
  );
  mesh.name = 'Guest suite doors';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const upper = shadowBoxes(rooms.length, 'Cutaway door tops');
  upper.instanceMatrix.setUsage(T.DynamicDrawUsage);
  architecture.add(mesh, upper);

  // 2. Frosted en-suite pocket doors (8 translucent glass panes + 8 brass edge pulls).
  const frostedMat = new T.MeshStandardMaterial({
    color: '#c4d8cd', roughness: 0.24, metalness: 0.04, transparent: true, opacity: 0.66, depthWrite: false,
  });
  const pocketGlass = new T.InstancedMesh(new T.BoxGeometry(), frostedMat, rooms.length);
  pocketGlass.name = 'Frosted bathroom pocket doors';
  pocketGlass.receiveShadow = true;
  pocketGlass.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const pocketPull = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ color: '#c49d56', roughness: 0.32, metalness: 0.72 }),
    rooms.length,
  );
  pocketPull.name = 'Bathroom pocket door pulls';
  pocketPull.instanceMatrix.setUsage(T.DynamicDrawUsage);
  architecture.add(pocketGlass, pocketPull);

  // 3. Glazed double lobby entrance doors (x = 0, z = 7.55, span 1.86 m, low cutaway profile matching street sill).
  const lobbyFrameMat = new T.MeshStandardMaterial({ color: '#335247', roughness: 0.48, metalness: 0.08 });
  const lobbyGlassMat = new T.MeshStandardMaterial({
    color: '#d4e6de', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.42, depthWrite: false,
  });
  const lobbyBrassMat = new T.MeshStandardMaterial({ color: '#cfa758', roughness: 0.28, metalness: 0.80 });
  const lobbyDoors = [-1, 1].map(side => {
    const pivot = new T.Group();
    pivot.name = side < 0 ? 'Lobby entrance door west' : 'Lobby entrance door east';
    pivot.position.set(side * 0.92, 0, 7.55);
    const w = 0.90;
    const cx = -side * (w / 2);
    // Low architectural cutaway height (0.72 m) keeps the lobby foyer clear from street view while framing the entry.
    const bottomRail = new T.Mesh(new T.BoxGeometry(w, 0.20, 0.065), lobbyFrameMat);
    bottomRail.position.set(cx, 0.10, 0); bottomRail.castShadow = bottomRail.receiveShadow = true;
    const outerStile = new T.Mesh(new T.BoxGeometry(0.085, 0.72, 0.065), lobbyFrameMat);
    outerStile.position.set(-side * 0.042, 0.36, 0); outerStile.castShadow = true;
    const innerStile = new T.Mesh(new T.BoxGeometry(0.075, 0.72, 0.065), lobbyFrameMat);
    innerStile.position.set(-side * (w - 0.038), 0.36, 0); innerStile.castShadow = true;
    const pane = new T.Mesh(new T.BoxGeometry(w - 0.16, 0.50, 0.022), lobbyGlassMat);
    pane.position.set(cx, 0.45, 0);
    const kick = new T.Mesh(new T.BoxGeometry(w - 0.04, 0.09, 0.072), lobbyBrassMat);
    kick.position.set(cx, 0.05, 0);
    const bar = new T.Mesh(new T.BoxGeometry(w * 0.64, 0.036, 0.098), lobbyBrassMat);
    bar.position.set(cx, 0.66, 0);
    pivot.add(bottomRail, outerStile, innerStile, pane, kick, bar);
    architecture.add(pivot);
    return { side, pivot };
  });

  // 4. Interior architectural doors (hallway, service hall, laundry, loading dock).
  const interiorSpecs = [
    { id: 'hallDoor', x: -0.76, z: -2.55, cx: 0, cz: -2.55, width: 1.50, height: 0.92, axis: 'x', dir: -1, color: '#7e5942' },
    { id: 'serviceDoor', x: -12.03, z: -2.55, cx: -11.3, cz: -2.55, width: 1.44, height: 0.92, axis: 'x', dir: 1, color: '#6f7e72' },
    { id: 'laundryDoor', x: 8.50, z: -2.55, cx: 9.28, cz: -2.55, width: 1.50, height: 0.92, axis: 'x', dir: 1, color: '#6f7e72' },
    { id: 'loadingDoor', x: -16.0, z: -1.92, cx: -16.0, cz: -1.21, width: 1.40, height: 0.96, axis: 'z', dir: 1, color: '#586764' },
  ];
  const interiorDoors = interiorSpecs.map(spec => {
    const pivot = new T.Group();
    pivot.name = 'Interior door · ' + spec.id;
    pivot.position.set(spec.x, 0, spec.z);
    const mat = new T.MeshStandardMaterial({ color: spec.color, roughness: 0.66, metalness: 0.05 });
    const leaf = new T.Mesh(
      spec.axis === 'x'
        ? new T.BoxGeometry(spec.width, spec.height, 0.065)
        : new T.BoxGeometry(0.065, spec.height, spec.width),
      mat,
    );
    if (spec.axis === 'x') leaf.position.set(spec.width / 2, spec.height / 2, 0);
    else leaf.position.set(0, spec.height / 2, spec.width / 2);
    leaf.castShadow = leaf.receiveShadow = true;
    const handle = new T.Mesh(
      spec.axis === 'x' ? new T.BoxGeometry(0.13, 0.04, 0.11) : new T.BoxGeometry(0.11, 0.04, 0.13),
      lobbyBrassMat,
    );
    if (spec.axis === 'x') handle.position.set(spec.width - 0.16, 0.68, 0);
    else handle.position.set(0, 0.68, spec.width - 0.16);
    pivot.add(leaf, handle);
    architecture.add(pivot);
    return { ...spec, pivot, swing: 0 };
  });

  const hinge = new T.Object3D();
  const part = new T.Object3D();
  const swing = rooms.map(() => 0);
  const pocketSlide = rooms.map(() => 0);
  let lobbySwing = 0;

  function writeGuest(index) {
    const r = rooms[index];
    hinge.position.set(r.x - 1.36, 0, -5.15);
    hinge.rotation.set(0, swing[index], 0);
    hinge.updateMatrix();
    part.position.set(0.643, (1 + doorHead) / 2, 0);
    part.scale.set(1.265, doorHead - 1, 0.073);
    part.rotation.set(0, 0, 0);
    part.updateMatrix();
    upper.setMatrixAt(index, new T.Matrix4().multiplyMatrices(hinge.matrix, part.matrix));
    for (const [j, [x, y, z, w, h, l, color]] of parts.entries()) {
      part.position.set(x, y, z);
      part.scale.set(w, h, l);
      part.updateMatrix();
      const slot = index * parts.length + j;
      mesh.setMatrixAt(slot, new T.Matrix4().multiplyMatrices(hinge.matrix, part.matrix));
      mesh.setColorAt(slot, new T.Color(color));
    }
  }

  function writePocket(index) {
    const r = rooms[index];
    const zCenter = T.MathUtils.lerp(-5.91, -6.84, pocketSlide[index]);
    part.rotation.set(0, 0, 0);
    part.position.set(r.x + 0.96, 0.60, zCenter);
    part.scale.set(0.055, 1.18, 0.90);
    part.updateMatrix();
    pocketGlass.setMatrixAt(index, part.matrix);
    part.position.set(r.x + 0.91, 0.67, zCenter + 0.36);
    part.scale.set(0.044, 0.09, 0.12);
    part.updateMatrix();
    pocketPull.setMatrixAt(index, part.matrix);
  }

  rooms.forEach((_, index) => {
    writeGuest(index);
    writePocket(index);
  });
  mesh.computeBoundingSphere();
  pocketGlass.computeBoundingSphere();
  pocketPull.computeBoundingSphere();

  function updateDoors(agents, dt, firstFrame) {
    const list = agents || [];
    let guestDirty = false;
    let pocketDirty = false;
    for (const [i, r] of rooms.entries()) {
      const target = shouldOpenGuestDoor(r, list) ? 1.46 : 0;
      const next = firstFrame ? target : T.MathUtils.damp(swing[i], target, 11, dt);
      if (Math.abs(next - swing[i]) >= 0.0004) {
        swing[i] = next;
        writeGuest(i);
        guestDirty = true;
      }
      const closeBath = shouldCloseBathDoor(r, list) ? 1 : 0;
      const nextSlide = firstFrame ? closeBath : T.MathUtils.damp(pocketSlide[i], closeBath, 9, dt);
      if (Math.abs(nextSlide - pocketSlide[i]) >= 0.0004) {
        pocketSlide[i] = nextSlide;
        writePocket(i);
        pocketDirty = true;
      }
    }
    if (guestDirty) {
      mesh.instanceMatrix.needsUpdate = true;
      upper.instanceMatrix.needsUpdate = true;
    }
    if (pocketDirty) {
      pocketGlass.instanceMatrix.needsUpdate = true;
      pocketPull.instanceMatrix.needsUpdate = true;
    }

    // Lobby entrance double doors swing smoothly inward when someone crosses the threshold.
    const lobbyOpen = list.some(a => Math.abs(a.x) < 1.35 && Math.abs(a.z - 7.55) < 1.45);
    const nextLobby = firstFrame ? (lobbyOpen ? 1.28 : 0) : T.MathUtils.damp(lobbySwing, lobbyOpen ? 1.28 : 0, 10, dt);
    if (Math.abs(nextLobby - lobbySwing) >= 0.0004 || firstFrame) {
      lobbySwing = nextLobby;
      for (const { side, pivot } of lobbyDoors) {
        pivot.rotation.y = side * lobbySwing;
      }
    }

    // Interior & loading-dock doors.
    for (const door of interiorDoors) {
      const open = list.some(a =>
        door.axis === 'x'
          ? Math.abs(a.x - door.cx) < 0.95 && Math.abs(a.z - door.cz) < 1.15
          : Math.abs(a.x - door.cx) < 1.15 && Math.abs(a.z - door.cz) < 0.95
      );
      const target = open ? 1.42 * door.dir : 0;
      const next = firstFrame ? target : T.MathUtils.damp(door.swing, target, 11, dt);
      if (Math.abs(next - door.swing) >= 0.0004 || firstFrame) {
        door.swing = next;
        door.pivot.rotation.y = next;
      }
    }
  }

  updateDoors.state = () => ({
    guest: [...swing],
    pocket: [...pocketSlide],
    lobby: lobbySwing,
    interior: Object.fromEntries(interiorDoors.map(d => [d.id, d.swing])),
  });
  return updateDoors;
}
