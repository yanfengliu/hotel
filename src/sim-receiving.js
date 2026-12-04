import { STEP, hold, send, note, post } from './sim-motion.js';
import { releaseSupplier } from './sim-drivers.js';
import { receiveCrate, recordKitchen } from './sim-kitchen.js';
import { isReceivingBusyForChef, shouldPorterYieldReceiving } from './sim-spatial.js';

const nextCase=load=>load.crates.find(lot=>lot.location==='van');
function nextTrip(s,porter) {
  const load=s.supply;
  if(nextCase(load) || load.linenLocation==='van') {
    send(porter,'loading','atDock','Returning to the van for the next package');
    return;
  }
  const cost=load.food*4+load.linen*8;
  // A chef can use the accepted food before the invoice closes.
  // Food case receipts accrued a payable. Linen is expensed at final receipt.
  s.finance.supplierPayable-=load.receivedFood*4;
  post(s,'supplier','Pantry delivery · '+load.food+' portions',-load.linen*8,-cost);
  note(s,'delivery','Manifest received in full · '+load.food+' portions received · supplier paid $'+cost);
  s.metrics.deliveries++;
  s.kitchen.shortage=false;
  s.supply=null;
  if(porter.station==='receiving')hold(porter,'idle','Checking the receiving ledger',0);
  else send(porter,'receiving','returnStaff','Returning to the loading bay after stocking the laundry');
}

export function advanceReceiving(s,porter) {
  if(porter.state==='returnStaff') hold(porter,'idle','Checking the receiving ledger',0);
  const load=s.supply;
  if(!load) {
    if(shouldPorterYieldReceiving(s,porter)) {
      send(porter,'receivingLedger','returnStaff','Stepping aside while the chef inspects the crate');
    } else if(porter.state==='idle' && porter.station==='receivingLedger' && !isReceivingBusyForChef(s)) {
      send(porter,'receiving','returnStaff','Returning to the receiving bay');
    }
    return;
  }
  const van=s.vehicles.find(v=>v.kind==='supplier');
  const lot=nextCase(load);
  switch(porter.state) {
    case 'idle':
      if(load.stage==='At loading dock'){
        load.stage='Receiving';
        send(porter,'loading','atDock','Meeting the supplier');
      } else if(shouldPorterYieldReceiving(s,porter)) {
        send(porter,'receivingLedger','returnStaff','Stepping aside while the chef inspects the crate');
      } else if(porter.station==='receivingLedger' && !isReceivingBusyForChef(s)) {
        send(porter,'receiving','returnStaff','Returning to the receiving bay');
      }
      break;
    case 'atDock':
      if(van?.driverStage!=='atHatch')break;
      if(lot) {
        recordKitchen(s,porter,'checking','Checking the '+lot.store+' case against the manifest',{lot});
        hold(porter,'unloading',lot.store==='cold'?'Checking the cold-chain seal and case count':'Reading dry case labels against the manifest',1.5,'work');
      } else {
        hold(porter,'unloading','Counting sealed spare linen sets',1,'work');
      }
      break;
    case 'unloading':
      porter.remaining-=STEP;
      if(porter.remaining>1e-6)break;
      if(lot) {
        lot.location='carried';
        load.stage='Moving to pantry';
        recordKitchen(s,porter,'carrying','Lifting the '+lot.store+' case from the van',{lot});
        send(porter,'receiving','storeCrates','Carrying the '+lot.store+' case to receiving','carry');
      } else {
        load.linenLocation='carried';
        load.stage='Moving to laundry';
        send(porter,'linenCart','takeSpareLinen','Carrying sealed linen sets to the laundry cart','carry');
      }
      if(!nextCase(load) && load.linenLocation!=='van') {
        note(s,'delivery',porter.name+' signed the manifest at the van');
        releaseSupplier(van);
      }
      break;
    case 'storeCrates':
      hold(porter,'setDownCrate','Lowering the case onto the receiving bench',.2,'carry');
      break;
    case 'setDownCrate':
      porter.remaining-=STEP;
      if(porter.remaining>1e-6)break;
      receiveCrate(s,porter,load.crates.find(l=>l.location==='carried'));
      nextTrip(s,porter);
      break;
    case 'takeSpareLinen':
      hold(porter,'stockSpareLinen','Placing the sealed sets on the laundry cart',.2,'carry');
      break;
    case 'stockSpareLinen':
      porter.remaining-=STEP;
      if(porter.remaining>1e-6)break;
      s.stock.linen+=load.linen;
      load.linenLocation='stocked';
      recordKitchen(s,porter,'linen-stored','Delivered '+load.linen+' spare sets to the laundry cart',{lot:{id:load.id+'-linen',shipment:load.id}});
      nextTrip(s,porter);
      break;
  }
}
