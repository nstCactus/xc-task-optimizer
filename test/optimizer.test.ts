import {
  computeDistance,
  computeGoalLine,
  computeHeading,
  inferStartMode,
  optimizeTask,
} from '../src';
import { cuccoTask } from './fixtures/cuccoTask';
import { lineGoalTask } from './fixtures/lineGoalTask';

describe('optimizeTask', () => {
  it('optimizes the Cucco fixture task and returns monotonic geodesic distances', () => {
    const result = optimizeTask(cuccoTask);

    expect(result.utmZone).toBe(33);
    expect(result.hemisphere).toBe('north');
    expect(result.optimizedPoints).toHaveLength(cuccoTask.length);
    expect(result.legDistancesMeters).toHaveLength(cuccoTask.length - 1);
    expect(result.cumulativeDistancesMeters).toHaveLength(cuccoTask.length - 1);
    expect(result.goalLine).toBeUndefined();

    expect(result.planarDistanceMeters).toBeGreaterThan(1000);
    expect(result.geodesicDistanceMeters).toBeGreaterThan(1000);
    expect(result.geodesicDistanceMeters).toBeCloseTo(
      result.legDistancesMeters.reduce((sum, leg) => sum + leg, 0),
      6,
    );

    for (let i = 1; i < result.cumulativeDistancesMeters.length; i += 1) {
      expect(result.cumulativeDistancesMeters[i]).toBeGreaterThan(result.cumulativeDistancesMeters[i - 1]!);
    }

    expect(result.optimizedTurnpoints[1]?.mode).toBe('entry');
    expect(result.optimizedTurnpoints[0]?.optimized.lat).not.toBeNaN();
    expect(result.optimizedTurnpoints[0]?.optimized.lng).not.toBeNaN();
  });

  it('infers exit start mode when the next point is outside the start cylinder', () => {
    const startMode = inferStartMode([
      { lat: 45, lng: 7, radius: 200, type: 'takeoff' },
      { lat: 45.01, lng: 7.01, radius: 500, type: 'start', mode: 'entry' },
      { lat: 45.05, lng: 7.05, radius: 400, type: 'turnpoint' },
    ]);

    expect(startMode).toBe('exit');
  });

  it('builds a perpendicular goal line using the previous distinct turnpoint', () => {
    const goalIndex = lineGoalTask.findIndex((turnpoint) => turnpoint.type === 'goal');
    const goalLine = computeGoalLine(lineGoalTask, goalIndex);
    const result = optimizeTask(lineGoalTask);

    expect(goalLine).toBeDefined();
    expect(result.goalLine).toBeDefined();

    const goal = lineGoalTask[goalIndex]!;
    const inboundTurnpoint = lineGoalTask[goalIndex - 2]!;
    const inboundHeading = computeHeading(inboundTurnpoint, goal);
    const lineHeading = computeHeading(result.goalLine!.start, result.goalLine!.end);
    const headingDelta = Math.abs((((lineHeading - inboundHeading) % 360) + 540) % 360 - 180);

    expect(headingDelta).toBeGreaterThan(80);
    expect(headingDelta).toBeLessThan(100);

    expect(computeDistance(goal, result.goalLine!.start)).toBeCloseTo(goal.radius, -1);
    expect(computeDistance(goal, result.goalLine!.end)).toBeCloseTo(goal.radius, -1);
    expect(computeDistance(result.goalLine!.start, result.goalLine!.end)).toBeCloseTo(goal.radius * 2, -1);
    expect(result.optimizedTurnpoints[result.optimizedTurnpoints.length - 1]?.optimized).toBeDefined();
  });

  it('supports an explicit UTM zone override', () => {
    const autoResult = optimizeTask(cuccoTask);
    const forcedResult = optimizeTask(cuccoTask, { utmZone: 33 });

    expect(forcedResult.utmZone).toBe(33);
    expect(Math.abs(forcedResult.planarDistanceMeters - autoResult.planarDistanceMeters)).toBeLessThan(1);
  });
});
