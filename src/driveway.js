// The service drive sits 15 cm below the adjoining sidewalk. Dropped
// pedestrian kerbs at each edge meet its existing asphalt surface.
export const driveway = {
  westEdge: -21.825, eastEdge: -18.5, slope: .50,
  back: 10.04, front: 11.40, pavement: .02735, asphalt: -.12515,
};

export function drivewayHeight(x) {
  const { westEdge, eastEdge, slope, pavement, asphalt } = driveway;
  const distance = Math.min(x-westEdge,eastEdge-x);
  return pavement+(asphalt-pavement)*Math.min(1,Math.max(0,distance/slope));
}
