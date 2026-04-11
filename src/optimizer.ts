import {
  computeDistance,
  computeGoalLine,
  degreesToUtm,
  getHemisphere,
  getUtmZoneFromPosition,
  utmToDegrees,
} from './geodesy';
import type {
  GoalLine,
  Hemisphere,
  LatLng,
  NormalizedTaskTurnpoint,
  OptimizationResult,
  OptimizeTaskOptions,
  OptimizedTurnpoint,
  TaskTurnpoint,
  TurnpointMode,
} from './types';

interface InternalPoint {
  x: number;
  y: number;
  radius: number;
  fx: number;
  fy: number;
}

const INT_MAX = Number.MAX_SAFE_INTEGER;
const DEFAULT_TOLERANCE_METERS = 1;

function createPoint(x: number, y: number, radius = 0): InternalPoint {
  return { x, y, radius, fx: x, fy: y };
}

function createPointFromCenter(point: InternalPoint): InternalPoint {
  return createPoint(point.x, point.y, point.radius);
}

function createPointFromFix(point: InternalPoint): InternalPoint {
  return createPoint(point.fx, point.fy, point.radius);
}

function normalizeTurnpoint(turnpoint: TaskTurnpoint): NormalizedTaskTurnpoint {
  return {
    ...turnpoint,
    mode: turnpoint.mode ?? 'entry',
    goalType: turnpoint.goalType ?? 'cylinder',
  };
}

function normalizeTurnpoints(turnpoints: readonly TaskTurnpoint[]): NormalizedTaskTurnpoint[] {
  return turnpoints.map(normalizeTurnpoint);
}

function checkStartDirection(turnpoints: NormalizedTaskTurnpoint[]): void {
  const startIndex = turnpoints.findIndex((turnpoint) => turnpoint.type === 'start');
  if (startIndex === -1 || startIndex === turnpoints.length - 1) {
    return;
  }

  const start = turnpoints[startIndex];
  const nextTurnpoint = turnpoints[startIndex + 1];
  if (!start || !nextTurnpoint) {
    return;
  }

  const distance = computeDistance(start, nextTurnpoint);
  start.mode = distance > start.radius ? 'exit' : 'entry';
}

function getTargetIndices(turnpoints: readonly NormalizedTaskTurnpoint[]): {
  essIndex: number;
  startIndex: number;
  goalIndex: number;
} {
  let essIndex = turnpoints.length - 1;
  let startIndex = 1;
  let goalIndex = turnpoints.length - 1;

  for (let i = 0; i < turnpoints.length; i += 1) {
    const turnpoint = turnpoints[i];
    if (turnpoint?.type === 'end-of-speed-section') {
      essIndex = i;
    }
    if (turnpoint?.type === 'start') {
      startIndex = i;
    }
    if (turnpoint?.type === 'goal') {
      goalIndex = i;
    }
  }

  return { essIndex, startIndex, goalIndex };
}

function getRelativeDistances(c: InternalPoint, a: InternalPoint, b: InternalPoint): [number, number, number, number] {
  const distAC = Math.hypot(a.x - c.x, a.y - c.y);
  const distBC = Math.hypot(b.x - c.x, b.y - c.y);
  const len2 = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const distAB = Math.sqrt(len2);

  let distCtoAB: number;
  if (len2 === 0) {
    distCtoAB = distAC;
  } else {
    const t = ((c.x - a.x) * (b.x - a.x) + (c.y - a.y) * (b.y - a.y)) / len2;
    if (t < 0) {
      distCtoAB = distAC;
    } else if (t > 1) {
      distCtoAB = distBC;
    } else {
      const cpx = t * (b.x - a.x) + a.x;
      const cpy = t * (b.y - a.y) + a.y;
      distCtoAB = Math.hypot(cpx - c.x, cpy - c.y);
    }
  }

  return [distAC, distBC, distAB, distCtoAB];
}

function projectOnCircle(c: InternalPoint, x: number, y: number, len: number): void {
  if (len === 0) {
    c.fx = c.radius + c.x;
    c.fy = c.y;
    return;
  }

  c.fx = (c.radius * (x - c.x)) / len + c.x;
  c.fy = (c.radius * (y - c.y)) / len + c.y;
}

function getIntersectionPoints(
  c: InternalPoint,
  a: InternalPoint,
  b: InternalPoint,
  distAB: number,
): [InternalPoint, InternalPoint, InternalPoint] {
  const dx = (b.x - a.x) / distAB;
  const dy = (b.y - a.y) / distAB;
  const t2 = dx * (c.x - a.x) + dy * (c.y - a.y);
  const ex = t2 * dx + a.x;
  const ey = t2 * dy + a.y;
  const dt2 = c.radius ** 2 - (ex - c.x) ** 2 - (ey - c.y) ** 2;
  const dt = dt2 > 0 ? Math.sqrt(dt2) : 0;
  const s1x = (t2 - dt) * dx + a.x;
  const s1y = (t2 - dt) * dy + a.y;
  const s2x = (t2 + dt) * dx + a.x;
  const s2y = (t2 + dt) * dy + a.y;

  return [createPoint(s1x, s1y), createPoint(s2x, s2y), createPoint(ex, ey)];
}

