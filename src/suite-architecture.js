import * as T from 'three';
import { getSuiteLayout, suiteDesigns } from './suite-design.js';

let sharedWindowGlassMat = null;

// Every rear opening looks out on the actual meadow. Timber sash, fabric and
// fitted storage are modeled at room scale, so their silhouettes survive an orbit.
export function addSuiteArchitecture(architecture, room, {box,shape,wall,rug,addWindowPane}) {
  const d=suiteDesigns[room.id], layout=getSuiteLayout(room),x=room.x;
  const timber=d.millwork, linen=d.cloth, sill=1.06, cornice=2.73;
  const ww=d.window==='triptych'?2.32:d.window==='arched'?1.56:1.78;
  const cx=x+d.side*(d.window==='arched'?.64:.41);
  const left=cx-ww/2,right=cx+ww/2, top=d.window==='arched'?2.45:2.48;
  const wallZ=-12.05,frontZ=-11.88;
  const trim='#bda57e', brass='#a48552';
  function backPanel(a,b,low,high,color,depth=.23,z=wallZ){
    if(b>a)box((a+b)/2,(low+high)/2,z,b-a,high-low,depth,color);
  }
  backPanel(x-1.89,x+1.89,0,sill,d.plaster);
  backPanel(x-1.89,left,sill,cornice,d.plaster);
  backPanel(right,x+1.89,sill,cornice,d.plaster);
  backPanel(left,right,top,cornice,d.plaster);
  box(x,2.7625,wallZ,4,.065,.35,timber);box(x,2.84,wallZ,4,.09,.39,trim);
  box(x,.18,frontZ,3.90,.22,.064,timber);
  // Small divided lights have clear daylight between actual glazing bars.
  for(const u of [left,right])box(u,(sill+top)/2,frontZ,.092,top-sill+.09,.12,timber);
  box(cx,sill-.035,frontZ,ww+.26,.13,.29,trim);
  box(cx,top,frontZ,ww+.18,.105,.15,timber);
  const grid=d.window==='triptych'?3:2;
  for(let k=1;k<grid;k++)box(left+ww*k/grid,(sill+top)/2,frontZ,.052,top-sill,.072,timber);
  const rail=d.window==='arched'?1.99:d.window==='triptych'?2.02:1.76;
  box(cx,rail,frontZ,ww,.052,.067,timber);
  // Semi-reflective architectural window glazing transmits full sunlight (castShadow=false)
  // while catching gentle sky reflection across the rear facade (batched into 1 InstancedMesh).
  const paneH = d.window === 'arched' ? (rail - sill) : (top - sill);
  if (addWindowPane) {
    addWindowPane(cx, sill + paneH / 2, frontZ - 0.03, ww - 0.06, paneH - 0.04);
  } else {
    sharedWindowGlassMat ??= new T.MeshStandardMaterial({
      color: '#d6e7e3', roughness: 0.08, metalness: 0.16, transparent: true, opacity: 0.22,
      depthWrite: false, side: T.DoubleSide,
    });
    const pane = new T.Mesh(new T.PlaneGeometry(ww - 0.06, paneH - 0.04), sharedWindowGlassMat);
    pane.position.set(cx, sill + paneH / 2, frontZ - 0.03);
    pane.castShadow = false;
    pane.receiveShadow = false;
    pane.raycast = () => {};
    architecture.add(pane);
  }
  if(d.window==='arched'){
    const rise=top-rail,radius=ww/2;
    const returns=[-1,1].map(sign=>{
      const edge=new T.Shape();
      edge.moveTo(0,rise);edge.lineTo(sign*radius,rise);edge.lineTo(sign*radius,0);
      for(let i=1;i<=14;i++){
        const a=i*Math.PI/28;
        edge.lineTo(sign*Math.cos(a)*radius,rise*Math.sin(a));
      }
      return edge;
    });
    const spandrel=new T.Mesh(new T.ExtrudeGeometry(returns,{depth:.21,bevelEnabled:false}),
      new T.MeshStandardMaterial({color:d.plaster,roughness:.97}));
    spandrel.position.set(cx,rail,wallZ-.11);spandrel.receiveShadow=spandrel.castShadow=true;
    architecture.add(spandrel);
    for(let i=0;i<14;i++){
      const a=i*Math.PI/14,b=(i+1)*Math.PI/14;
      const ax=cx+Math.cos(a)*radius,ay=rail+Math.sin(a)*rise;
      const bx=cx+Math.cos(b)*radius,by=rail+Math.sin(b)*rise;
      shape('box',(ax+bx)/2,(ay+by)/2,frontZ,Math.hypot(ax-bx,ay-by)+.018,.061,.12,timber,0,Math.atan2(by-ay,bx-ax));
    }
    for(const sign of [-1,1])shape('box',cx+sign*ww*.16,rail+rise*.30,frontZ,ww*.37,.037,.063,timber,0,sign*.47);
  }
  if(d.shade==='roman'){
    for(let j=0;j<4;j++)box(cx,top-.06-j*.086,frontZ+.11,ww-.07,.086,.13+j*.009,j%2?linen:'#cfb68c');
  }
  if(d.shade==='linen'||d.shade==='curtain'||d.shade==='cafe'){
    const cafe=d.shade==='cafe', rod=cafe?1.72:top+.075, bottom=cafe?sill+.015:.55;
    box(cx,rod,frontZ+.12,ww+.36,.035,.039,brass);
    const w=cafe?.61:d.shade==='linen'?.27:.405;
    for(const sign of [-1,1]){
      const drop=new T.PlaneGeometry(w,rod-bottom,20,6);
      const coords=drop.attributes.position;
      for(let i=0;i<coords.count;i++){
        const u=coords.getX(i)/w+.5, v=coords.getY(i)/(rod-bottom)+.5;
        const gather=d.shade==='curtain' ? Math.exp(-((v-.51)**2)/.035)*.66 : 0;
        const pleat=Math.sin(u*10*Math.PI);
        coords.setXYZ(i,(u-.5)*w*(1-gather)+sign*w*.33*gather,
          (v-.5)*(rod-bottom)-.017*(1-v)*Math.cos(u*10*Math.PI),
          pleat*(.029+.017*(1-v))*(1-gather));
      }
      drop.computeVertexNormals();
      const cloth=new T.Mesh(drop,new T.MeshStandardMaterial({color:d.shade==='curtain'?d.throw:linen,
        roughness:.98,side:T.DoubleSide}));
      cloth.position.set(cx+sign*(ww/2-w*.35),(bottom+rod)/2,frontZ+.17);
      cloth.receiveShadow=true;cloth.castShadow=false;architecture.add(cloth);
    }
  }
  if(d.shade==='shutters'){
    for(const sign of [-1,1]){
      const sx=cx+sign*(ww/2+.20);
      box(sx,1.78,frontZ+.06,.32,1.36,.08,timber);
      for(let j=0;j<12;j++)box(sx,1.19+j*.107,frontZ+.112,.26,.055,.041,d.plaster);
    }
  }
  // A print on the partition belongs to the bed in this room. Recessed trim
  // and the edge of the frame cast a physical shadow in morning light.
  const rearHeight=room.id==='101'?1.95:1.75;
  wall(x-2,-11.9,x-2,-9.18,rearHeight,d.plaster);
  wall(x-2,-9.18,x-2,-5.15,room.id==='101'?1.51:1.06,d.plaster,{end:room.id==='101'?null:'through'});
  const art=new T.Mesh(new T.PlaneGeometry(.86,.59),new T.MeshStandardMaterial({map:landscapePrint(d,Number(room.id)-101),roughness:.95}));
  const artZ=-9.92;
  box(x-1.872,1.34,artZ,.077,.76,1.04,timber);
  box(x-1.823,1.34,artZ,.025,.691,.977,'#e4d6b5');
  art.rotation.y=Math.PI/2;art.position.set(x-1.805,1.34,artZ);art.receiveShadow=true;architecture.add(art);
  if(d.storage==='open-wardrobe-closet' || d.storage==='compact-minibar-fridge'){
    const bx=layout.storage.x;
    box(bx,2.17,frontZ+.04,.62,.40,.077,timber);
    box(bx,2.17,frontZ+.091,.54,.318,.018,'#d9c6a6');
    const print=new T.Mesh(new T.PlaneGeometry(.46,.245),art.material);
    print.position.set(bx,2.17,frontZ+.105);print.receiveShadow=true;architecture.add(print);
  }
  const carpet=layout.rug;
  rug(carpet.x,carpet.z,carpet.width,carpet.length,d.rug,'#c3a47a',d.pattern);
}

