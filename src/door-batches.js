import * as T from 'three';
import { doorHead, shadowBoxes } from './cutaway-shadows.js';
import { frameParts, pairedLeaf, suiteLeaf } from './door-joinery.js';

function grain(){
  const n=128,rgba=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const t=x+.95*Math.sin(y*.052+x*.087)+.35*Math.sin(y*.092+x*.18);
    const v=238+5*Math.sin(1.22*t)+7*Math.sin(.74*t)+4*Math.cos(t*3.1+y*.12);
    rgba.set([v,v,v,255],(y*n+x)*4);
  }
  const map=new T.DataTexture(rgba,n,n);
  map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
  return map;
}

// Groups parts by material, including all the moving leaves. Each pivot
// rewrites only its own slots. No scene objects are rebuilt during play.
export function doorBatches(architecture){
  const geometry=new T.BoxGeometry();
  const types={
    solid:{name:'Door frames and rails',roughness:.61},
    timber:{name:'Guest suite doors',roughness:.47,map:grain()},
    glass:{name:'Entrance and service glazing',roughness:.16,metalness:.12,transparent:true,opacity:.36,depthWrite:false},
    brass:{name:'Door hardware',roughness:.27,metalness:.73},
    round:{name:'Door viewers',roughness:.31,metalness:.49},
    shadow:{name:'Cutaway door tops'},
  };
  const groups=new Map();
  const part=new T.Object3D(),hinge=new T.Object3D(),world=new T.Matrix4();
  function mount(pieces,x,z,yaw=0,direction=1,edge=0){
    const parts=pieces.map(([u,y,v,w,h,d,color,key='solid'])=>{
      if(!groups.has(key))groups.set(key,{colors:[]});
      const group=groups.get(key);
      const index=group.colors.push(new T.Color(color))-1;
      part.position.set(direction*u,y,v+edge);
      part.scale.set(w,h,d);part.updateMatrix();
      return {group,index,local:part.matrix.clone()};
    });
    return angle=>{
      hinge.position.set(x,0,z);hinge.rotation.y=yaw+angle;
      hinge.updateMatrix();
      for(const {group,index,local} of parts){
        group.mesh.setMatrixAt(index,world.multiplyMatrices(hinge.matrix,local));
        group.dirty=true;
      }
    };
  }

  const frames=[];
  function fit(spec){
    const {x,z,vertical,kind,width,jamb}=spec;
    const yaw=vertical?-Math.PI/2:0;
    frames.push(mount(frameParts(spec),x,z,yaw));
    if(kind==='pocket')return;
    const suite=kind==='suite';
    const radius=width/2-jamb-.005;
    const span=suite?radius*2-.004:radius-.004;
    const pieces=suite?suiteLeaf(span):pairedLeaf(spec,span);
    // One silhouette per opaque panel for the shadow pass. Its motion is
    // identical to the detailed visible joinery at every height.
    if(suite)pieces.push([span/2,(doorHead+.022)/2,0,span,doorHead-.034,.052,'#ffffff','shadow']);
    // Hinge pins sit at the face. Open onto the apron at receiving and
    // into the lobby at the hall, clear of the bell cart's turning circle.
    const sign=kind==='loading'||kind==='hall'?-1:1,edge=.028*sign;
    const leaves=(suite?[1]:[1,-1]).map(direction=>{
      const px=vertical?x+edge:x-direction*radius;
      const pz=vertical?z-direction*radius:z-edge;
      const move=mount(pieces,px,pz,yaw,direction,edge);
      return angle=>move(angle*direction*sign);
    });
    return angle=>{for(const move of leaves)move(angle);};
  }

  function flush(){
    for(const group of groups.values())if(group.dirty){
      group.mesh.instanceMatrix.needsUpdate=true;
      group.mesh.boundingSphere=null;
      group.dirty=false;
    }
  }
  function build(){
    for(const [key,group] of groups){
      const {name,...surface}=types[key];
      const geo=key==='round'?new T.CylinderGeometry(.5,.5,1,12).rotateX(Math.PI/2):geometry;
      const n=group.colors.length;
      const mesh=key==='shadow'?shadowBoxes(n,name):new T.InstancedMesh(geo,new T.MeshStandardMaterial(surface),n);
      mesh.name=name;
      if(key!=='shadow'){
        group.colors.forEach((c,i)=>mesh.setColorAt(i,c));
        mesh.castShadow=key==='solid';mesh.receiveShadow=true;
      }
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      group.mesh=mesh;architecture.add(mesh);
    }
    for(const place of frames)place(0);
  }
  return {fit,build,flush};
}

// Only the exposed portion of a sliding panel is visible in the cutaway.
// Store closed/partial panels in contiguous slots and omit retracted ones.
export function pocketDoors(architecture,openings){
  const pane=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({
    color:'#c7d9cd',roughness:.42,transparent:true,opacity:.86,depthWrite:false,
  }),openings.length);
  const edge=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({
    color:'#bda47d',roughness:.33,metalness:.56,
  }),openings.length*2);
  pane.name='Frosted bathroom pocket doors';edge.name='Bathroom pocket door pulls';
  pane.receiveShadow=true;
  architecture.add(pane,edge);
  const part=new T.Object3D();
  function put(batch,x,y,z,w,h,d){
    part.position.set(x,y,z);part.scale.set(w,h,d);part.updateMatrix();
    batch.setMatrixAt(batch.count++,part.matrix);
  }
  return slides=>{
    pane.count=edge.count=0;
    for(const [i,{x,z,width,jamb}] of openings.entries()){
      const clear=width-jamb*2;
      const start=z+clear/2,span=slides[i]*clear;
      if(span<.001)continue;
      const leading=Math.min(span,.027);
      if(span>leading)put(pane,x,1.073,start-(span-leading)/2,.027,2.074,span-leading);
      put(edge,x,1.073,start-span+leading/2,.041,2.074,leading);
      if(span>=.114)put(edge,x,1.01,start-span+.075,.053,.155,.049);
    }
    for(const mesh of [pane,edge]){
      mesh.instanceMatrix.needsUpdate=true;mesh.boundingSphere=null;
    }
  };
}
