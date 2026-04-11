import proj4 from 'proj4';
import geographiclibGeodesic from 'geographiclib-geodesic';

import type { GoalLine, Hemisphere, LatLng, TaskTurnpoint } from './types';

const geod = geographiclibGeodesic.Geodesic.WGS84;
const WGS84 = '+proj=longlat +ellps=WGS84 +datum=WGS84 +no_defs';
const POSITION_EPSILON = 1e-12;

export interface UTMCoordinate {
  x: number;
  y: number;
}

export function getUtmZoneFromPosition(lon: number, _lat: number): number {
  return (Math.floor((lon + 180) / 6) % 60) + 1;
}

export function getHemisphere(lat: number): Hemisphere {
  return lat < 0 ? 'south' : 'north';
}

export function buildUtmProjection(zone: number, hemisphere: Hemisphere): string {
  return `+proj=utm +zone=${zone}${hemisphere === 'south' ? ' +south' : ''} +ellps=WGS84 +datum=WGS84 +units=m +no_defs`;
}

export function degreesToUtm(
  lon: number,
  lat: number,
  zone: number,
  hemisphere: Hemisphere = getHemisphere(lat),
): UTMCoordinate {
  const [x, y] = proj4(WGS84, buildUtmProjection(zone, hemisphere), [lon, lat]);
  return { x, y };
}

export function utmToDegrees(
  x: number,
  y: number,
  zone: number,
  hemisphere: Hemisphere,
): LatLng {
  const [lon, lat] = proj4(buildUtmProjection(zone, hemisphere), WGS84, [x, y]);
  return { lat, lng: lon };
}

export function computeHeading(from: LatLng, to: LatLng): number {
  return geod.Inverse(from.lat, from.lng, to.lat, to.lng).azi1 ?? 0;
}

export function computeOffset(from: LatLng, distanceMeters: number, headingDegrees: number): LatLng {
  const result = geod.Direct(from.lat, from.lng, headingDegrees, distanceMeters);
  return {
    lat: result.lat2 ?? from.lat,
    lng: result.lon2 ?? from.lng,
  };
}

export function computeDistance(from: LatLng, to: LatLng): number {
  return geod.Inverse(from.lat, from.lng, to.lat, to.lng).s12 ?? 0;
}

export function isSamePosition(a: LatLng, b: LatLng, epsilon = POSITION_EPSILON): boolean {
  return Math.abs(a.lat - b.lat) <= epsilon && Math.abs(a.lng - b.lng) <= epsilon;
}

export function computeGoalLine(turnpoints: readonly TaskTurnpoint[], goalIndex: number): GoalLine | undefined {
  const goal = turnpoints[goalIndex];
  if (!goal || goalIndex <= 0 || goal.type !== 'goal' || goal.goalType !== 'line') {
    return undefined;
  }

  let i = goalIndex - 1;
  let pastTurnpoint = turnpoints[i];
  while (i > 0 && pastTurnpoint && isSamePosition(pastTurnpoint, goal)) {
    i -= 1;
    pastTurnpoint = turnpoints[i];
  }

  if (!pastTurnpoint) {
    return undefined;
  }

  let lastLegHeading = computeHeading(pastTurnpoint, goal);
  if (lastLegHeading < 0) {
    lastLegHeading += 360;
  }

  let heading = lastLegHeading + 90;
  const firstPoint = computeOffset(goal, goal.radius, heading);
  heading += 180;
  const secondPoint = computeOffset(firstPoint, 2 * goal.radius, heading);

  return {
    start: firstPoint,
    end: secondPoint,
  };
}
