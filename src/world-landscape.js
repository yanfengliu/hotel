import * as T from 'three';

const lawn = -.19;
const extent = 188;
const stream = x => -26.2 + 3.9*Math.sin(x*.063+.48) + .83*Math.sin(x*.17);
const streamWidth = x => 2.3 + .47*Math.sin(x*.14-.6);

function groundHeight(x,z) {
  const pastStream = T.MathUtils.smoothstep(stream(x)-z,3,21);
  const meadow = T.MathUtils.smoothstep(z,19,42);
  const waves = 1.5 + Math.sin(.087*x+.12*z)*.83 + Math.cos(.14*x-.08*z)*.62;
  return lawn + pastStream*waves*1.4 + meadow*waves*.43;
}

// Each column follows both banks, so the turf, shingle and water share edges.
function meadowMesh() {
  const vertices=[], colors=[], indices=[];
  const paint = new T.Color();
  let stride = 0;
  for (let x=-extent; x<=extent; x+=4) {
    const center = stream(x), width = streamWidth(x);
    const path = [
      [-extent,'#7e976c'],[-60,'#869d73'],[-49,'#789067'],[-40,'#84976d'],
      [center-width-3.2,'#829865'],[center-width-.42,'#93a472'],
      [center-width,'#aea687',lawn-.32],[center-width+.21,'#779f96',lawn-.47],
      [center-width+.70,'#669999',lawn-.47],[center+.48,'#568b8f',lawn-.47],
      [center+width-.3,'#71a19c',lawn-.47],[center+width,'#a8ac8c',lawn-.42],
      [center+width+.65,'#91a371'],[-17,'#91a575'],[-13.5,'#9cad7e'],
      [-5,'#96aa77'],[6,'#98ab78'],[17,'#96a779'],[22,'#9baa79'],
      [29,'#a0ac79'],[38,'#94a576'],[50,'#8c9e6d'],[extent,'#92a376']
    ];
    stride = path.length;
    for (const [z,color,y=groundHeight(x,z)] of path) {
      const i=vertices.length/3;
      vertices.push(x,y,z);
      paint.set(color).multiplyScalar(1+.033*Math.sin(x*.44+z*.22)+.04*Math.sin(x*.14-z*.21));
      colors.push(paint.r,paint.g,paint.b);
      if (i>=stride && i%stride) indices.push(i-stride-1,i-stride,i,i-stride-1,i,i-1);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const ground = new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true}));
  ground.receiveShadow=true;
  return ground;
}

