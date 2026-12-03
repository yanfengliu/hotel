const rigging = 'Original vertex-colored mesh and wardrobe fitted to the hotel work rig with its Idle and Walk clips';

export const otherPublisherCast = {
  'front-desk-receptionist': {
    id:'front-desk-clerk-99f0c2', title:'Front Desk Clerk',
    sha256:'8c3d8ec9dcf27882b0653af17b4c9b34e4a97f03b77b0259ddab1a12e84cb51d',
    modifications:rigging,
    wardrobe:'staff service lobby front-desk receptionist blazer skirt bow-tie uniform',
  },
  'housekeeping-attendant': {
    id:'room-attendant-a5a309', title:'Room Attendant',
    sha256:'f4c022e2b88bb3c152aad6979a07012843812fb745270aa7a8c82413b206f1ba',
    modifications:rigging,
    wardrobe:'staff service housekeeping cleaning dress apron gloves uniform',
  },
  'facility-maintenance-tech': {
    id:'aircraft-maintenance-engineer-8bd28d', title:'Aircraft Maintenance Engineer',
    sha256:'e10db6d77aca8962817d463aa1191a354bc2a89992ae3636f28d30183b7733f8',
    modifications:rigging+'; handheld maintenance tool set aside for hotel tasks', omit:['attach-righthand-mesh'],
    wardrobe:'staff service maintenance technician high-visibility coveralls cap work-boots gloves uniform',
  },
  'business-flyer': {
    id:'salaryman-commuter-4170c1', title:'Salaryman Commuter',
    sha256:'a989a17612d5e2a7bb0224a42e21c3b96580c76b4e6e602d84c0b2cb275eb990',
    modifications:rigging,
    wardrobe:'guest traveler business suit jacket tie commuter',
  },
  'formal-evening-gala-guest': {
    id:'high-roller-9d0aa1', title:'High Roller',
    sha256:'1b699e8242ac9922a2e0d96db4d451afe540de442e1c5162e51237a54545ba0d',
    modifications:rigging+'; concealed skin on upper legs omitted below the gown', coveredBodyJoints:['LeftUpLeg','RightUpLeg'],
    wardrobe:'guest formal evening gala gown skirt shawl pearls',
  },
  'summer-resort-vacationer': {
    id:'holidaymaker-in-a-sun-2ba5e5', title:'Holidaymaker in a Sun Hat',
    sha256:'f4ec27f48f4c90c2bd32170904f96295b314668c8abdfda05dd0569b86a56ddc',
    modifications:rigging+'; sun hat removable and shopping bags set aside in the hotel',
    wearables:{ResortHat:['attach-hat-mesh']}, omit:['attach-back-mesh','attach-lefthand-mesh'],
    wardrobe:'guest traveler resort vacation summer sun-hat casual',
  },
  'backpacker-traveller': {
    id:'backpacker-f56207', title:'Backpacker',
    sha256:'6521aacd5cb33c31f25ae323549716d7fbac45a8982a2acde97d4f85d1528d44',
    modifications:rigging+'; backpack detachable while seated and sleeping', wearables:{TravelPack:['attach-back-mesh']},
    wardrobe:'guest traveler backpacker backpack travel casual shorts boots',
  },
};