function landscapePrint(d,seed){
  const w=100,h=66,data=new Uint8Array(w*h*4);
  const tint=hex=>parseInt(hex.slice(1),16);
  const palette=['#dfccaa','#c7ab8a',d.plaster,d.rug,d.throw,d.millwork].map(tint);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x/w,v=y/h;
    const ridge1=.53+.055*Math.sin(u*7+seed)+.055*Math.sin(u*13+.4*seed);
    const ridge2=.38+.11*Math.sin(u*5.2+seed*.84)+.024*Math.sin(u*12);
    const hill=.20+.07*Math.sin(u*7.8+seed);
    let color=v>ridge1?0:v>ridge2?2:v>hill?3:4;
    if(v>ridge1 && Math.hypot((u-.26-(seed%3)*.17)*1.52,v-.745)<.076)color=1;
    const treeX=.14+(seed%5)*.14;
    for(let i=0;i<3;i++){
      const dx=Math.abs(u-treeX-i*.047),base=.235+i*.016,ht=.24-(i%2)*.055;
      if(v>=base&&v<base+ht&&dx<(base+ht-v)*.145)color=5;
    }
    const hex=palette[color],k=(y*w+x)*4, grain=((x*37+y*53+x*y*11)%13-6)*.47;
    data[k]=(hex>>16)+grain;data[k+1]=((hex>>8)&255)+grain;data[k+2]=(hex&255)+grain;data[k+3]=255;
  }
  const map=new T.DataTexture(data,w,h);
  map.colorSpace=T.SRGBColorSpace;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}
