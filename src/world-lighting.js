import * as T from 'three';
import { rooms } from './layout.js';
import { getSuiteLayout } from './suite-design.js';

// Elevation of the sun controls both the warm direct light and the scattered skylight.
// Colors are converted to linear light before interpolation.
const atmosphere=[
  [-.20,'#aec5e5','#adbbd1','#747779','#344956',.38,.79],
  [-.07,'#d3b7c9','#abaec8','#928a91','#727c88',.29,.92],
  [ .03,'#ffa26d','#c0bccb','#ad9389','#ae9e96',.88,1.09],
  [ .17,'#ffc68b','#d1d3dc','#bca28d','#b5aa98',1.65,1.20],
  [ .49,'#ffe0b2','#dde5ee','#b8ac95','#b5bcab',2.12,1.27],
  [ .90,'#fff0d5','#e7eef5','#bbb399','#b5c2ad',2.48,1.39],
].map(([height,sun,sky,ground,horizon,key,fill])=>({
  height,sun:new T.Color(sun),sky:new T.Color(sky),ground:new T.Color(ground),
  horizon:new T.Color(horizon),key,fill,
}));

function makeFalloff() {
  const size=64,pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const radial=Math.hypot((2*x+1)/size-1,(2*y+1)/size-1);
    const k=(y*size+x)*4;
    pixels[k]=pixels[k+1]=pixels[k+2]=255;
    pixels[k+3]=Math.round(255*Math.exp(-4*radial*radial)*(1-T.MathUtils.smoothstep(radial,.62,1)));
  }
  const map=new T.DataTexture(pixels,size,size);
  map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
}

