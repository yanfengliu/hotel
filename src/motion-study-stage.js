import * as T from 'three';
import { actorElevation, groundHeight } from './actor-floor.js';
import { makeModel, releaseModel } from './assets.js';

export function makeStage(floorMap) {
  const scene = new T.Scene();
  scene.background = new T.Color('#ebe6d7');
  scene.fog = new T.FogExp2('#ebe6d7', .035);
  scene.add(new T.HemisphereLight('#fff8e8', '#c1c3bc', 1.85));
  const light = new T.DirectionalLight('#fff2cf', 2.3);
  light.position.set(-3, 6, 4);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  Object.assign(light.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
  light.shadow.normalBias = .008;
  light.shadow.bias = -.00015;
  scene.add(light);
  const ground = new T.Mesh(new T.PlaneGeometry(150, 150), new T.MeshStandardMaterial({
    map: floorMap, color: '#d0cbb8', roughness: .92,
  }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  return { scene, ground, light };
}

export function showSample(stage, sample) {
  if (stage.actor) releaseModel(stage.actor);
  stage.display?.removeFromParent();
  const { person, props } = sample;
  const display = new T.Group();
  display.rotation.y = -person.facing;
  for (const p of props) {
    const model = makeModel(p.id, p);
    model.position.set(p.x - person.x, p.y || .032, p.z - person.z);
    model.rotation.y = p.ry;
    display.add(model);
  }
  const actor = makeModel(person.model, { height: 1.66 + (person.id.length % 4) * .023 });
  actor.rotation.y = person.facing;
  actor.position.y = actorElevation(person);
  stage.ground.position.y = groundHeight(person.x, person.z);
  display.add(actor);
  stage.scene.add(display);
  Object.assign(stage, { actor, display, person });
}