// The lowest ring droops between branches. The stagger between tiers keeps the
// junipers legible in silhouette even against a similarly colored hillside.
function evergreenBough() {
  const positions=[];
  const vertex=(i,r,h)=>{
    const a=i*Math.PI/5, tip=i%2 ? .87 : 1;
    return [r*tip*Math.cos(a),h+(i%2 ? .07 : 0),r*tip*Math.sin(a)];
  };
  for (let i=0;i<10;i++) {
    const a=vertex(i,.52,.09), b=vertex(i+1,.52,.09);
    const c=vertex(i,.30,.58), d=vertex(i+1,.30,.58);
    positions.push(...a,...c,...b,...b,...c,...d,...c,0,1,0,...d,...b,0,0,0,...a);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createLandscape(architecture) {
  const terrain=meadowMesh();
  architecture.add(terrain);
  const geometries = {
    box: new T.BoxGeometry(), post: new T.CylinderGeometry(.39,.53,1,7),
    leaf: new T.IcosahedronGeometry(.5,0), bough: evergreenBough()
  };
  const pieces = new Map();
  const object = new T.Object3D();
  let seed=297;
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function add(kind,x,y,z,w,h,d,color,yaw=0,tilt=0) {
    object.position.set(x,y,z);
    object.rotation.set(0,yaw,tilt);
    object.scale.set(w,h,d);
    object.updateMatrix();
    if (!pieces.has(kind)) pieces.set(kind,[]);
    pieces.get(kind).push([object.matrix.clone(),new T.Color(color)]);
  }

  // Bridge landings lead to a gravel footpath through the trees on each bank.
  const bridgeX=9.5, bridgeZ=stream(bridgeX), bridgeHalf=streamWidth(bridgeX)+1.03;
  const probe=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  function path(points) {
    const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)));
    const steps=Math.ceil(curve.getLength()/.36), positions=[],indices=[];
    for(let i=0;i<=steps;i++) {
      const at=curve.getPointAt(i/steps), along=curve.getTangentAt(i/steps);
      for(const side of [-.47,.47]) {
        const x=at.x+side*along.z,z=at.z-side*along.x;
        probe.ray.origin.set(x,8,z);
        const surface=probe.intersectObject(terrain,false)[0].point.y;
        positions.push(x,surface+.019,z);
      }
      const j=i*2;
      if(i)indices.push(j-2,j,j-1,j,j+1,j-1);
    }
    const geometry=new T.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.computeVertexNormals();
    const footpath=new T.Mesh(geometry,new T.MeshLambertMaterial({color:'#bbaa87'}));
    footpath.receiveShadow=true;
    architecture.add(footpath);
  }
  path([[5,-14],[5,-15.8],[6.4,-17.15],[8.65,-17.8],[bridgeX,bridgeZ+bridgeHalf]]);
  path([[bridgeX,bridgeZ-bridgeHalf],[10,-27.5],[12.7,-30],[15,-32.1],[15.9,-35.7],[18,-40],[15,-44],[12,-47]]);
  for(let j=0;j<22;j++) {
    const z=bridgeZ-bridgeHalf+(j+.5)*bridgeHalf/11;
    add('box',bridgeX,.015,z,1.53,.13,bridgeHalf/11-.015,j%4?'#9d7853':'#b18a61');
  }
  for(const side of [-1,1]) {
    const x=bridgeX+side*.70;
    for(const d of [-1,-.5,0,.5,1])add('box',x,.41,bridgeZ+d*bridgeHalf,.12,.95,.12,'#806345');
    for(const h of [.40,.82])add('box',x,h,bridgeZ,.11,.105,bridgeHalf*2+.18,'#ac885e');
  }

  const bark=['#66573d','#726048','#69573c'];
  const evergreens=[['#345d51','#477058','#58805f'],['#41654f','#517553','#6c8d62'],['#436956','#527e67','#678e71']];
  const broadleaves=[['#627c4e','#829558','#9eac70'],['#56784d','#708b54','#92a46d'],['#697e50','#84965c','#a3ad74']];
  function tree(x,z,size,pine) {
    const y=groundHeight(x,z),a=random()*6.28,p=Math.floor(random()*3);
    add('post',x,y+size*.27,z,size*.074,size*.56,size*.077,bark[p],a,.035);
    if(pine) {
      const shades=evergreens[p],spread=size*(.49+random()*.12);
      for(let j=0;j<3;j++)add('bough',x,y+size*(.15+j*.215),z,spread*(1-j*.21),size*(.51-j*.03),spread*(1-j*.21),shades[j],a+j*.49);
    } else {
      const shades=broadleaves[p];
      for(let j=0;j<6;j++) {
        const turn=a+j*2.4, radius=j===5 ? .012 : .18;
        const cx=x+Math.cos(turn)*radius*size, cz=z+Math.sin(turn)*radius*size;
        add('leaf',cx,y+size*(j===5?.77:.53+(j%3)*.055),cz,size*(.44+random()*.1),size*(.41+random()*.10),size*.45,shades[j===5?2:j%2],turn,.14);
      }
    }
  }
  // Open breaks in the tree line frame the simulation from the street side.
  const groves=[
    [-28,-5,8,5],[-29,4,7,4],[-26,-19,8,5],[-18,-19,4,3],[-10,-19,3,2],
    [20,-17,5,4],[26,-9,5,4],[32,1,7,5],[38,7,5,4],[-39,4,6,4],
    [-39,24,7,5],[-28,25,4,3],[-20,31,6,4],[10,32,4,3],[28,27,6,4],[41,24,6,4],
    [-51,-6,8,5],[52,-5,8,5],[49,34,9,5],[-47,36,8,5]
  ];
  for(let x=-95;x<=95;x+=9)groves.push([x,stream(x)-8-random()*7,6,4],[x+4,-48-random()*7,8,4]);
  for(const [x,z,count,radius] of groves) {
    for(let i=0;i<count;i++){
      const angle=i*2.4,dist=radius*Math.sqrt(i/count);
      const tx=x+Math.cos(angle)*dist+(random()-.5)*.7;
      const tz=z+Math.sin(angle)*dist+(random()-.5)*.7;
      if(Math.abs(tz-stream(tx))<streamWidth(tx)+1.0)continue;
      tree(tx,tz,2.6+random()*3.2,random()>.31);
    }
  }
  for(let i=0;i<128;i++) {
    const x=random()*154-77, side=i%2 ? 1 : -1;
    const z=stream(x)+side*(streamWidth(x)-.44+random()*.82);
    if(Math.abs(x-bridgeX)<1)continue;
    if(i%3) {
      const size=.23+random()*.63;
      add('leaf',x,lawn-.29,z,size,.41*size,.82*size,['#979782','#aaa18a','#889585'][i%3],random()*6);
    } else {
      for(let k=0;k<3;k++)add('bough',x+(k-1)*.16,lawn-.23,z+random()*.25,.14,.52+random()*.37,.18,'#81915e',random()*6,(k-1)*.21);
    }
  }
  // A few broken ripple lines mark the current passing the exposed stones.
  for(let i=0;i<52;i++){
    const x=random()*102-51,z=stream(x)+(random()-.5)*streamWidth(x)*1.25;
    for(let j=0;j<3;j++)add('box',x+j*.28,lawn-.458,z+j*.14,.3+random()*.8,.008,.033,'#8db5ae',-.18*Math.cos(x*.063+.48));
  }
  // Two runs of split rail enclose the meadow across the road. The opening
  // leaves a clear approach from the crosswalk to the grass.
  for(const [start,bays] of [[-37,6],[-14,5],[22,6]]) {
    for(let i=0;i<=bays;i++) {
      const x=start+i*2.8,z=20.0+.07*i,y=groundHeight(x,z);
      add('box',x,y+.37,z,.15,.84,.16,'#8b795b',.09);
      if(i<bays)for(const h of [.36,.62])add('box',x+1.4,y+h,z+.035,2.88,.088,.11,'#aa9572',-.025);
    }
  }
  // Low grasses and small flower colonies follow the verge and the rear walk.
  for(let i=0;i<110;i++) {
    const x=random()*115-57.5;
    const z=i%3 ? 19+random()*11 : -16-random()*1.5;
    if(Math.abs(x-6)<2 && z<0)continue;
    const y=groundHeight(x,z);
    for(let j=0;j<5;j++) {
      const xx=x+(random()-.5)*1.6,zz=z+(random()-.5)*.87;
      add('bough',xx,y,zz,.13,.23+random()*.18,.16,'#82945e',random()*6,.16);
      if((i+j)%3===0)add('leaf',xx+.025,y+.23,zz,.14,.11,.13,i%4?'#ddd0a1':'#ac99a7');
    }
  }
  for(const [kind,items] of pieces) {
    const mesh=new T.InstancedMesh(geometries[kind],new T.MeshLambertMaterial(),items.length);
    mesh.castShadow=mesh.receiveShadow=true;
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    architecture.add(mesh);
  }
}
