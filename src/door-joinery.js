import { doorHead, entryHead } from './cutaway-shadows.js';
import { entryLevel } from './layout.js';

// Dimensions are in metres. Local X follows the opening and +Z faces the hall.
// Rails fit between the stiles, so every surface belongs to just one piece.
const oak='#855b43', walnut='#684631', bronze='#9c7946', brass='#dab372';
export function frameParts({kind,width,jamb}){
  const head=kind==='entry'?entryHead:doorHead;
  const base=kind==='entry'?entryLevel:.014;
  const bath=kind==='pocket',guest=kind==='suite';
  const finish=bath?'#9c896e':kind==='entry'?'#234739':guest?'#d8bf98':'#b59e7f';
  const lining=bath?'#554e41':guest?walnut:kind==='entry'?'#18362b':'#645a48';
  const lip=bath?.014:.027,depth=bath?.109:.188;
  const height=head-base,trim=bath?.044:.083;
  const pieces=[];
  for(const side of [-1,1]){
    pieces.push(
      [side*(width/2-(jamb-lip)/2),base+height/2,0,jamb-lip,height,depth,finish],
      [side*(width/2-jamb+lip/2),base+height/2,0,lip,height,depth*.71,lining],
    );
    if(!bath){
      for(const face of [-1,1]){
        pieces.push([side*(width/2-jamb*.43),base+height/2,face*(depth/2+.009),jamb*.55,height,.018,guest?'#f4e3c7':finish]);
      }
    }
  }
  if(!bath && kind!=='entry'){
    // Run the cornice of the two plaster returns across the doorway.
    pieces.push([0,head+.018,0,width,.036,.212,'#c6a77d']);
    pieces.push([0,head+.081,0,width,.09,.235,'#f8ebd5']);
  }else pieces.push([0,head+trim/2,0,width,trim,depth,finish]);
  if(kind==='entry'){
    pieces.push([0,head+trim+.016,0,width+.075,.032,.227,finish]);
    for(const face of [-1,1])pieces.push([0,head+.012,face*(depth/2+.007),width,.024,.014,lining]);
  }
  return pieces;
}

export function suiteLeaf(width){
  const top=doorHead-.006,bottom=.028,stile=.126;
  const pieces=[],inside=width-stile*2;
  // Two recessed fields in a solid mortise-and-tenon surround.
  for(const u of [stile/2,width-stile/2]){
    pieces.push([u,(bottom+top)/2,0,stile,top-bottom,.052,oak,'timber']);
  }
  for(const [base,cap] of [[bottom,.22],[.85,1.03],[1.985,top]]){
    pieces.push([width/2,(cap+base)/2,0,inside,cap-base,.052,oak,'timber']);
  }
  for(const [base,cap] of [[.22,.85],[1.03,1.985]]){
    // Successive small steps catch grazing light on the sticking and bead.
    const h=cap-base,y=(cap+base)/2;
    let inset=0;
    for(const [bead,depth,color] of [[.029,.064,'#9b7052'],[.018,.043,walnut]]){
      const span=inside-2*inset;
      for(const s of [-1,1]){
        pieces.push([width/2+s*(span-bead)/2,y,0,bead,h-2*inset,depth,color,'timber']);
        pieces.push([width/2,y+s*(h-bead-2*inset)/2,0,span-2*bead,bead,depth,color,'timber']);
      }
      inset+=bead;
    }
    pieces.push([width/2,y,0,inside-2*inset,h-2*inset,.032,'#996d4d','timber']);
  }
  const lock=width-.085;
  for(const s of [-1,1]){
    pieces.push(
      [lock,.996,s*.031,.075,.206,.010,bronze,'brass'],
      [lock,1.02,s*.059,.039,.039,.046,brass,'brass'],
      [lock-.052,1.02,s*.094,.144,.027,.024,brass,'brass'],
      [lock,.946,s*.038,.018,.034,.004,'#483628'],
      [width/2,1.53,s*.02,.035,.035,.008,brass,'round'],
      [width/2,1.53,s*.026,.015,.015,.004,'#2a2723','round'],
    );
  }
  return pieces;
}

export function pairedLeaf({kind},width){
  const entry=kind==='entry',hall=kind==='hall',glazed=entry||hall;
  const top=(entry?entryHead:doorHead)-.007,bottom=entry?entryLevel+.011:.038;
  const finish=entry?'#224e3f':hall?walnut:kind==='loading'?'#485951':'#687b6a';
  const stile=glazed?.075:.146,inside=width-stile*2;
  const sill=glazed?.35:1.29,cap=glazed?top-.106:top-.19;
  const pieces=[];
  for(const x of [stile/2,width-stile/2]){
    pieces.push([x,(top+bottom)/2,0,stile,top-bottom,.052,finish]);
  }
  for(const [a,b] of [[bottom,sill],[cap,top]]){
    pieces.push([width/2,(a+b)/2,0,inside,b-a,.052,finish]);
  }
  // Narrow vision panels on working doors, larger divided lights at reception.
  for(const side of [-1,1]){
    pieces.push([width/2+side*(inside-.021)/2,(sill+cap)/2,0,.021,cap-sill,.062,glazed?finish:bronze]);
  }
  for(const y of [sill+.012,cap-.012]){
    pieces.push([width/2,y,0,inside-.042,.024,.062,glazed?finish:bronze]);
  }
  if(glazed){
    pieces.push([width/2,1.06,0,inside-.042,.081,.052,finish]);
    for(const [a,b] of [[sill+.024,1.0195],[1.1005,cap-.024]]){
      pieces.push([width/2,(a+b)/2,0,inside-.042,b-a,.015,'#cbe0d9','glass']);
    }
  }else{
    pieces.push([width/2,(sill+cap)/2,0,inside-.042,cap-sill-.048,.016,'#c6dad5','glass']);
  }
  for(const face of [-1,1]){
    pieces.push([width/2,bottom+.093,face*.029,width-.048,.143,.006,bronze,'brass']);
    if(glazed){
      for(const y of [.89,1.23])pieces.push([width-.042,y,face*.054,.028,.026,.056,brass,'brass']);
      pieces.push([width-.042,1.06,face*.095,.028,.438,.026,brass,'brass']);
    }else{
      pieces.push([width-.098,1.01,face*.030,.102,.276,.008,'#b7ac8a','brass']);
    }
  }
  return pieces;
}
