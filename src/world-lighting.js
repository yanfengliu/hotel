import * as T from 'three';
import { softwareWebGL } from './render-profile.js';
import { rooms } from './layout.js';
import { getSuiteLayout } from './suite-design.js';

// Optimize Three.js point-light shading for multi-room interiors at night:
// 1) Avoid 11x loop unrolling when point lights cast no shadows (shrinks night
//    fragment shaders ~8x, speeding up dusk compile and lowering GPU register pressure).
// 2) Early-out when a point light's intensity is 0 (vacant/sleeping suite) or
//    when the fragment lies outside the light's cutoff radius (all outdoor pixels
//    and distant rooms), skipping expensive GGX BRDF ALU with identical output.
let patchedPointLightChunk = false;
function patchPointLightCulling() {
  if (patchedPointLightChunk) return;
  const original = T.ShaderChunk.lights_fragment_begin;
  const startMarker = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )';
  const endMarker = '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )';
  const s = original.indexOf(startMarker);
  const e = original.indexOf(endMarker);
  if (s === -1 || e === -1) return;
  const replacement = `#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		if ( directLight.visible ) {
			RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		}
	}
	#pragma unroll_loop_end
	#else
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		if ( dot( pointLight.color, vec3( 1.0 ) ) <= 0.0 ) continue;
		vec3 _jplVec = pointLight.position - geometryPosition;
		if ( pointLight.distance > 0.0 && dot( _jplVec, _jplVec ) >= pointLight.distance * pointLight.distance ) continue;
		getPointLightInfo( pointLight, geometryPosition, directLight );
		if ( directLight.visible ) {
			RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		}
	}
	#endif
#endif
`;
  T.ShaderChunk.lights_fragment_begin = original.slice(0, s) + replacement + original.slice(e);
  patchedPointLightChunk = true;
}
patchPointLightCulling();

// Elevation of the sun controls direct light, skylight, and cozy interior warmth.
// Night shifts into deep moonlit slate-indigo so warm interior pools glow like a miniature diorama.
const atmosphere = [
  [-0.20, '#8ba8d8', '#7488aa', '#3f4752', '#202e3c', 0.30, 0.48],
  [-0.07, '#c7a4be', '#8d96b8', '#686470', '#4f5a6b', 0.28, 0.72],
  [ 0.03, '#ff985a', '#bcb5c9', '#a3897f', '#a7958b', 0.96, 1.04],
  [ 0.17, '#ffc27e', '#cfd2dc', '#baa08a', '#b4a895', 2.72, 1.02],
  [ 0.49, '#ffda9e', '#cfdcee', '#bfa88c', '#b5bcab', 4.42, 1.04],
  [ 0.90, '#ffeed1', '#dce8f6', '#c5b699', '#b5c2ad', 3.75, 1.25],
].map(([height, sun, sky, ground, horizon, key, fill]) => ({
  height,
  sun: new T.Color(sun),
  sky: new T.Color(sky),
  ground: new T.Color(ground),
  horizon: new T.Color(horizon),
  key,
  fill,
}));

function makeFalloff() {
  const size = 64, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const radial = Math.hypot((2 * x + 1) / size - 1, (2 * y + 1) / size - 1);
    const k = (y * size + x) * 4;
    pixels[k] = pixels[k + 1] = pixels[k + 2] = 255;
    pixels[k + 3] = Math.round(255 * Math.exp(-4 * radial * radial) * (1 - T.MathUtils.smoothstep(radial, 0.62, 1)));
  }
  const map = new T.DataTexture(pixels, size, size);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Lightweight procedural studio/sky PMREM environment so brass, glass, water,
