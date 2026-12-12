import * as T from 'three';

export function gardenRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const vec = (x, y, z) => new T.Vector3(x,y,z);
const tau = 2*Math.PI;

// Grow each specimen once; the grounds reuse its folded leaves, forks and twigs
// in a single instanced draw. Vertex normals and colour follow the crown surface.
function plantMesh(build, seed) {
  const positions=[], normals=[], colors=[], uvs=[];
  const normal=new T.Vector3(), side=new T.Vector3(), edge=new T.Vector3();
  const colorCache=new Map();
  const getColor=hex=>{
    let c=colorCache.get(hex);
    if(!c){c=new T.Color(hex);colorCache.set(hex,c);}
    return c;
  };
  const rng=gardenRandom(seed);
  function face(a,b,c,color,vertexNormals,texcoords) {
    normal.crossVectors(side.subVectors(b,a), edge.subVectors(c,a)).normalize();
    const ink=getColor(color);
    const n0=vertexNormals?.[0] || normal, n1=vertexNormals?.[1] || normal, n2=vertexNormals?.[2] || normal;
    positions.push(a.x,a.y,a.z, b.x,b.y,b.z, c.x,c.y,c.z);
    normals.push(n0.x,n0.y,n0.z, n1.x,n1.y,n1.z, n2.x,n2.y,n2.z);
    colors.push(ink.r,ink.g,ink.b, ink.r,ink.g,ink.b, ink.r,ink.g,ink.b);
    if(texcoords) uvs.push(texcoords[0][0],texcoords[0][1], texcoords[1][0],texcoords[1][1], texcoords[2][0],texcoords[2][1]);
    else uvs.push(.015,.015, .015,.015, .015,.015);
  }
  function branch(a,b,r0,r1,color,n=4) {
    const axis=b.clone().sub(a).normalize();
    const u=new T.Vector3().crossVectors(axis,Math.abs(axis.y)>.9 ? vec(0,0,1) : vec(0,1,0)).normalize();
    const v=new T.Vector3().crossVectors(axis,u);
    const points=(p,r)=>Array.from({length:n},(_,i)=>p.clone()
      .addScaledVector(u,Math.cos(tau*i/n)*r).addScaledVector(v,Math.sin(tau*i/n)*r));
    const lo=points(a,r0),hi=points(b,r1);
    for(let i=0;i<n;i++) {
      const j=(i+1)%n;
      face(lo[i],lo[j],hi[i],color);face(lo[j],hi[j],hi[i],color);
    }
  }
  function leaf(x,y,z,length,width,heading,pitch,color) {
    const along=vec(Math.sin(heading)*length,Math.sin(pitch)*length,Math.cos(heading)*length);
    const cross=vec(Math.cos(heading)*width,0,-Math.sin(heading)*width);
    const base=vec(x,y,z),tip=base.clone().add(along);
    const mid=base.clone().addScaledVector(along,.51);
    mid.y+=length*.12;
    const left=mid.clone().add(cross),right=mid.clone().sub(cross);
    left.y-=width*.26;right.y-=width*.18;
    face(base,mid,left,color);face(mid,tip,left,color);
    face(base,right,mid,color);face(right,tip,mid,color);
  }
  // Each woody tip supports a fan of leafy stems. Spread the cards in three
  // dimensions so the sun can get between them and the crown reads from above.
  function crown(cx,cy,cz,rx,ry,rz,palette,detail) {
    const offset=rng()*tau,center=vec(cx,cy,cz);
    const count=detail===4?10:detail*2;
    for(let i=0;i<count;i++){
      const h=.96-(i+.2)*1.77/count, a=offset+i*2.40+rng()*.61;
      const horizontal=Math.sqrt(1-h*h);
      const outward=vec(Math.sin(a)*horizontal,h,Math.cos(a)*horizontal);
      const tangent=vec(Math.cos(a),0,-Math.sin(a));
      const span=vec(rx,ry,rz).multiplyScalar(.88+.37*rng());
      const base=center.clone().add(outward.clone().multiply(span).multiplyScalar(-.18));
      const tip=center.clone().add(outward.clone().multiply(span).multiplyScalar(1.55));
      const half=tangent.applyAxisAngle(outward,(rng()-.5)*2.4).multiply(span).multiplyScalar(.73);
      const b0=base.clone().sub(half),b1=base.clone().add(half);
      const t0=tip.clone().sub(half),t1=tip.clone().add(half);
      // Normals follow the canopy, independent of the projection of each leaf.
      const n=outward.clone().add(vec(0,.68,0)).normalize();
      const left=n.clone().addScaledVector(half,-3).normalize();
      const right=n.clone().addScaledVector(half,3).normalize();
      const tone=palette[T.MathUtils.clamp(Math.floor(1.35+h*1.65+rng()),0,3)];
      face(b0,t0,b1,tone,[n,left,n],[[.07,.06],[.07,1],[1,.06]]);
      face(b1,t0,t1,tone,[n,left,right],[[1,.06],[.07,1],[1,1]]);
    }
  }
  function floret(cx,cy,cz,rx,ry,rz,palette) {
    const offset=rng()*tau,center=vec(cx,cy,cz),top=vec(cx,cy+.6*ry,cz);
    for(let i=0;i<6;i++) {
      const a=offset+i*tau/6, b=a+tau/12;
      const rim=vec(cx+rx*Math.cos(a),cy+ry*(.35+rng()*.45),cz+rz*Math.sin(a));
      const fold=vec(cx+rx*Math.cos(b)*.83,cy+.14*ry,cz+rz*Math.sin(b)*.83);
      face(center,fold,rim,palette[1]);face(top,fold,rim,palette[i%2+2]);
    }
  }
  build({ branch, leaf, crown, floret, face, rng });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  if(uvs.some(v=>v>.016))g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  g.computeBoundingSphere();
  return g;
}

