import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { optimizeTask, computeDistance } from '../src';

describe('optimizeTask with XCTSK fixture', () => {
  it('loads and optimizes a real XCTSK task file', () => {
    const xctskPath = resolve(__dirname, 'fixtures/178343265b29ee32.xctsk');
    const xctskJson = JSON.parse(readFileSync(xctskPath, 'utf-8'));

    // Convert XCTSK turnpoints to optimizer input format
    const turnpoints = xctskJson.turnpoints.map((tp: any) => ({
      lat: tp.waypoint.lat,
      lng: tp.waypoint.lon,
      radius: tp.radius,
      type: tp.type === 'SSS' ? 'start' : tp.type === 'ESS' ? 'end-of-speed-section' : tp.type?.toLowerCase() ?? 'turnpoint',
      name: tp.waypoint.name,
    }));

    // Should have parsed all 12 turnpoints
    expect(turnpoints).toHaveLength(12);
    expect(turnpoints[0]?.type).toBe('takeoff');
    expect(turnpoints[1]?.type).toBe('start');
    expect(turnpoints[10]?.type).toBe('end-of-speed-section');

    // Optimize the task
    const result = optimizeTask(turnpoints);

    // Passy, 74 reference point (from LAC PASSY waypoint in fixture)
    const passy = { lat: 45.91842269897461, lng: 6.661765098571777 };
    const maxDistanceMeters = 10000; // 10 km radius

    expect(result.utmZone).toBe(32);
    expect(result.optimizedPoints).toHaveLength(12);
    expect(result.legDistancesMeters).toHaveLength(11);
    expect(result.cumulativeDistancesMeters).toHaveLength(11);

    // All points should be within 10km radius around Passy
    for (const point of result.optimizedPoints) {
      const distToPassy = computeDistance(point, passy);
      expect(distToPassy).toBeLessThanOrEqual(maxDistanceMeters);
    }

    // Cumulative distances should be monotonically increasing
    for (let i = 1; i < result.cumulativeDistancesMeters.length; i += 1) {
      expect(result.cumulativeDistancesMeters[i]).toBeGreaterThan(
        result.cumulativeDistancesMeters[i - 1]!,
      );
    }

    // Task should be real distances (not near zero)
    expect(result.planarDistanceMeters).toBeGreaterThan(38000);
    expect(result.planarDistanceMeters).toBeLessThan(40000);
    expect(result.geodesicDistanceMeters).toBeGreaterThan(38000);
    expect(result.geodesicDistanceMeters).toBeLessThan(40000);
  });
});