// porcelain and lacquered vehicles catch realistic sky and warm bounce reflections.
function buildProceduralEnvironment(renderer) {
  if (!renderer?.capabilities || typeof renderer.getRenderTarget !== 'function') return null;
  try {
    const pmrem = new T.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envScene = new T.Scene();
    envScene.background = new T.Color('#c8d4df');
    const domeGeo = new T.SphereGeometry(20, 24, 16);
    const pos = domeGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const zenith = new T.Color('#9ec0e0');
    const horizon = new T.Color('#f4e7d2');
    const ground = new T.Color('#7a7d6c');
    const c = new T.Color();
    for (let i = 0; i < pos.count; i++) {
      const ny = pos.getY(i) / 20;
      if (ny >= 0) c.lerpColors(horizon, zenith, Math.pow(ny, 0.65));
      else c.lerpColors(horizon, ground, Math.min(1, -ny * 1.6));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    domeGeo.setAttribute('color', new T.BufferAttribute(colors, 3));
    const dome = new T.Mesh(domeGeo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide }));
    // Add a warm sun bounce disc and cool skylight fill panel for crisp specular highlights.
    const sunDisc = new T.Mesh(new T.SphereGeometry(2.1, 12, 12), new T.MeshBasicMaterial({ color: new T.Color(12,9,6) }));
    sunDisc.position.set(-10, 12, 7);
    const warmBounce = new T.Mesh(new T.PlaneGeometry(5, 9), new T.MeshBasicMaterial({ color: new T.Color(3.6,2.75,1.85), side: T.DoubleSide }));
    warmBounce.position.set(8, 3, -9);
    warmBounce.lookAt(0, 0, 0);
    envScene.add(dome, sunDisc, warmBounce);
    const rt = pmrem.fromScene(envScene, 0.04);
    domeGeo.dispose(); dome.material.dispose();
    sunDisc.geometry.dispose(); sunDisc.material.dispose();
    warmBounce.geometry.dispose(); warmBounce.material.dispose();
    pmrem.dispose();
    return rt;
  } catch {
    return null;
  }
}