function broadleaf(species, detailed) {
  const birch=species==='birch', maple=species==='maple';
  const bark=birch?'#948677':maple?'#60473b':'#635041';
  const palette=birch?['#405739','#526e36','#889845','#b4c766']
    :maple?['#424621','#626929','#858131','#b7a14a']
    :['#273b2c','#455d33','#6c8033','#a7ad4d'];
  return plantMesh(({branch,crown,rng})=>{
    const trunks=birch?3:1;
    for(let s=0;s<trunks;s++){
      const angle=s*tau/trunks+.42, lean=birch?.13+rng()*.07:.065;
      const foot=vec(Math.sin(angle)*.014,0,Math.cos(angle)*.014);
      const fork=vec(Math.sin(angle)*lean*.38,.30,Math.cos(angle)*lean*.38);
      const top=vec(Math.sin(angle)*lean,.72+(!birch?.08:rng()*.11),Math.cos(angle)*lean);
      branch(foot,fork,birch?.024:.043,birch?.019:.033,bark,6);
      branch(fork,top,birch?.019:.032,.009,bark,5);
      if(birch && detailed)for(let i=0;i<3;i++) {
        const at=foot.clone().lerp(fork,.22+i*.24);
        branch(at,at.clone().add(vec(.0006,.006,0)),.022-i*.0008,.022-i*.0008,'#716b5b',4);
      }
      const limbs=birch?6:detailed?10:5;
      for(let j=0;j<limbs;j++){
        const f=j/(limbs-1), a=j*2.40+angle+rng()*.4;
        const start=fork.clone().lerp(top,f);
        const extent=(birch?.19:.32)*(.53+.64*Math.sin((.27+.67*f)*Math.PI))*(.78+rng()*.31);
        const end=vec(start.x+Math.sin(a)*extent,start.y+.11+rng()*.075,start.z+Math.cos(a)*extent);
        const knee=start.clone().lerp(end,.51);knee.y-=.027;
        branch(start,knee,.014*(1-f*.55),.010,bark,4);
        branch(knee,end,.010,.003,bark,4);
        const rad=(birch?.119:.166)*(1-.18*f)*(.87+.31*rng());
        crown(end.x,end.y,end.z,rad*(birch?.93:1.14),rad*(birch?1.13:.81),rad,palette,detailed?9:4);
        if(!birch && detailed && j%2===0){
          const secondary=knee.clone().add(vec(Math.sin(a+.95)*.095,.095,Math.cos(a+.95)*.095));
          branch(knee,secondary,.009,.003,bark,4);
          crown(secondary.x,secondary.y,secondary.z,rad*.86,rad*.73,rad*.81,palette,detailed?6:2);
        }
      }
      if(!detailed){
        crown(fork.x-.035,.54,fork.z+.032,.24,.16,.22,palette,4);
        crown(top.x+.025,.706,top.z,.21,.16,.205,palette,4);
      }
      crown(top.x,top.y+.115,top.z,birch?.116:.156,.115,birch?.118:.150,palette,detailed?9:4);
    }
  },birch?617:maple?97:451);
}