function setIntersection1(c: InternalPoint, a: InternalPoint, b: InternalPoint, distAB: number): void {
  const [s1, s2] = getIntersectionPoints(c, a, b, distAB);
  const as1 = Math.hypot(a.x - s1.x, a.y - s1.y);
  const bs1 = Math.hypot(b.x - s1.x, b.y - s1.y);
  if (Math.abs(as1 + bs1 - distAB) < 0.0001) {
    c.fx = s1.x;
    c.fy = s1.y;
  } else {
    c.fx = s2.x;
    c.fy = s2.y;
  }
}

function setIntersection2(c: InternalPoint, a: InternalPoint, b: InternalPoint, distAB: number): void {
  const [s1, s2, e] = getIntersectionPoints(c, a, b, distAB);
  const as1 = Math.hypot(a.x - s1.x, a.y - s1.y);
  const es1 = Math.hypot(e.x - s1.x, e.y - s1.y);
  const ae = Math.hypot(a.x - e.x, a.y - e.y);
  if (Math.abs(as1 + es1 - ae) < 0.0001) {
    c.fx = s1.x;
    c.fy = s1.y;
  } else {
    c.fx = s2.x;
    c.fy = s2.y;
  }
}

function setReflection(c: InternalPoint, a: InternalPoint, b: InternalPoint): void {
  const af = Math.hypot(a.x - c.fx, a.y - c.fy);
  const bf = Math.hypot(b.x - c.fx, b.y - c.fy);
  const divisor = af + bf;
  if (divisor === 0) {
    const kc = Math.hypot(a.x - c.x, a.y - c.y);
    projectOnCircle(c, a.x, a.y, kc);
    return;
  }

  const t = af / divisor;
  const kx = t * (b.x - a.x) + a.x;
  const ky = t * (b.y - a.y) + a.y;
  const kc = Math.hypot(kx - c.x, ky - c.y);
  projectOnCircle(c, kx, ky, kc);
}

function pointOnCircle(
  c: InternalPoint,
  a: InternalPoint,
  b: InternalPoint,
  distAC: number,
  distBC: number,
  distAB: number,
  distCtoAB: number,
): boolean {
  if (Math.abs(distAC - c.radius) < 0.0001) {
    c.fx = a.x;
    c.fy = a.y;
    return true;
  }

  if (Math.abs(distBC - c.radius) < 0.0001) {
    if (distCtoAB < c.radius && distAC > c.radius) {
      setIntersection2(c, a, b, distAB);
    } else {
      c.fx = b.x;
      c.fy = b.y;
    }
    return true;
  }

  return false;
}

function processCylinder(c: InternalPoint, a: InternalPoint, b: InternalPoint): void {
  const [distAC, distBC, distAB, distCtoAB] = getRelativeDistances(c, a, b);
  if (distAB === 0) {
    projectOnCircle(c, a.x, a.y, distAC);
  } else if (pointOnCircle(c, a, b, distAC, distBC, distAB, distCtoAB)) {
    return;
  } else if (distCtoAB < c.radius) {
    if (distAC < c.radius && distBC < c.radius) {
      setReflection(c, a, b);
    } else if ((distAC < c.radius && distBC > c.radius) || (distAC > c.radius && distBC < c.radius)) {
      setIntersection1(c, a, b, distAB);
    } else if (distAC > c.radius && distBC > c.radius) {
      setIntersection2(c, a, b, distAB);
    }
  } else {
    setReflection(c, a, b);
  }
}

function processLine(line: [InternalPoint, InternalPoint], c: InternalPoint, a: InternalPoint): void {
  const [g1, g2] = line;
  const len2 = (g1.x - g2.x) ** 2 + (g1.y - g2.y) ** 2;
  if (len2 === 0) {
    c.fx = g1.x;
    c.fy = g1.y;
    return;
  }

  const t = ((a.x - g1.x) * (g2.x - g1.x) + (a.y - g1.y) * (g2.y - g1.y)) / len2;
  if (t < 0) {
    c.fx = g1.x;
    c.fy = g1.y;
  } else if (t > 1) {
    c.fx = g2.x;
    c.fy = g2.y;
  } else {
    c.fx = t * (g2.x - g1.x) + g1.x;
    c.fy = t * (g2.y - g1.y) + g1.y;
  }
}

function getTargetPoints(
  points: readonly InternalPoint[],
  count: number,
  index: number,
  essIndex: number,
): [InternalPoint, InternalPoint, InternalPoint] {
  const c = points[index]!;
  const a = createPointFromFix(points[index - 1]!);
  const b = index === count - 1 || index === essIndex ? createPointFromCenter(c) : createPointFromFix(points[index + 1]!);
  return [c, a, b];
}

function optimizePath(
  points: InternalPoint[],
  count: number,
  essIndex: number,
  line?: [InternalPoint, InternalPoint],
): number {
  let distance = 0;
  const hasLine = Boolean(line);

  for (let index = 1; index < count; index += 1) {
    const [c, a, b] = getTargetPoints(points, count, index, essIndex);
    if (index === count - 1 && hasLine && line) {
      processLine(line, c, a);
    } else {
      processCylinder(c, a, b);
    }
    distance += Math.hypot(a.x - c.fx, a.y - c.fy);
  }

  return distance;
}

