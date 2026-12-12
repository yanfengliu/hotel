import { groundHeight } from './actor-floor.js';
import { parkedCart } from './bell-cart.js';
import { reach, sides } from './character-pose.js';

export function placeBellCart(cart,bag,porter){
  const {x,z,ry}=porter?.cart??parkedCart;
  const floor=groundHeight(x,z);
  cart.position.set(x,floor,z);
  cart.rotation.y=ry;
  bag.visible=porter?.bellCart==='loaded';
  if(bag.visible){
    // Top of the carpeted deck at the displayed cart height.
    bag.position.set(x,floor+.292*1.75/1.985,z);
    bag.rotation.y=ry-.1;
  }
}

// The birdcage uprights stand 45 cm along the deck and 24 cm to either
// side at hand height. Bring the hands to the actual uprights during turns.
export function guideCart(actor,{x,z,cart,bellCart}){
  const angle=actor.object.rotation.y,loaded=bellCart==='loaded';
  const cx=cart.x-x-.45*Math.cos(cart.ry),cz=cart.z-z+.45*Math.sin(cart.ry);
  const gripY=1.07+groundHeight(cart.x,cart.z)-groundHeight(x,z);
  for(const side of sides){
    const s=side==='Left'?1:-1;
    const offset=s*(loaded?.236:-.236);
    const dx=cx+offset*Math.sin(cart.ry),dz=cz+offset*Math.cos(cart.ry);
    const u=dx*Math.cos(angle)-dz*Math.sin(angle),v=dx*Math.sin(angle)+dz*Math.cos(angle);
    // Release the far rail to steer one-handed around a tight corner.
    if(Math.hypot(u-s*.22,v)<.67)reach(actor,side,u,gripY,v,loaded?.92:-1.05,0,-s*.15);
  }
}
