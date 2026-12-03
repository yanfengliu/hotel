// The entry and en-suite share a plumbing wall. Beyond them, three bed
// arrangements and a choice of reading or writing nook fit the same footprint.
export const suiteDesigns = {
  '101': { name:'Alder', bed:'panel-twin-bed', side:-1, setback:-9.78, chair:'front', storage:'open-wardrobe-closet', accent:'folding-luggage-rack', window:'sash', shade:'linen', pattern:'ticking', plaster:'#c3b79a', millwork:'#665647', cloth:'#ded4b5', throw:'#687960', rug:'#836950' },
  '102': { name:'Ochre', bed:'upholstered-king-bed', side:1, setback:-10.48, chair:'desk', storage:'compact-minibar-fridge', accent:'arched-floor-mirror', window:'triptych', shade:'roman', pattern:'lozenge', plaster:'#c7a36c', millwork:'#665141', cloth:'#ead8ba', throw:'#9f633c', rug:'#b6925e' },
  '103': { name:'Fern', bed:'modern-canopy-bed', side:-1, setback:-10.22, chair:'front', storage:'open-wardrobe-closet', accent:'fern', window:'arched', shade:'none', pattern:'sprig', plaster:'#9ea994', millwork:'#505c50', cloth:'#e1dcca', throw:'#526b54', rug:'#808d72' },
  '104': { name:'Library', bed:'panel-twin-bed', side:-1, setback:-9.78, chair:'front', storage:'slatted-bookcase', accent:'brass-arc-floor-lamp', window:'casement', shade:'shutters', pattern:'plaid', plaster:'#ad866e', millwork:'#694d40', cloth:'#d9c7a8', throw:'#894f44', rug:'#7e5a4b' },
  '105': { name:'Terracotta', bed:'upholstered-king-bed', side:1, setback:-10.52, chair:'desk', storage:'open-wardrobe-closet', accent:'olive', window:'arched', shade:'curtain', pattern:'kilim', plaster:'#c19275', millwork:'#875f48', cloth:'#e4d0ab', throw:'#a55e4e', rug:'#ac7257' },
  '106': { name:'Willow', bed:'upholstered-king-bed', side:-1, setback:-10.32, chair:'side', storage:'compact-minibar-fridge', accent:'tufted-foot-bench', window:'triptych', shade:'cafe', pattern:'check', plaster:'#a7b7a9', millwork:'#61736c', cloth:'#dfdacf', throw:'#728c85', rug:'#7b8c83' },
  '107': { name:'Orchard', bed:'panel-twin-bed', side:-1, setback:-9.78, chair:'side', storage:'open-wardrobe-closet', accent:'arched-floor-mirror', window:'sash', shade:'curtain', pattern:'flower', plaster:'#ba9d88', millwork:'#765f54', cloth:'#e6d3bc', throw:'#a77672', rug:'#926f63' },
  '108': { name:'Indigo', bed:'modern-canopy-bed', side:1, setback:-10.51, chair:'desk', storage:'alcove-bookcase-83894d', accent:'folding-luggage-rack', window:'casement', shade:'shutters', pattern:'block', plaster:'#939d9e', millwork:'#45575b', cloth:'#d8d4be', throw:'#526978', rug:'#687985' },
};

// Align the back of the head with the pillow. On the king, its deep bolster
// would otherwise lift the shoulders and hips of taller guests off the quilt.
export const pillowFit = {
  'panel-twin-bed': { x:0, z:.04, incline:.25 },
  'upholstered-king-bed': { x:.22, z:.085, incline:.365 },
  'modern-canopy-bed': { x:.22, z:-.08, incline:.37 },
};

export function getSuiteLayout(room) {
  const d=suiteDesigns[room.id], s=d.side;
  const bed={x:room.x+s*.63,z:d.setback};
  const highMattress=d.bed!=='upholstered-king-bed';
  // Native duvet height on the three pinned models. The mattress top is the
  // shared datum for a sleeping guest, a cleaner's palms and the canopy scale.
  const mattressTop=highMattress?.718:.571;
  const height=d.bed==='modern-canopy-bed'?(mattressTop-.08)*2.172/.690:1.15;
  const chair=d.chair==='front' ? {x:room.x-1.47,z:-7.68,ry:0}
    : {x:room.x-.86,z:d.chair==='desk'?-7.23:-7.77,ry:-Math.PI/2};
  const desk=d.chair==='desk';
  // The writing rooms have a bedside wool carpet. Reading rooms carry a
  // longer runner between bed and chair, clear of the en-suite threshold.
  const rug=desk ? {x:room.x+.10,z:-10.50,width:3.40,length:2.70}
    : d.chair==='side' ? {x:room.x-.60,z:-9.16,width:2.42,length:4.20}
    : {x:room.x-.44,z:-8.8,width:2.75,length:3.64};
  const distance=desk ? .72 : .75;
  return {
    bed, chair, mattressTop, height, rug,
    sleepAt:{x:bed.x+pillowFit[d.bed].x,z:bed.z+pillowFit[d.bed].z},
    table:{x:chair.x+Math.sin(chair.ry)*distance,z:chair.z+Math.cos(chair.ry)*distance,ry:chair.ry},
    bedside:{x:bed.x-s*1.21,z:bed.z+.06,facing:s*Math.PI/2},
    lamp:{x:room.x+s*1.68,z:bed.z-.80},
    storage:{x:room.x-s*1.27,z:-11.48},
  };
}

export const bathHasTub = id => ['103','105','108'].includes(id);