function getShortestPath(
  points: InternalPoint[],
  essIndex: number,
  line: [InternalPoint, InternalPoint] | undefined,
  toleranceMeters: number,
  maxIterations: number,
): number {
  if (points.length === 0) {
    return 0;
  }

  let lastDistance = INT_MAX;
  let finished = false;
  let operationsRemaining = maxIterations;

  while (!finished && operationsRemaining > 0) {
    operationsRemaining -= 1;
    const distance = optimizePath(points, points.length, essIndex, line);
    finished = lastDistance - distance < toleranceMeters;
    lastDistance = distance;
  }

  return lastDistance;
}

function buildGoalLineInternal(
  goalLine: GoalLine | undefined,
  utmZone: number,
  hemisphere: Hemisphere,
): [InternalPoint, InternalPoint] | undefined {
  if (!goalLine) {
    return undefined;
  }

  const p1 = degreesToUtm(goalLine.start.lng, goalLine.start.lat, utmZone, hemisphere);
  const p2 = degreesToUtm(goalLine.end.lng, goalLine.end.lat, utmZone, hemisphere);
  return [createPoint(p1.x, p1.y), createPoint(p2.x, p2.y)];
}

function recalculateGeodesicDistances(points: readonly LatLng[]): {
  legDistancesMeters: number[];
  cumulativeDistancesMeters: number[];
  geodesicDistanceMeters: number;
} {
  const legDistancesMeters: number[] = [];
  const cumulativeDistancesMeters: number[] = [];
  let geodesicDistanceMeters = 0;

  for (let i = 0; i < points.length - 1; i += 1) {
    const from = points[i]!;
    const to = points[i + 1]!;
    const legDistance = computeDistance(from, to);
    geodesicDistanceMeters += legDistance;
    legDistancesMeters.push(legDistance);
    cumulativeDistancesMeters.push(geodesicDistanceMeters);
  }

  return {
    legDistancesMeters,
    cumulativeDistancesMeters,
    geodesicDistanceMeters,
  };
}

export function inferStartMode(turnpoints: readonly TaskTurnpoint[]): TurnpointMode | undefined {
  const normalized = normalizeTurnpoints(turnpoints);
  checkStartDirection(normalized);
  return normalized.find((turnpoint) => turnpoint.type === 'start')?.mode;
}

export function optimizeTask(
  turnpointsInput: readonly TaskTurnpoint[],
  options: OptimizeTaskOptions = {},
): OptimizationResult {
  const turnpoints = normalizeTurnpoints(turnpointsInput);

  if (turnpoints.length === 0) {
    return {
      optimizedTurnpoints: [],
      optimizedPoints: [],
      legDistancesMeters: [],
      cumulativeDistancesMeters: [],
      planarDistanceMeters: 0,
      geodesicDistanceMeters: 0,
      utmZone: options.utmZone ?? 33,
      hemisphere: 'north',
    };
  }

  checkStartDirection(turnpoints);

  const firstTurnpoint = turnpoints[0];
  if (!firstTurnpoint) {
    throw new Error('Expected at least one turnpoint after normalization.');
  }

  const utmZone = options.utmZone ?? getUtmZoneFromPosition(firstTurnpoint.lng, firstTurnpoint.lat);
  const hemisphere = getHemisphere(firstTurnpoint.lat);
  const { essIndex, goalIndex } = getTargetIndices(turnpoints);

  const points = turnpoints.map((turnpoint) => {
    const projected = degreesToUtm(turnpoint.lng, turnpoint.lat, utmZone, hemisphere);
    return createPoint(projected.x, projected.y, turnpoint.radius);
  });

  const goalLine = computeGoalLine(turnpoints, goalIndex);
  const goalLineInternal = buildGoalLineInternal(goalLine, utmZone, hemisphere);
  const maxIterations = options.maxIterations ?? points.length * 10;
  const toleranceMeters = options.toleranceMeters ?? DEFAULT_TOLERANCE_METERS;
  const planarDistanceMeters = getShortestPath(points, essIndex, goalLineInternal, toleranceMeters, maxIterations);

  const optimizedPoints = points.map((point) => utmToDegrees(point.fx, point.fy, utmZone, hemisphere));
  const { legDistancesMeters, cumulativeDistancesMeters, geodesicDistanceMeters } = recalculateGeodesicDistances(optimizedPoints);

  const optimizedTurnpoints: OptimizedTurnpoint[] = turnpoints.map((turnpoint, index) => ({
    ...turnpoint,
    optimized: optimizedPoints[index]!,
  }));

  return {
    optimizedTurnpoints,
    optimizedPoints,
    legDistancesMeters,
    cumulativeDistancesMeters,
    planarDistanceMeters,
    geodesicDistanceMeters,
    utmZone,
    hemisphere,
    ...(goalLine ? { goalLine } : {}),
  };
}
