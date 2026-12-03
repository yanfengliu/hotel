import * as T from 'three';
import { createArchitecture } from '../src/world-architecture.js';
import { createHotelLighting } from '../src/world-lighting.js';

// Isolate the real cutaway caster over a neutral floor. This lets the Chrome
// gate compare actual shadow-map pixels without depending on furniture colors.
export function sampleCutaway(){
  const renderer=new T.WebGLRenderer();
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),lighting=createHotelLighting(scene,renderer);
  const house=createArchitecture(scene),roof=house.getObjectByName('Cutaway roof and upper walls');
  scene.add(roof);
  // At low sun the drawn lower wall can intercept a ray before its cutaway
  // extension. Keep those real casters, hiding their colors to expose the probe floor.
  house.traverse(o=>{
    if(o.isMesh)for(const m of [].concat(o.material)){m.colorWrite=false;m.depthWrite=false;}
  });
  roof.renderOrder=-1;
  const floor=new T.Mesh(new T.PlaneGeometry(54,40),new T.MeshLambertMaterial({color:'#a9a39b'}));
  floor.position.y=.12;floor.receiveShadow=true;floor.rotation.x=-Math.PI/2;scene.add(floor);
  const camera=new T.OrthographicCamera(-24,24,16,-16,.1,60);
  camera.position.set(0,28,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const target=new T.WebGLRenderTarget(480,320);renderer.setRenderTarget(target);
  const sun=scene.getObjectByName('Directional daylight'),bytes=new Uint8Array(4);
  function sample(points,cast,existing=true){
    house.visible=existing;roof.castShadow=cast;renderer.render(scene,camera);
    return points.map(([x,z])=>{
      const p=new T.Vector3(x,floor.position.y,z).project(camera);
      renderer.readRenderTargetPixels(target,Math.floor((p.x+1)*240),Math.floor((p.y+1)*160),1,1,bytes);
      return bytes[0]+bytes[1]+bytes[2];
    });
  }
  const readings=[];
  for(const minute of [490,750,1125]){
    lighting.setTime(minute);
    const dir=sun.position,points=[[-13,-9],[0,-3.8],[12,-.7],[Math.sign(dir.x)*21,11]];
    if(minute===750){
      // Follow the same sun ray from mid-glazing and from the pier beside it.
      const drop=1.6-floor.position.y;
      const fromFacade=x=>[x-drop*dir.x/dir.y,7.55-drop*dir.z/dir.y];
      points.push(fromFacade(-13.5),fromFacade(-11.4));
    }
    readings.push({minute,covered:sample(points,true),existing:sample(points,false),open:sample(points,false,false)});
  }
  // With sunlight disabled the overhead geometry must neither paint over the
  // floor nor hide it in the camera depth buffer, even when drawn first.
  lighting.setTime(750);sun.intensity=0;
  roof.visible=true;const visible=sample([[0,0]],true)[0];
  roof.visible=false;const hidden=sample([[0,0]],false)[0];
  target.dispose();lighting.dispose();renderer.dispose();renderer.forceContextLoss();
  return {readings,visible,hidden};
}