function cedar(detailed) {
  return plantMesh(({branch,face,rng})=>{
    branch(vec(0,0,0),vec(.008,.97,-.014),.037,.003,'#74614d',6);
    const shades=['#344e42','#46654d','#577555','#708760'];
    const tiers = detailed ? 7 : 6;
    const fans = detailed ? [-1, 0, 1] : [-1, 1];
    const frondWidth = detailed ? .20 : .26;
    for(let tier=0;tier<tiers;tier++) {
      const y=.22+tier*(detailed ? .106 : .122),spread=.264*(1-tier*.12);
      const count=(detailed?8:7)-Math.floor(tier/2), rotation=tier*1.79;
      for(let i=0;i<count;i++){
        const a=rotation+tau*(i+rng()*.20)/count,reach=spread*(.80+rng()*.33);
        const dx=Math.sin(a), dz=Math.cos(a), color=shades[(i+tier)%4];
        const root=vec(0,y+.087,0);
        for(const fan of fans){
          const turn=a+fan*(detailed?.24:.19), len=reach*(fan===0?1:detailed?.75:.92);
          const end=vec(Math.sin(turn)*len,y-.045+rng()*.035,Math.cos(turn)*len);
          const mid=root.clone().lerp(end,.48);mid.y+=.020;
          const left=mid.clone().add(vec(dz*len*frondWidth,-.012,-dx*len*frondWidth));
          const right=mid.clone().add(vec(-dz*len*frondWidth,-.018,dx*len*frondWidth));
          face(root,mid,left,color);face(mid,end,left,color);
          face(root,right,mid,color);face(right,end,mid,color);
          if(detailed && !fan)branch(root,end,.006,.0015,'#5d5944',4);
        }
      }
    }
  },438);
}

function borderPlant(kind) {
  return plantMesh(({branch,leaf,floret,face,rng})=>{
    const flowering=kind!=='grass', salvia=kind==='salvia';
    for(let k=0;k<(flowering?5:8);k++){
      const a=k*2.4+rng()*.45,r=rng()*.30,x=Math.sin(a)*r,z=Math.cos(a)*r;
      const h=.45+rng()*.49,w=(flowering?.055:.066)+rng()*.03;
      if(!flowering){
        const base=vec(x*.32,0,z*.32),mid=vec(x*.78,h*.63,z*.78),end=vec(x+.35*Math.sin(a),h*.71,z+.35*Math.cos(a));
        const cross=vec(Math.cos(a)*w,0,-Math.sin(a)*w);
        const left=mid.clone().add(cross),right=mid.clone().sub(cross);
        const color=k%3===0?'#aeb178':k%3===1?'#72885b':'#8f9a68';
        const veins=vec(mid.x,mid.y+.029,mid.z);
        // Material uses DoubleSide, so emit each blade facet once rather than doubling geometry.
        for(const [u,v] of [[base,left],[left,end],[end,right],[right,base]])face(u,v,veins,color);
        continue;
      }
      const bottom=vec(x*.65,0,z*.65),top=vec(x,h,z);
      branch(bottom,top,.012,.004,'#61714a',4);
      for(let j=0;j<3;j++){
        const t=.19+.16*j, p=bottom.clone().lerp(top,t),ang=a+j*2.5;
        leaf(p.x,p.y,p.z,salvia?.24:.30,salvia?.052:.088,ang,.27,'#748154');
      }
      const colors=salvia?['#956474','#b06882','#e39cad','#eabdc4']:['#a3997d','#dccc9e','#fff7df','#fffff0'];
      if(salvia)for(let j=0;j<3;j++) {
        const radius=.058-j*.008,mid=h-.145+.072*j;
        const base=vec(x,mid-.04,z),tip=vec(x,mid+.055,z);
        for(let i=0;i<4;i++){
          const a=(j*.39+i)*tau/4,b=a+tau/4;
          const v=vec(x+Math.cos(a)*radius,mid,z+Math.sin(a)*radius);
          const w=vec(x+Math.cos(b)*radius,mid,z+Math.sin(b)*radius);
          face(base,v,w,colors[1]);face(w,v,tip,colors[2]);
        }
      } else floret(x,h,z,.105,.092,.11,colors);
    }
  },kind==='grass'?818:kind==='salvia'?91:43);
}

export function gardenPlants() {
  return {
    oak: broadleaf('oak',true),birch:broadleaf('birch',true),maple:broadleaf('maple',true),
    copse:broadleaf('oak',false), cedar:cedar(true), distantCedar:cedar(false),
    grass:borderPlant('grass'),salvia:borderPlant('salvia'),hydrangea:borderPlant('hydrangea'),
  };
}
