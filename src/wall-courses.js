// The cutaway exposes the ends of baseboards and cornices. At a joint the
// return fits the depth of the wall it touches at each height, including
// where a tall section continues into a lower one across a T junction.
export function fitWalls(box){
  const walls=[];
  function add(x1,z1,x2,z2,profile,start,end){
    const horizontal=z1===z2;
    const a=horizontal?x1:z1,b=horizontal?x2:z2;
    // Deduplicate equivalent cuts such as 1.06 - .09 and .97 before
    // splitting the profile, so they cannot form a zero-height sliver.
    const level=y=>Math.round(y*1e6)/1e6;
    const wall={horizontal,at:horizontal?z1:x1,
      profile:profile.map(([base,top,d,paint])=>[level(base),level(top),d,paint])};
    walls.push(a<b?{...wall,lo:a,hi:b,start,end}:{...wall,lo:b,hi:a,start:end,end:start});
  }

  function joint(w,pos,kind){
    if(!kind)return [];
    const cross=walls.filter(c=>c.horizontal!==w.horizontal && c.at===pos && c.lo<=w.at && w.at<=c.hi);
    if(!cross.length)throw new Error('Missing perpendicular wall at '+[w.at,pos]);
    return cross;
  }

  function cut(cross,kind,at,side,y,depth){
    if(!kind)return 0;
    const c=cross.find(p=>side<0?p.lo<at:p.hi>at)??cross[0];
    const other=c.profile.find(([,top])=>y<top);
    if(kind==='through')return -(other?.[2]??depth)/2;
    if(other)return other[2]/2;
    // Above a shorter branch the remaining two walls form an outside
    // corner. Carry this half of the return to its neighbour's far edge.
    const opposite=cross.find(p=>p!==c)?.profile.find(([,top])=>y<top);
    return opposite?-opposite[2]/2:0;
  }

  function build(){
    for(const w of walls){
      const left=joint(w,w.lo,w.start),right=joint(w,w.hi,w.end);
      const breaks=[...new Set([...left,...right].flatMap(c=>c.profile.map(p=>p[1])))].sort((a,b)=>a-b);
      for(const [base,top,depth,paint] of w.profile){
        let lower=base;
        for(const upper of [...breaks.filter(v=>v>base && v<top),top]){
          const y=(lower+upper)/2;
          function extent(side){
            return [w.lo+cut(left,w.start,w.at,side,y,depth),w.hi-cut(right,w.end,w.at,side,y,depth)];
          }
          function place([lo,hi],offset,width){
            const mid=(lo+hi)/2,center=w.at+offset;
            if(w.horizontal)box(mid,y,center,hi-lo,upper-lower,width,paint);
            else box(center,y,mid,width,upper-lower,hi-lo,paint);
          }
          const a=extent(-1),b=extent(1);
          if(a[0]===b[0] && a[1]===b[1])place(a,0,depth);
          else{
            place(a,-depth/4,depth/2);
            place(b,depth/4,depth/2);
          }
          lower=upper;
        }
      }
    }
  }
  return {add,build};
}
