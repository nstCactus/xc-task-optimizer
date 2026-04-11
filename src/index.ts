export {
  buildUtmProjection,
  computeDistance,
  computeGoalLine,
  computeHeading,
  computeOffset,
  degreesToUtm,
  getHemisphere,
  getUtmZoneFromPosition,
  isSamePosition,
  utmToDegrees,
} from './geodesy';

export { inferStartMode, optimizeTask } from './optimizer';

export type {
  GoalLine,
  GoalType,
  Hemisphere,
  LatLng,
  NormalizedTaskTurnpoint,
  OptimizationResult,
  OptimizeTaskOptions,
  OptimizedTurnpoint,
  TaskTurnpoint,
  TurnpointMode,
  TurnpointType,
} from './types';
