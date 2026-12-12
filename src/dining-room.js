import * as T from 'three';
import { dishes } from './dining-menu.js';

const boards={
  Breakfast:['croissant','tart','muffin'],
  'Morning café':['croissant','muffin','tart'],
  Lunch:['sandwich','greens','nigiri'],
  'Afternoon tea':['tart','muffin','sandwich'],
  Dinner:['roast','nigiri','greens'],
  Bar:['wine','fizz'],
};
export function fitDiningRoom(group,{box,post}) {
  // Wainscot and a little brass picture light follow the actual kitchen wall,
  // leaving the service opening and guest aisle clear.
  const x=-14.03,z=.693;
  box(x,.44,z,3.83,.73,.045,'#84674e');
  for(let i=0;i<13;i++)box(x-1.77+i*.295,.46,z+.022,.022,.64,.018,'#a58768');
  box(x,.82,z+.025,3.88,.043,.068,'#a68c69');
  box(x,.11,z+.022,3.87,.105,.076,'#665340');
  box(x,.99,z+.06,1.43,.91,.090,'#674a36');
  box(x,.99,z+.106,1.34,.82,.026,'#b89565');
  const slate=new T.Mesh(new T.PlaneGeometry(1.285,.767),new T.MeshStandardMaterial({roughness:.97}));
  slate.position.set(x,.99,z+.124);slate.receiveShadow=true;group.add(slate);
  box(x,1.489,z+.08,.39,.027,.028,'#967843');
  post(x,1.451,z+.062,.031,.091,'#a78c5d');
  let shown,ctx,texture;
  return function writeBoard(period) {
    const key=Object.hasOwn(boards,period)?period:'The kitchen';
    if(shown===key)return;
    if(!ctx){
      const canvas=document.createElement('canvas');canvas.width=640;canvas.height=400;
      ctx=canvas.getContext('2d');texture=new T.CanvasTexture(canvas);
      texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
      slate.material.map=texture;slate.material.needsUpdate=true;
    }
    shown=key;
    ctx.fillStyle='#293b33';ctx.fillRect(0,0,640,400);
    ctx.strokeStyle='#798a72';ctx.lineWidth=2;ctx.strokeRect(17,16,606,368);
    ctx.fillStyle='#f5e4be';ctx.font='600 55px system-ui, sans-serif';ctx.textAlign='center';ctx.fillText(key,320,97,555);
    ctx.strokeStyle='#b59d70';ctx.beginPath();ctx.moveTo(180,122);ctx.lineTo(460,122);ctx.stroke();
    ctx.font='34px system-ui, sans-serif';
    const lines=boards[key]?.map(id=>dishes[id].name.split(' & ')[0])??['Breakfast  7 – 10','Lunch  12 – 2','Dinner  6 – 9'];
    lines.forEach((line,i)=>ctx.fillText(line,320,192+i*65,540));texture.needsUpdate=true;
  };
}
