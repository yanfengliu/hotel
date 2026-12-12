import { STEP, send, hold, minuteOfDay } from './sim-motion.js';
import { recordKitchen, storeDetails } from './sim-kitchen.js';
import { roster } from './staff-roster.js';
import { stationClaimed } from './sim-spatial.js';

// The oven and rice pot keep cooking when the chef returns to service. A
// finished batch still needs a person to collect, portion and store it.
const methods = {
  rice:{output:'seasonedRice',name:'sushi rice',store:'dry',minutes:24,load:'Rinsing rice and setting the stockpot',finish:'Seasoning the rice and dividing it into shallow pans'},
  beef:{output:'roastBeef',name:'roast joint',store:'cold',minutes:85,load:'Seasoning the joint and loading the oven',finish:'Resting the roast and portioning the cooked joint'},
};
const kitchenClose = Math.max(...roster.filter(profile=>profile.post==='chef').map(profile=>profile.end));

export function advanceBatch(s,chef,hasTicket) {
  const kitchen=s.kitchen;
  if(chef.state==='idle') {
    if(chef.batch)return false;
    const done=Object.values(kitchen.batches).find(b=>b.stage==='Cooking' && b.readyAt<=s.now);
    if(done){
      chef.batch=done.raw;done.stage='Finishing';
      send(chef,'kitchen','liftBatch','Collecting the finished '+methods[done.raw].name+' from the range');
      return true;
    }
    if(hasTicket)return false;
    for(const [raw,method] of Object.entries(methods)){
      // Leave time for the closing shift to load, finish and chill this batch.
      if(kitchen.batches[raw] || minuteOfDay(s.now)+method.minutes+20>kitchenClose)continue;
      const source=kitchen.lots.find(l=>l.location==='stored' && l.items[raw]>0 && l.expiresAt>s.now+5);
      if(!source || stationClaimed(s,chef,storeDetails[method.store].station))continue;
      kitchen.batches[raw]={id:'batch-'+(++kitchen.batchId),raw,source:source.id,shipment:source.shipment,
        units:0,stage:'Gathering',readyAt:null};
      chef.batch=raw;send(chef,storeDetails[method.store].station,'gatherBatch','Fetching '+raw+' for the next service');
      return true;
    }
    return false;
  }
  if(!chef.batch)return false;
  const batch=kitchen.batches[chef.batch],method=methods[batch.raw];
  const source={id:batch.source,shipment:batch.shipment};
  switch(chef.state){
    case 'gatherBatch': {
      const lot=kitchen.lots.find(l=>l.id===batch.source);
      if(!lot || lot.expiresAt<=s.now){
        delete kitchen.batches[batch.raw];chef.batch=null;
        hold(chef,'idle','Checking for a fresh case',0);
        break;
      }
      batch.units=Math.min(12,lot.items[batch.raw]);
      lot.items[batch.raw]-=batch.units;
      kitchen.lots=kitchen.lots.filter(l=>Object.values(l.items).some(n=>n>0));
      recordKitchen(s,chef,'batch-picked','Gathered ingredients for a batch of '+method.name,{lot:source,units:batch.units});
      send(chef,'kitchen','loadBatch','Carrying the '+batch.raw+' to the range','carry');
      break;
    }
    case 'loadBatch':
      chef.workMethod = batch.raw === 'beef' ? 'oven' : 'stockpot';
      hold(chef,'startBatch',method.load,1.2,'work');
      break;
    case 'startBatch':
      chef.remaining-=STEP;
      if(chef.remaining>1e-6)break;
      chef.workMethod=null;
      batch.stage='Cooking';batch.readyAt=s.now+method.minutes;
      kitchen.lastCookedAt=s.now;
      recordKitchen(s,chef,'batch-started',method.load,{lot:source});
      chef.batch=null;hold(chef,'idle','Checking kitchen tickets while the batch cooks',0);
      break;
    case 'liftBatch':
      send(chef,'prepBench','finishBatch','Taking the cooked '+method.name+' to the prep bench','carry');
      break;
    case 'finishBatch':
      hold(chef,'portionBatch',method.finish,batch.raw==='beef'?3:1.5,'work');
      break;
    case 'portionBatch':
      chef.remaining-=STEP;
      if(chef.remaining<=1e-6 && !stationClaimed(s,chef,'coldStore'))send(chef,'coldStore','storeBatch','Putting dated pans into cold storage','carry');
      break;
    case 'storeBatch': {
      const lot={id:batch.id,shipment:batch.shipment,store:'cold',location:'stored',receivedAt:s.now,expiresAt:s.now+2880,items:{[method.output]:batch.units}};
      kitchen.lots.push(lot);
      kitchen.nextExpiry=Math.min(kitchen.nextExpiry,lot.expiresAt);
      recordKitchen(s,chef,'batch-stored','Stored '+method.name+' from '+source.id,{lot});
      delete kitchen.batches[batch.raw];chef.batch=null;hold(chef,'idle','Checking the kitchen ticket rail',0);
      break;
    }
  }
  return true;
}