export function createHotelLighting(scene, renderer) {
  const software=softwareWebGL(renderer);
  const sky = new T.HemisphereLight(), sunlight = new T.DirectionalLight();
  sky.name = 'Sky and ground bounce';
  sunlight.name = 'Directional daylight';
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.setScalar(software ? 1280 : 2048);
  Object.assign(sunlight.shadow.camera, { left: -29, right: 29, top: 29, bottom: -29, near: 0.2, far: 120 });
  sunlight.shadow.bias = -0.0002;
  sunlight.shadow.normalBias = 0.025;
  sunlight.shadow.radius = 1.65;
  scene.background ??= new T.Color();
  scene.fog = new T.Fog(scene.background, 96, 174);
  scene.add(sky, sunlight);

  const envRT = software ? null : buildProceduralEnvironment(renderer);
  if (envRT) {
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.36;
  }

  const fixtures = new T.Group();
  fixtures.name = 'Evening fixtures';
  scene.add(fixtures);
  const points = [];
  const suiteLamps = new Map();
  function light(name, x, y, z, power, range, color, decay = 2, roomId = null) {
    const lamp = new T.PointLight(color, 0, range, decay);
    lamp.name = name;
    lamp.position.set(x, y, z);
    fixtures.add(lamp);
    const rec = { lamp, power, roomId };
    points.push(rec);
    return rec;
  }
  const map = makeFalloff();
  const glow = new T.SpriteMaterial({ map, color: '#ffd5a0', depthWrite: false, transparent: true, blending: T.AdditiveBlending });
  function bulb(x, y, z, size, mat = glow) {
    const sprite = new T.Sprite(mat);
    sprite.scale.set(size, size, 1);
    sprite.position.set(x, y, z);
    fixtures.add(sprite);
    return sprite;
  }

  // Translucent linen sleeves follow each nightstand shade. Individual suite shades
  // scale to 0 when a suite is vacant or its resident is asleep.
  const linen = new T.MeshBasicMaterial({ color: '#ffc78a', transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  const shade = new T.CylinderGeometry(0.108, 0.125, 0.131, 18);
  const shades = new T.InstancedMesh(shade, linen, rooms.length);
  shades.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const placement = new T.Object3D();
  shades.name = 'Lit linen shades';
  fixtures.add(shades);

  rooms.forEach((room, i) => {
    const { lamp } = getSuiteLayout(room);
    const z = lamp.z - 0.035, bulbHeight = 0.845;
    // Tighter range (4.15 m) keeps warm suite light inside each 4 m suite rather than bleeding through walls.
    const rec = light('Bedside ' + room.id, lamp.x, bulbHeight, z, 3.15, 4.15, '#ffd096', 1.28, room.id);
    const sp = bulb(lamp.x, bulbHeight, z, 0.56);
    placement.position.set(lamp.x, bulbHeight, z);
    placement.scale.set(1, 1, 1.292);
    placement.updateMatrix();
    const onMatrix = placement.matrix.clone();
    placement.scale.set(0, 0, 0);
    placement.updateMatrix();
    const offMatrix = placement.matrix.clone();
    shades.setMatrixAt(i, onMatrix);
    suiteLamps.set(room.id, { index: i, rec, sprite: sp, onMatrix, offMatrix, lit: true });
  });

  light('Dining room', -11.3, 3.60, 3.25, 52, 14.0, '#ffce96');
  light('Reception', 1.90, 3.45, 2.2, 40, 13.2, '#ffe0af');
  light('Lounge', 11.65, 3.15, 4.1, 30, 11.0, '#ffcf98');

  // Batch architectural spill pools into 2 InstancedMeshes (warm + kitchen/laundry)
  // instead of 8 separate draw calls.
  const spill = new T.MeshBasicMaterial({ map, color: '#efbd84', transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  const interiorPoolMat = new T.MeshBasicMaterial({ map, color: '#f4c78d', transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  const kitchenPoolMat = new T.MeshBasicMaterial({ map, color: '#ffecd0', transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  const paving = new T.PlaneGeometry();
  const warmSpecs = [
    [-12, 0.022, -3.85, 5.2, 2.3],
    [-4, 0.022, -3.85, 5.2, 2.3],
    [4, 0.022, -3.85, 5.2, 2.3],
    [12, 0.022, -3.85, 5.2, 2.3],
    [0, 0.088, 8.35, 3.4, 2.2],
    [13.45, 0.082, 4.15, 2.8, 2.6],
  ];
  const warmPools = new T.InstancedMesh(paving, interiorPoolMat, warmSpecs.length);
  warmPools.name = 'Warm architectural glow pools';
  warmSpecs.forEach(([x, y, z, w, l], i) => {
    placement.position.set(x, y, z);
    placement.rotation.set(-Math.PI / 2, 0, 0);
    placement.scale.set(w, l, 1);
    placement.updateMatrix();
    warmPools.setMatrixAt(i, placement.matrix);
  });
  const taskSpecs = [
    [-13.1, 0.036, -1.0, 5.4, 3.2],
    [12.6, 0.036, -0.85, 6.2, 3.0],
  ];
  const taskPools = new T.InstancedMesh(paving, kitchenPoolMat, taskSpecs.length);
  taskPools.name = 'Service glow pools';
  taskSpecs.forEach(([x, y, z, w, l], i) => {
    placement.position.set(x, y, z);
    placement.rotation.set(-Math.PI / 2, 0, 0);
    placement.scale.set(w, l, 1);
    placement.updateMatrix();
    taskPools.setMatrixAt(i, placement.matrix);
  });
  placement.rotation.set(0, 0, 0);
  for (const cx of [-12, -4, 4, 12]) bulb(cx, 1.02, -2.65, 0.34);
  bulb(0, 2.34, 8.20, 0.72);
  bulb(13.68, 1.62, 3.85, 0.58);
  bulb(-7.23, 1.05, -1.90, 0.65);
  fixtures.add(warmPools, taskPools);

  const glazing = linen.clone();
  glazing.polygonOffset = true;
  glazing.polygonOffsetFactor = -1;
  glazing.polygonOffsetUnits = -1;
  let pools, lanterns, glass;
  function fitStreetLamps(models) {
    if (!models.length) return;
    const source = models[0].getObjectByName('lantern-body').geometry;
    const { position, color } = source.attributes;
    const panes = [], bounds = new T.Box3(), point = new T.Vector3();
    for (let i = 0; i < source.index.count; i += 3) {
      const a = source.index.getX(i);
      if (color.getX(a) < 0.25) continue;
      for (let j = 0; j < 3; j++) {
        const k = source.index.getX(i + j);
        panes.push(k);
        bounds.expandByPoint(point.fromBufferAttribute(position, k));
      }
    }
    glass = new T.BufferGeometry();
    glass.setAttribute('position', position);
    glass.setIndex(panes);
    lanterns = new T.InstancedMesh(glass, glazing, models.length);
    lanterns.name = 'Lit street lanterns';
    pools = new T.InstancedMesh(paving, spill, models.length);
    pools.name = 'Streetlight pools';
    fixtures.add(lanterns, pools);
    const center = bounds.getCenter(new T.Vector3());
    models.forEach((model, i) => {
      const mesh = model.getObjectByName('lantern-body');
      mesh.updateWorldMatrix(true, false);
      lanterns.setMatrixAt(i, mesh.matrixWorld);
      point.copy(center).applyMatrix4(mesh.matrixWorld);
      bulb(point.x, point.y, point.z, 1.08);
      placement.position.set(point.x, 0.031, point.z);
      placement.scale.set(5.45, 3.30, 1);
      placement.rotation.set(-Math.PI / 2, 0, 0);
      placement.updateMatrix();
      pools.setMatrixAt(i, placement.matrix);
    });
  }

  const latitude = T.MathUtils.degToRad(43), declination = T.MathUtils.degToRad(14);
  const cosLat = Math.cos(latitude), sinLat = Math.sin(latitude);
  const cosDec = Math.cos(declination), sinDec = Math.sin(declination);
  let previousMinute = null;
  let lastOn = 0;

  const roomById = new Map();
  const agentById = new Map();
  const litRooms = new Set();
  // The front windows face a little east of south. Rotate the whole solar
  // path so early sun reaches the breakfast tables through the glazing.
  const vertical = new T.Vector3(0, 1, 0);

  function suiteShouldBeLit(roomId, snapshot) {
    if (!snapshot) return true;
    const room = roomById.get(roomId);
    if (!room) return true;
    // Active housekeeping turns on room lights while cleaning.
    if (room.status === 'cleaning') return true;
    // Unoccupied rooms keep lamps off to conserve energy and clarify occupancy at night.
    if (room.status !== 'occupied') return false;
    const resident = agentById.get(room.guestId);
    // Resident in town or asleep turns the bedside lamp off.
    if (!resident || resident.pose === 'sleep') return false;
    // Only illuminate the room while the resident is actually inside the suite or at its threshold.
    const inSuite =
      (resident.station && resident.station.startsWith('room' + roomId)) ||
      (resident.destination && resident.destination.startsWith('room' + roomId) && resident.z < -4.2);
    return Boolean(inSuite);
  }

  function setTime(minute, snapshot = null) {
    const hour = T.MathUtils.euclideanModulo(minute, 1440) / 60, angle = (hour - 12.6) * Math.PI / 12;
    const cosHour = Math.cos(angle), height = sinLat * sinDec + cosLat * cosDec * cosHour;
    const on = 1 - T.MathUtils.smoothstep(height, 0.015, 0.40);
    lastOn = on;

    if (minute !== previousMinute) {
      previousMinute = minute;
      let i = 1;
      while (i < atmosphere.length - 1 && height > atmosphere[i].height) i++;
      const a = atmosphere[i - 1], b = atmosphere[i], t = T.MathUtils.smoothstep(height, a.height, b.height);
      const mix = T.MathUtils.lerp;
      sunlight.color.lerpColors(a.sun, b.sun, t);
      sunlight.intensity = mix(a.key, b.key, t);
      sky.color.lerpColors(a.sky, b.sky, t);
      sky.groundColor.lerpColors(a.ground, b.ground, t);
      sky.intensity = mix(a.fill, b.fill, t);
      scene.background.lerpColors(a.horizon, b.horizon, t);
      scene.fog.color.copy(scene.background);
      const night = 1 - T.MathUtils.smoothstep(height, -0.20, 0.02);
      sunlight.position.set(
        cosDec * Math.sin(angle),
        Math.max(0.095, height) + night * 0.46,
        sinLat * cosDec * cosHour - cosLat * sinDec,
      ).applyAxisAngle(vertical, .54).normalize().multiplyScalar(55);
      renderer.toneMappingExposure = 1.11 - 0.07 * night;
      if (envRT) scene.environmentIntensity = mix(0.44, 0.14, night);
      // Replace the diffuse energy of the environment with sky bounce.
      if (software) sky.intensity += mix(1.10, 0.32, night);
    }

    fixtures.visible = on > 0.001;
    let kitchenActive = !snapshot;
    let laundryActive = !snapshot || Boolean(snapshot.stock?.laundryStage);
    if (fixtures.visible && snapshot) {
      roomById.clear();
      for (const r of snapshot.rooms || []) roomById.set(r.id, r);
      agentById.clear();
      for (const a of snapshot.agents || []) {
        agentById.set(a.id, a);
        if (!kitchenActive && (a.role === 'Chef' || a.role === 'Porter' || a.role === 'Server') && a.x < -10 && a.z < 1) kitchenActive = true;
        if (!laundryActive && a.role === 'Housekeeper') laundryActive = true;
      }
    }
    const tod = T.MathUtils.euclideanModulo(minute, 1440);
    const diningClosed = snapshot && (tod < 405 || tod >= 1390);

    litRooms.clear();
    let shadesChanged = false;
    for (const { lamp, power, roomId } of points) {
      if (roomId) {
        const lit = fixtures.visible ? suiteShouldBeLit(roomId, snapshot) : false;
        if (lit || on < 0.5) litRooms.add(roomId);
        lamp.intensity = lit ? power * on : 0;
        const entry = suiteLamps.get(roomId);
        if (entry) {
          entry.sprite.visible = lit;
          if (entry.lit !== lit) {
            entry.lit = lit;
            shades.setMatrixAt(entry.index, lit ? entry.onMatrix : entry.offMatrix);
            shadesChanged = true;
          }
        }
      } else if (lamp.name === 'Dining room') {
        lamp.intensity = power * on * (diningClosed ? 0.28 : 1.0);
      } else if (lamp.name === 'Lounge') {
        lamp.intensity = power * on * (diningClosed ? 0.58 : 1.0);
      } else {
        lamp.intensity = power * on;
      }
    }
    if (shadesChanged) shades.instanceMatrix.needsUpdate = true;
    if (fixtures.visible) {
      glow.opacity = 0.58 * on;
      linen.opacity = 0.78 * on;
      glazing.opacity = 0.78 * on;
      spill.opacity = 0.52 * on;
      interiorPoolMat.opacity = 0.24 * on;
      kitchenPoolMat.opacity = (kitchenActive || laundryActive ? 0.28 : 0.08) * on;
    }
  }

  setTime(490);
  return {
    setTime,
    litRooms,
    fitStreetLamps,
    eveningFactor: () => lastOn,
    dispose() {
      fixtures.removeFromParent();
      sunlight.removeFromParent();
      sky.removeFromParent();
      if (envRT) { scene.environment = null; envRT.dispose(); }
      map.dispose(); glow.dispose(); linen.dispose(); spill.dispose();
      interiorPoolMat.dispose(); kitchenPoolMat.dispose();
      shade.dispose(); paving.dispose(); warmPools.dispose(); taskPools.dispose();
      shades.dispose(); pools?.dispose(); glass?.dispose(); glazing.dispose(); lanterns?.dispose();
      sunlight.shadow.dispose();
    },
  };
}
