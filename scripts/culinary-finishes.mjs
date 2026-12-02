import * as T from 'three';

// These servings are seen at arm's length in the dining study. Preserve the
// original catalog pastry, cup or juice and finish it for individual service.
export function finishServing(model,id) {
  function mesh(geometry,color,x,y,z) {
    const o=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.71}));
    o.position.set(x,y,z);model.add(o);return o;
  }
  function oval(x,y,z,rx,ry,rz,c) {
    const o=mesh(new T.IcosahedronGeometry(1,1),c,x,y,z);o.scale.set(rx,ry,rz);return o;
  }
  function rim(x,y,z,r,thickness,color) {
    const o=mesh(new T.TorusGeometry(r,thickness,6,28),color,x,y,z);o.rotation.x=Math.PI/2;return o;
  }
  if(id==='berry-tart') {
    for(let i=0;i<11;i++){
      const a=i*2.39996,r=.014*Math.sqrt(i);
      oval(-.44+Math.cos(a)*r,.908-r*.18,.06+Math.sin(a)*r,.013,.012,.013,['#913543','#4c425b','#b64e4a'][i%3]);
    }
    const leaf=oval(-.434,.917,.079,.014,.003,.006,'#668451');leaf.rotation.y=-.51;
  }
  if(id==='butter-croissant') {
    for(let i=-3;i<=3;i++){
      const x=i*.023,profile=Math.cos(i*.33);
      const fold=oval(-.48+x,.065,.001+i*i*.002,.022,.044*profile,.060*profile,['#bc722d','#d89644','#e2a653'][Math.abs(i)%3]);
      fold.rotation.z=-i*.14;fold.rotation.y=-i*.16;
    }
  }
  if(id==='chocolate-muffin'){
    for(let i=0;i<12;i++){
      const a=i*2.4,r=.015*Math.sqrt(i);
      oval(-.48+r*Math.cos(a),1.420-.43*r,.02+r*Math.sin(a),.009,.007,.009,i%2?'#503021':'#74452d');
    }
  }
  if(id==='orange-juice'){
    const cup=mesh(new T.CylinderGeometry(.047,.042,.18,24,1,true),'#e4eef1',-.16,1.562,.02);
    cup.material.transparent=true;cup.material.opacity=.22;cup.material.depthWrite=false;
    rim(-.16,1.652,.02,.046,.0021,'#dbe0da');
    rim(-.16,1.476,.02,.042,.0027,'#d5d6c6');
  }
  if(id==='breakfast-cup'){
    const beverage=mesh(new T.CylinderGeometry(.052,.052,.001,24),'#563924',0,.0876,.04);
    beverage.material.roughness=.37;
    const cream=rim(.005,.0884,.04,.030,.0018,'#bb9463');cream.scale.set(.78,1,1);
  }
}

// The country grower's tool supplies the three-tine layout, wooden shaft and
// alloy head. Shorten the shaft to a walnut grip and curve the head for dining.
function finishFork(model) {
  const [handle, head, ...tines] = model.children;
  const lathe = (profile, segments) => new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), segments);
  handle.geometry = lathe([[0,0],[.0057,0],[.0073,.0025],[.0076,.010],[.0064,.038],
    [.0048,.078],[.0037,.097],[.0035,.104],[0,.104]],handle.geometry.parameters.radialSegments);
  handle.position.set(0,0,0);
  handle.scale.z = .56;
  handle.material = handle.material.clone();
  handle.material.color.set('#855337');
  const outline = new T.Shape();
  outline.moveTo(-.0038,.099); outline.lineTo(.0038,.099);
  outline.quadraticCurveTo(.0025,.119,.0107,.128);
  outline.quadraticCurveTo(.0129,.131,.0114,.138);
  outline.quadraticCurveTo(0,.135,-.0114,.138);
  outline.quadraticCurveTo(-.0129,.131,-.0107,.128);
  outline.quadraticCurveTo(-.0025,.119,-.0038,.099);
  head.geometry = new T.ExtrudeGeometry(outline,{depth:.0015,bevelEnabled:true,bevelSegments:1,bevelSize:.0003,bevelThickness:.0003,curveSegments:5});
  head.position.set(0,0,-.00075);
  for (const tine of tines) {
    const spread = tine.position.x * .095;
    const source = tine.geometry.parameters;
    const length = spread ? .041 : .044;
    tine.position.set(spread, .136 + length/2, 0);
    tine.geometry = new T.CylinderGeometry(source.radiusTop*.051,source.radiusBottom*.134,length,source.radialSegments,6);
    const positions = tine.geometry.attributes.position;
    for (let i=0;i<positions.count;i++) {
      const along = Math.min(1, Math.max(0, positions.getY(i)/length+.5));
      positions.setX(i, positions.getX(i) + spread*.13*Math.sin(Math.PI*along));
      positions.setZ(i, positions.getZ(i)*.55 + .009*along*along - .002*Math.sin(Math.PI*along));
    }
    tine.geometry.computeVertexNormals();
  }
  normalizeSize(model, .024, .18, .014);
}

function normalizeSize(model, width, height, depth) {
  const bounds = new T.Box3().setFromObject(model,true);
  const size = bounds.getSize(new T.Vector3());
  const scale = width / size.x;
  model.scale.set(scale, height == null ? scale : height/size.y, depth == null ? scale : depth/size.z);
  model.position.set(-(bounds.min.x+bounds.max.x)*model.scale.x/2,-bounds.min.y*model.scale.y,
    -(bounds.min.z+bounds.max.z)*model.scale.z/2);
}

