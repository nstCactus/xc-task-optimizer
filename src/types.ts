export type TurnpointType =
  | 'takeoff'
  | 'start'
  | 'turnpoint'
  | 'end-of-speed-section'
  | 'goal';

export type TurnpointMode = 'entry' | 'exit';
export type GoalType = 'cylinder' | 'line';
export type Hemisphere = 'north' | 'south';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface GoalLine {
  start: LatLng;
  end: LatLng;
}

export interface TaskTurnpoint extends LatLng {
  radius: number;
  type: TurnpointType;
  mode?: TurnpointMode;
  goalType?: GoalType;
  name?: string;
}

export interface NormalizedTaskTurnpoint extends TaskTurnpoint {
  mode: TurnpointMode;
  goalType: GoalType;
}

export interface OptimizeTaskOptions {
  utmZone?: number;
  toleranceMeters?: number;
  maxIterations?: number;
}

export interface OptimizedTurnpoint extends NormalizedTaskTurnpoint {
  optimized: LatLng;
}

export interface OptimizationResult {
  optimizedTurnpoints: OptimizedTurnpoint[];
  optimizedPoints: LatLng[];
  legDistancesMeters: number[];
  cumulativeDistancesMeters: number[];
  planarDistanceMeters: number;
  geodesicDistanceMeters: number;
  utmZone: number;
  hemisphere: Hemisphere;
  goalLine?: GoalLine;
}
