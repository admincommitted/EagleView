import type { Position } from '@/types/field';

const EARTH_RADIUS_KM = 6371;
// a longer jump between two positions is a GPS error: the same rule as the day report of the office
const MAX_JUMP_KM = 1;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

function kmBetween(from: Position, to: Position) {
  const halfLat = Math.sin(toRadians(to.lat - from.lat) / 2);
  const halfLng = Math.sin(toRadians(to.lng - from.lng) / 2);
  const a = halfLat ** 2 + Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * halfLng ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** The way through all positions, in either time order. */
export function travelledKm(positions: Position[]) {
  return positions.slice(1).reduce((total, position, index) => {
    const step = kmBetween(positions[index], position);
    return step < MAX_JUMP_KM ? total + step : total;
  }, 0);
}