// The pinned cloche recipe merges its six contiguous closed surfaces: porcelain,
// roast, herb crown, and three vegetables. Keep every source vertex and finish.
function clocheSurface(mesh, first, end) {
  const geo = mesh.geometry;
  if (geo.index || geo.attributes.position.count !== 1440) throw new Error('Unexpected cloche plating geometry');
  const piece = new T.BufferGeometry();
  for (const [key, attr] of Object.entries(geo.attributes)) {
    piece.setAttribute(key,new T.BufferAttribute(attr.array.slice(first*attr.itemSize,end*attr.itemSize),attr.itemSize,attr.normalized));
  }
  return new T.Mesh(piece, mesh.material);
}

function greens(model, bite) {
  const leaf = model.children.find(c=>c.material.name==='Salad greens');
  const center=leaf.position.clone();
  const portion = new T.Group();
  portion.name='EdiblePortion';
  model.add(portion);
  portion.add(leaf);
  leaf.scale.set(.80,.23,.80);
  leaf.position.y -= .010;
  for (let i=0;i<(bite?3:15);i++) {
    const copy=leaf.clone(), angle=i*2.4, r=bite?.014:.013*Math.sqrt(i);
    copy.position.set(center.x+Math.cos(angle)*r, center.y+.011-.20*r, center.z+Math.sin(angle)*r);
    copy.scale.set(.27+i%3*.031, .06, .185);
    copy.rotation.set(.31*Math.sin(angle),angle,.41*Math.cos(angle));
    copy.material=leaf.material.clone();
    copy.material.color.lerp(new T.Color(['#adbf60','#457744','#75874b','#793e4c','#93b75a'][i%5]),.76);
    portion.add(copy);
  }
  if (bite) {
    portion.remove(leaf);
    normalizeSize(model,.033);
    return;
  }
  // Preserve the ivory bowl's exterior; replace its solid lid with an inner wall.
  const bowl=model.children.find(c=>c.isMesh);
  const {radiusTop:rim,radiusBottom:foot,height,radialSegments}=bowl.geometry.parameters;
  const y=height/2;
  const profile=[[0,-y],[foot,-y],[rim,y-.002],[rim-.002,y],[rim-.005,y-.001],
    [rim-.008,y-.012],[foot*.78,-y+.012],[0,-y+.012]];
  bowl.geometry=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),radialSegments*2);
}

function finishNigiri(pieces) {
  for (const salmon of [...pieces]) {
    if (salmon.material.name!=='Trim paint') continue;
    salmon.material=salmon.material.clone();
    salmon.material.color.lerp(new T.Color('#ffc09a'),.34);
    // Thin, tapered fat ribbons follow the cut of the fish, stopping before its beveled edges.
    for (const x of [-.041,-.010,.024]) {
      const ribbon=new T.Mesh(new T.SphereGeometry(1,12,6),new T.MeshStandardMaterial({color:'#f4bc9c',roughness:.75}));
      ribbon.scale.set(.0028,.00065,.034);
      ribbon.rotation.y=.45;
      ribbon.position.set(x,.0133,0);
      salmon.add(ribbon);
    }
  }
}

function roastBite(mesh,range) {
  const roast=clocheSurface(mesh,...range);
  const pos=roast.geometry.attributes.position, color=roast.geometry.attributes.color;
  const flesh=new T.Color('#b47863'), fat=new T.Color('#cfa38a'), texel=new T.Color();
  // Flatten the positive end of this convex roast onto the carving plane.
  // The original closed shell supplies the cut face as well as its intact crust.
  const plane=.023;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i);
    if(x<=plane)continue;
    pos.setX(i,plane);
    const marbling=.15*Math.sin(165*pos.getY(i)+34*pos.getZ(i))+.19;
    texel.copy(flesh).lerp(fat,marbling);
    color.setXYZ(i,texel.r,texel.g,texel.b);
  }
  roast.geometry.computeVertexNormals();
  return roast;
}

export function prepareDiningGeometry(model,id,part) {
  if (id==='table-fork') finishFork(model);
  if (id==='market-salad' || id==='greens-bite') greens(model,id==='greens-bite');
  if (id==='nigiri-board' || id==='nigiri-bite') finishNigiri(model.children);
  if (id==='nigiri-bite') normalizeSize(model,.037);
  if (id==='roast-bite') {
    const bite=new T.Group();
    bite.add(roastBite(model,part.sourceVertices));
    normalizeSize(bite,.032,.021,.026);
    return bite;
  }
  if (id==='nigiri-board') {
    const portion=new T.Group();
    portion.name='EdiblePortion';
    for (const piece of [...model.children]) if (piece.position.y>.038) portion.add(piece);
    if (portion.children.length!==4) throw new Error('Expected two rice blocks and their salmon');
    model.add(portion);
  }
  if (id==='silver-room-service-cloche') {
    const merged=model.children.find(child=>child.name==='StaticMatte');
    const plate=clocheSurface(merged,0,240);
    const edible=clocheSurface(merged,240,1440);
    edible.name='EdiblePortion';
    model.remove(merged);
    model.add(plate,edible);
  }
  return model;
}
