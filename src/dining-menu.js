// Dish IDs persist for the life of the ticket. Portions and glassware belong to
// the order so the kitchen, dining room and guest folio describe the same meal.
export const dishes = {
  croissant:{name:'Butter croissant & coffee',food:'butter-croissant',width:.145,drink:'breakfast-cup',plate:true,handheld:true},
  tart:{name:'Berry breakfast tart & orange juice',food:'berry-tart',width:.18,drink:'orange-juice',plate:true,handheld:true},
  muffin:{name:'Chocolate chip muffin & tea',food:'chocolate-muffin',width:.11,drink:'breakfast-cup',plate:true,handheld:true},
  sandwich:{name:'Deli sandwich & juice',food:'deli-sandwich',width:.24,drink:'orange-juice',plate:true,handheld:true},
  greens:{name:'Market greens & iced tea',food:'market-salad',bite:'greens-bite',width:.255,drink:'breakfast-cup'},
  nigiri:{name:'Chef’s nigiri board',food:'nigiri-board',bite:'nigiri-bite',width:.24,drink:'breakfast-cup'},
  roast:{name:'House roast & sparkling wine',food:'silver-room-service-cloche',bite:'roast-bite',width:.34,drink:'stemmed-flute'},
  fizz:{name:'Citrus fizz',drink:'orange-juice'},
  wine:{name:'Sparkling house white',drink:'stemmed-flute'},
};
const menu={
  Breakfast:['croissant','tart','muffin'],
  'Morning café':['croissant','muffin','tart'],
  Lunch:['sandwich','greens','nigiri'],
  'Afternoon tea':['tart','muffin','sandwich','croissant'],
  Dinner:['roast','nigiri','greens'],
  Bar:['wine','fizz'],
  'Room service':['sandwich','roast','greens'],
};
export function chooseDish(kind,guestNumber,day) {
  const options=menu[kind];
  return options[(guestNumber+day)%options.length];
}
export const dishModels=[...new Set(['side-plate','table-fork',...Object.values(dishes).flatMap(d=>[d.food,d.drink,d.bite]).filter(Boolean)])];
