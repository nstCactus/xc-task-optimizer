import { optimizeTask } from '../src';
import { cuccoTask } from '../test/fixtures/cuccoTask';

const result = optimizeTask(cuccoTask);

console.log('UTM zone:', result.utmZone);
console.log('Planar optimized distance (km):', (result.planarDistanceMeters / 1000).toFixed(2));
console.log('Geodesic distance (km):', (result.geodesicDistanceMeters / 1000).toFixed(2));
console.log('Optimized points:');
for (const [index, point] of result.optimizedPoints.entries()) {
  console.log(`${index}: ${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`);
}
