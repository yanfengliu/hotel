import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Matrix4 } from 'three';
import { OBB } from 'three/addons/math/OBB.js';
import { makeGuestDoors } from '../src/world-doors.js';
import { advancePath, person, renderPerson, send, walkingSpeed } from '../src/sim-motion.js';
import { rooms } from '../src/layout.js';
import { parkedCart } from '../src/bell-cart.js';
import { createSimulation } from '../src/sim.js';

function passage(){
  const root=new Group(),drive=makeGuestDoors(root);
  const matrix=new Matrix4(),unit=new OBB(),obstacle=new OBB(),body=new OBB();
  unit.halfSize.setScalar(.5);
  const parts=root.children.filter(m=>m.isInstancedMesh && m.material.colorWrite);
  assert.ok(parts.length>0);
  function clear(x,z,yaw,label,wide=false){
    body.center.set(x,.90,z);
    body.halfSize.set(wide?.55:.225,.85,wide?.34:.175);
    body.rotation.setFromMatrix4(matrix.makeRotationY(yaw));
    for(const mesh of parts){
      const array=mesh.instanceMatrix.array;
      for(let i=0;i<mesh.count;i++){
        const dx=array[16*i+12]-x,dz=array[16*i+14]-z;
        if(dx*dx+dz*dz>2.25)continue;
        mesh.getMatrixAt(i,matrix);
        obstacle.copy(unit).applyMatrix4(matrix);
        if(obstacle.intersectsOBB(body)){
          assert.fail(label+' at '+[x,z].map(v=>v.toFixed(3))+' contacts '+mesh.name+' '+i+' at '+
            obstacle.center.toArray().map(v=>v.toFixed(3)));
        }
      }
    }
  }
  return {drive,clear};
}

function walk(actor,doors,seconds,check){
  for(let frame=0;frame<1800;frame++){
    const p=renderPerson(actor,0);
    doors.drive([p],seconds,false);
    doors.clear(p.x,p.z,p.facing,actor.state);
    check?.(p,doors.drive.state());
    if(!actor.moving)return;
    advancePath(actor,walkingSpeed(actor)*seconds/60);
  }
  assert.fail('never reached '+actor.dest);
}

test('loaded and empty carts steer through the public hall to every door and never sweep into frames or panels',()=>{
  const doors=passage();
  for(const r of rooms){
    const a=person('porter','Finn','Porter','hotel-bellhop-porter','bellCart',68);
    a.bellJob={roomId:r.id,guestId:'visitor'};
    let parked=parkedCart;
    for(const returning of [false,true]){
      a.bellCart=returning?'empty':'loaded';
      send(a,returning?'bellCart':'room'+r.id+'Door',returning?'returnBellCart':'pushBellCart','Moving luggage','carry');
      let crossings=0;
      const dt=4/30;
      walk(a,doors,dt,({cart,x:px,z:pz},state)=>{
        const {x,z,ry}=cart;
        assert.ok(Math.hypot(x-px,z-pz)>=.88,'porter stride must clear the cart and bumper');
        assert.ok(Math.hypot(parked.x-x,parked.z-z)<.16,'cart jumped at '+r.id);
        assert.ok(z>=-4.36 && (z< -2.55 || x>-.1),'loaded luggage must stay in the hall or lobby');
        if(Math.abs(z+2.55)<.35){
          assert.ok(Math.abs(x)<.12 && state.interior.hallDoor>1.4);
          crossings++;
        }
        if(z<-1.5)doors.clear(x,z,ry,'Cart for '+r.id,true);
        parked=cart;
      });
      assert.ok(crossings>=3);
    }
    assert.ok(Math.hypot(parked.x-parkedCart.x,parked.z-parkedCart.z)<.001);
    assert.equal(parked.ry,parkedCart.ry);
  }
});

test('approaching residents open their own suite, passers leave it shut and walkers clear both sides at 1× and 4×',()=>{
  const doors=passage();
  const p=person('guest','Remy','Guest','business-flyer','room102Chair',72);
  for(const speed of [1,4]){
    for(const to of ['lobby','room102Chair']){
      let open=false;
      send(p,to,'visit','Taking a walk');
      walk(p,doors,speed/30,(a,state)=>{
        if(Math.abs(a.z+5.15)<.24){
          assert.ok(state.guest[1]>1.45);open=true;
        }
        assert.equal(state.guest.filter((angle,i)=>i!==1 && angle>0).length,0);
      });
      assert.ok(open);
      doors.drive([renderPerson(p,0)],3,false);
      assert.equal(doors.drive.state().guest[1],0);
    }
  }
  for(const [from,to] of [['lobby','curb'],['serviceHall','service'],['laundryHall','laundry'],['loading','kitchenAisle']]){
    const staff=person('staff','Staff','Porter','hotel-bellhop-porter',from,72);
    for(const end of [to,from]){
      send(staff,end,'errand','Working');
      walk(staff,doors,4/30);
      doors.drive([],3,false);
    }
  }
  const passer=person('visitor','Alex','Guest','business-flyer','room101Hall');
  send(passer,'room108Hall','walk','Going along the corridor');
  walk(passer,doors,.1,(a,state)=>{
    assert.equal(state.guest.some(Boolean),false);
    assert.equal(Object.values(state.interior).some(Boolean),false);
  });
});

test('the pocket opens before a person leaves the basin',()=>{
  const doors=passage();
  for(const r of rooms){
    const station='room'+r.id+'Bath';
    const a=person('guest','Guest','Guest','business-flyer',station);
    a.state='washingUp';a.remaining=.1;
    doors.drive([renderPerson(a,0)],0,true);
    const index=rooms.indexOf(r);
    assert.equal(doors.drive.state().pocket[index],1);
    for(let i=0;i<60;i++)doors.drive([renderPerson(a,i/600)],.1);
    assert.ok(doors.drive.state().pocket[index]<.05);
    send(a,'room'+r.id+'Chair','toRoom','Returning to the room');
    walk(a,doors,.1);
    assert.equal(doors.drive.state().pocket[index],0);
    assert.equal(doors.drive.state().guest[index],0);
    assert.equal(a.station,'room'+r.id+'Chair');
  }
});

test('a resident faces the knock as the door opens and the moving leaf misses both people',()=>{
  const sim=createSimulation(),doors=passage();
  assert.ok(sim.requestRoomService().ok);
  let answered=false,exchanged=false;
  for(let tick=0;tick<340 && !exchanged;tick++){
    const snap=sim.snapshot({renderOnly:true});
    const server=snap.agents.find(a=>a.id==='server');
    if(server.state!=='serve' || server.destination!=='room101Knock'){
      sim.advance(.1);continue;
    }
    for(let i=0;i<1200;i++){
      const {agents}=sim.snapshot({renderOnly:true});
      const guest=agents.find(a=>a.role==='Guest' && a.room==='101');
      const worker=agents.find(a=>a.id==='server');
      doors.drive(agents,1/30);
      for(const a of [guest,worker])doors.clear(a.x,a.z,a.facing,a.state);
      if(guest.state==='answerDoor' && !guest.moving){
        assert.equal(guest.facing,0);
        if(doors.drive.state().guest[0]>1.4)answered=true;
      }
      if(worker.state==='handoff'){
        assert.ok(answered);
        exchanged=true;break;
      }
      sim.advance(1/1800);
    }
    break;
  }
  assert.ok(answered && exchanged);
});