export function createHotelLighting(scene,renderer) {
  const sky=new T.HemisphereLight(),sunlight=new T.DirectionalLight();
  sky.name='Sky and ground bounce';sunlight.name='Directional daylight';
  sunlight.castShadow=true;sunlight.shadow.mapSize.set(2048,2048);
  Object.assign(sunlight.shadow.camera,{left:-32,right:32,top:30,bottom:-30,near:.2,far:120});
  sunlight.shadow.bias=-.0002;sunlight.shadow.normalBias=.025;sunlight.shadow.radius=2.2;
  scene.background??=new T.Color();
  scene.fog=new T.Fog(scene.background,96,174);
  scene.add(sky,sunlight);

  const fixtures=new T.Group();fixtures.name='Evening fixtures';scene.add(fixtures);
  const points=[];
  function light(name,x,y,z,power,range,color,decay=2) {
    const lamp=new T.PointLight(color,0,range,decay);lamp.name=name;lamp.position.set(x,y,z);
    fixtures.add(lamp);points.push({lamp,power});
  }
  const map=makeFalloff();
  const glow=new T.SpriteMaterial({map,color:'#ffd5a0',depthWrite:false,transparent:true,blending:T.AdditiveBlending});
  function bulb(x,y,z,size) {
    const sprite=new T.Sprite(glow);sprite.scale.set(size,size,1);sprite.position.set(x,y,z);fixtures.add(sprite);
  }

  // The shade is part of a baked nightstand mesh. A translucent linen sleeve
  // follows its tapered drum and leaves the brass cap, rim and stem visible.
  const linen=new T.MeshBasicMaterial({color:'#ffc78a',transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const shade=new T.CylinderGeometry(.108,.125,.131,18);
  const shades=new T.InstancedMesh(shade,linen,rooms.length);
  const placement=new T.Object3D();shades.name='Lit linen shades';fixtures.add(shades);
  rooms.forEach((room,i)=>{
    const {lamp}=getSuiteLayout(room);
    // Props stand 32 mm above the cutaway floor; the socket sits just behind center.
    const z=lamp.z-.035,bulbHeight=.845;
    light('Bedside '+room.id,lamp.x,bulbHeight,z,2.90,5.45,'#ffd098',1.12);
    bulb(lamp.x,bulbHeight,z,.56);
    placement.position.set(lamp.x,bulbHeight,z);placement.scale.set(1,1,1.292);
    placement.updateMatrix();shades.setMatrixAt(i,placement.matrix);
  });
  light('Dining room',-11.3,3.60,3.25,49,13.6,'#ffce98');
  light('Reception',1.90,3.45,2.2,37,12.8,'#ffe0af');
  light('Lounge',11.65,3.15,4.1,27,10.6,'#ffcf98');

  // Reuse the four amber panes of the installed publisher lantern. Their
  // vertices and center follow the pole's placement, rotation and scale.
  const spill=new T.MeshBasicMaterial({map,color:'#efbd84',transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const glazing=linen.clone();
  glazing.polygonOffset=true;glazing.polygonOffsetFactor=-1;glazing.polygonOffsetUnits=-1;
  const paving=new T.PlaneGeometry();
  let pools,lanterns,glass;
  function fitStreetLamps(models) {
    if (!models.length) return;
    const source=models[0].getObjectByName('lantern-body').geometry;
    const {position,color}=source.attributes;
    const panes=[],bounds=new T.Box3(),point=new T.Vector3();
    for (let i=0;i<source.index.count;i+=3) {
      const a=source.index.getX(i);
      // The original uses warm amber for glazing and dark iron for the frame.
      if(color.getX(a)<.25) continue;
      for(let j=0;j<3;j++) {
        const k=source.index.getX(i+j);panes.push(k);bounds.expandByPoint(point.fromBufferAttribute(position,k));
      }
    }
    glass=new T.BufferGeometry();glass.setAttribute('position',position);glass.setIndex(panes);
    lanterns=new T.InstancedMesh(glass,glazing,models.length);lanterns.name='Lit street lanterns';
    pools=new T.InstancedMesh(paving,spill,models.length);pools.name='Streetlight pools';fixtures.add(lanterns,pools);
    const center=bounds.getCenter(new T.Vector3());
    models.forEach((model,i)=>{
      const mesh=model.getObjectByName('lantern-body');
      mesh.updateWorldMatrix(true,false);lanterns.setMatrixAt(i,mesh.matrixWorld);
      point.copy(center).applyMatrix4(mesh.matrixWorld);
      bulb(point.x,point.y,point.z,1.04);
      placement.position.set(point.x,.031,point.z);placement.scale.set(5.15,3.10,1);
      placement.rotation.set(-Math.PI/2,0,0);placement.updateMatrix();pools.setMatrixAt(i,placement.matrix);
    });
  }

  const latitude=T.MathUtils.degToRad(43),declination=T.MathUtils.degToRad(14);
  const cosLat=Math.cos(latitude),sinLat=Math.sin(latitude);
  const cosDec=Math.cos(declination),sinDec=Math.sin(declination);
  let previous=null;
  function setTime(minute) {
    if(minute===previous)return;
    previous=minute;
    const hour=T.MathUtils.euclideanModulo(minute,1440)/60,angle=(hour-12.6)*Math.PI/12;
    const cosHour=Math.cos(angle),height=sinLat*sinDec+cosLat*cosDec*cosHour;
    let i=1;while(i<atmosphere.length-1 && height>atmosphere[i].height)i++;
    const a=atmosphere[i-1],b=atmosphere[i],t=T.MathUtils.smoothstep(height,a.height,b.height);
    const mix=T.MathUtils.lerp;
    sunlight.color.lerpColors(a.sun,b.sun,t);sunlight.intensity=mix(a.key,b.key,t);
    sky.color.lerpColors(a.sky,b.sky,t);sky.groundColor.lerpColors(a.ground,b.ground,t);
    sky.intensity=mix(a.fill,b.fill,t);scene.background.lerpColors(a.horizon,b.horizon,t);
    scene.fog.color.copy(scene.background);
    const night=1-T.MathUtils.smoothstep(height,-.20,.02);
    sunlight.position.set(cosDec*Math.sin(angle),Math.max(.095,height)+night*.46,
      sinLat*cosDec*cosHour-cosLat*sinDec).normalize().multiplyScalar(55);
    renderer.toneMappingExposure=1.035+.04*night;

    const on=1-T.MathUtils.smoothstep(height,.015,.40);
    fixtures.visible=on>.001;
    for(const {lamp,power} of points)lamp.intensity=power*on;
    if(fixtures.visible){
      glow.opacity=.55*on;linen.opacity=.74*on;glazing.opacity=.74*on;spill.opacity=.48*on;
    }
  }
  setTime(490);
  return {setTime,fitStreetLamps,dispose(){
    fixtures.removeFromParent();sunlight.removeFromParent();sky.removeFromParent();
    map.dispose();glow.dispose();linen.dispose();spill.dispose();shade.dispose();paving.dispose();
    shades.dispose();pools?.dispose();glass?.dispose();glazing.dispose();lanterns?.dispose();sunlight.shadow.dispose();
  }};
}
